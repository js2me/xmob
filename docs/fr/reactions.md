# Réactions {#reactions}

Utilisez les réactions pour les effets de bord et [`computed`](computed.md) pour les valeurs dérivées. Enregistrez [`onCleanup`](#restart-work-when-inputs-change) pour annuler une requête en cours avant l’exécution suivante ou à la fin de l’abonnement.

## Ce qu’autorun suit à chaque exécution {#track-synchronous-reads-with-autorun}

```ts
import { autorun, observable, untracked } from '@xmob/core';

const review = observable({ compact: true, count: 2, title: 'Files', debug: false });
const stop = autorun(() => {
  const label = review.compact ? review.count : review.title;
  console.log(
    label,
    untracked(() => review.debug),
  );
});

review.title = 'Source'; // no output while compact
review.debug = true; // no subscription
review.compact = false; // Source true
review.count++; // count is no longer read
stop();
```

[`autorun`](api/autorun.md) affiche d’abord `2 false`. En mode compact, la fonction lit `review.count`. Modifier `review.title` ne la relance donc pas. Quand `review.compact` passe à `false`, elle se met à lire `review.title` à la place de `review.count`.

À chaque exécution, xmob recalcule les dépendances. Grâce à `untracked`, la fonction lit `review.debug` sans s’y abonner. Le changement de `review.debug` apparaîtra à la prochaine exécution.

Seules les lectures synchrones comptent. Celles qui suivent `await`, se font dans un minuteur ou dans une action explicite n’ajoutent aucune dépendance. Un abonnement créé pendant un groupe de mises à jour démarre à la fin du groupe.

## Choisir la valeur à suivre avec reaction {#watch-a-selected-value-with-reaction}

```ts
import { observable, reaction } from '@xmob/core';

const review = observable({ file: 'index.ts', user: 'Ada' });
const stop = reaction(
  () => review.file,
  (file, previous) => console.log(previous, file, review.user),
  { fireImmediately: true },
);

review.user = 'Lin';
review.file = 'test.ts';
stop();
```

Avec [`reaction`](api/reaction.md), la console affiche d’abord `undefined index.ts Ada`. Comme il n’existe aucune valeur antérieure, `previous` vaut `undefined`. Seul l’effet lit `review.user`, donc changer d’utilisateur ne déclenche rien. Quand le fichier change, la console affiche `index.ts test.ts Lin`.

Seule la première fonction collecte les dépendances. La seconde s’exécute comme une action et attend par défaut le premier changement. Avec `fireImmediately: true`, elle s’exécute aussi au démarrage et reçoit `undefined` comme valeur précédente.

Renvoyer seulement `review` suivrait la référence à l’objet. Lisez les champs que vous voulez surveiller. Si vous renvoyez leurs valeurs dans un nouveau tableau à chaque appel, `{ equals: comparer.shallow }` en compare les éléments.

## Attendre une condition avec when {#wait-once-with-when}

```ts
import { observable, when } from '@xmob/core';

const connected = observable.box(false);
const ready = when(() => connected.get(), { timeout: 1000 });
connected.set(true);
await ready;
```

Après `connected.set(true)`, la condition est remplie et xmob arrête le suivi.

Pendant l’attente, la promesse est rejetée avec `WHEN_CANCELLED` si vous appelez `ready.cancel()`, `WHEN_ABORTED` si le signal d’annulation se déclenche ou `WHEN_TIMEOUT` si le délai expire.

Si vous préférez un rappel, [`when(predicate, effect)`](api/when.md) exécute l’effet une seule fois et renvoie une fonction pour arrêter l’attente.

## Annuler une requête quand les paramètres changent {#restart-work-when-inputs-change}

Pour charger un autre fichier quand `id` change, lisez `props.id` de façon synchrone dans `autorun`. L’appel à `onCleanup(() => controller.abort())` annule la requête précédente au changement de fichier ou au démontage du composant.

```tsx
import { autorun, component, makeAutoObservable } from '@xmob/core';

class Preview {
  text = 'Loading…';

  constructor(readonly props: { id: string }) {
    makeAutoObservable(this, { props: false });
    autorun(({ onCleanup }) => {
      const id = props.id;
      const controller = new AbortController();
      const { signal } = controller;
      onCleanup(() => controller.abort());
      this.text = 'Loading…';

      fetch('/files/' + encodeURIComponent(id), { signal })
        .then((response) => {
          if (!response.ok) throw new Error('File unavailable');
          return response.text();
        })
        .then((text) => {
          if (!signal.aborted) this.text = text;
        })
        .catch(() => {
          if (!signal.aborted) this.text = 'Unable to load this file';
        });
    });
  }
}

export const FilePreview = component(Preview, (model) => <pre>{model.text}</pre>);
```

Vérifiez `signal.aborted` avant de modifier `this.text` pour ignorer les résultats tardifs.

Vous pouvez enregistrer plusieurs fonctions de nettoyage par exécution. xmob les appelle dans l’ordre inverse et ignore les champs qu’elles lisent. L’effet de `reaction` reçoit `onCleanup` dans son troisième argument.

```ts
import { observable, reaction } from '@xmob/core';

const url = observable.box('wss://example.com/events');
const stop = reaction(
  url.get,
  (next, previous, { onCleanup }) => {
    const socket = new WebSocket(next);
    onCleanup(() => socket.close());
  },
  { fireImmediately: true },
);
stop();
```

Quand `url` change, la fonction de nettoyage ferme l’ancienne connexion avant d’en ouvrir une nouvelle. L’appel à `stop()` ferme la dernière connexion.

## Démarrage et arrêt des réactions {#scheduling-and-disposal}

| Option pour `autorun` et `reaction` | Rôle                                                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `signal`                            | Arrête l’abonnement à réception du signal d’annulation.                                                      |
| `delay`                             | Attend le nombre de millisecondes indiqué avant l’exécution.                                                 |
| `scheduler`                         | Choisit quand appeler `run`, par exemple avec `(run) => queueMicrotask(run)`. Prend la priorité sur `delay`. |
| `onError`                           | Intercepte les erreurs synchrones du code suivi.                                                             |

Même avec un planificateur, `reaction` lit sa valeur initiale de façon synchrone dès la fin du groupe de mises à jour. `when` accepte séparément `timeout`, `signal` et `onError`. Consultez aussi les [options de délai et d’annulation de `when`](api/when.md#options-and-cancellation).

Dans un [contexte d’injection](di.md), la destruction de l’injecteur actif arrête les trois types d’abonnement. Une promesse `when` en attente est rejetée avec `WHEN_ABORTED`. Pour choisir l’injecteur, utilisez `injector.run(() => autorun(...))`.

Les abonnements créés dans le modèle d’un composant ou dans ses services attendent le montage. Ils ne démarrent jamais sur le serveur ni si le framework abandonne le rendu.

Sans injecteur, appelez la fonction d’arrêt renvoyée ou passez un `AbortSignal`. Avec un injecteur, `manualCleanup: true` vous confie le nettoyage. Le signal et l’attente du montage restent effectifs.

Sans `onError`, [`autorun` signale une exception synchrone dans la fonction de rappel](errors/12.md) et continue de suivre les valeurs lues avant l’erreur. Une exception non gérée dans `reaction` arrête cet abonnement et remonte à l’appelant. Les autres réactions de la file s’exécutent encore.

Une réaction qui modifie sans cesse un champ qu’elle lit risque de provoquer [xmob 2](errors/2.md). Vérifiez si un getter pourrait calculer directement la valeur.
