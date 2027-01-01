# autorun

`autorun(view, options?)` exécute `view` une fois puis surveille ce qu’elle a lu. Chaque exécution remplace la liste des dépendances.

Au départ, `user.online` vaut `false`. La fonction affiche `Offline` sans lire `user.name`. Le changement de nom passe donc inaperçu. Quand l’utilisateur se connecte, la fonction lit son nom, affiche `Lin` et s’abonne aux changements de ce champ.

```ts
import { autorun, observable } from '@xmob/core';

const user = observable({ name: 'Ada', online: false });
const stop = autorun(() => console.log(user.online ? user.name : 'Offline'));

user.name = 'Lin'; // name was never read
user.online = true; // Lin
user.name = 'Sam'; // Sam
stop();
```

## Lectures suivies et arrêt du rappel {#callback-and-return-value}

`view(context)` suit les lectures synchrones, y compris dans les fonctions appelées. Les lectures dans une [`action`](action.md) explicite, après `await` ou dans un minuteur ne créent aucun abonnement. xmob ignore la valeur renvoyée par `view`.

Quand [`makeAutoObservable`](make-auto-observable.md#inference) détecte automatiquement une méthode, xmob suit les champs que cette méthode lit lors d’un appel depuis `autorun`. Par exemple, si `readCount()` renvoie `this.count`, `autorun(() => store.readCount())` s’exécute de nouveau dès que `store.count` change.

Le rappel reçoit un `IReactionContext` avec deux méthodes.

- `onCleanup(fn)` exécute `fn` avant le prochain appel à `view` et à l’arrêt de l’abonnement. Si vous enregistrez plusieurs rappels, xmob les exécute de façon synchrone dans l’ordre inverse sans suivre leurs lectures.
- Avec `dispose()`, `view` peut s’arrêter elle-même dès la première exécution.

Pour vous désabonner plus tôt, appelez le `IReactionDisposer` renvoyé par `autorun`. Si votre environnement accepte `Symbol.dispose`, vous pouvez écrire `using stop = autorun(...)`. Par défaut, la destruction de l’[injecteur](create-injector.md) arrête ses abonnements.

## Options {#options}

Par défaut, `autorun` s’exécute de façon synchrone à la fin du groupe de mises à jour en cours. Si l’activation du modèle est différée, le premier appel attend le montage. [`reaction`](reaction.md) accepte les mêmes `IAutorunOptions`.

| Option           | Effet                                                                                                                 |
| ---------------- | --------------------------------------------------------------------------------------------------------------------- |
| `name`           | Identifie l’abonnement dans les diagnostics.                                                                          |
| `delay`          | Délai en millisecondes avant l’exécution. Par défaut, `0`.                                                            |
| `scheduler(run)` | Appelez `run` au moment voulu. Cette option fait ignorer `delay`.                                                     |
| `signal`         | L’annulation arrête l’abonnement. Un signal déjà annulé empêche la première exécution.                                |
| `onError(error)` | Traite les erreurs synchrones de `view` à la place de la journalisation par défaut.                                   |
| `manualCleanup`  | Avec `true`, vous gérez l’arrêt à la destruction de l’injecteur. L’activation différée et `signal` restent effectifs. |

Sans `onError`, xmob [signale une erreur synchrone dans `view`](/fr/errors/12.md) et continue de suivre les valeurs lues avant l’exception. Dès que l’une d’elles change, `view` s’exécute à nouveau, même si la première exécution a échoué. En production, la console affiche uniquement le lien vers la fiche d’erreur.

## Nettoyage avant la prochaine exécution {#cleanup-example}

```ts
import { autorun, observable } from '@xmob/core';

const room = observable.box('Lobby');
const stop = autorun(({ onCleanup }) => {
  const name = room.get();
  console.log('Join', name);
  onCleanup(() => console.log('Leave', name));
});

room.set('Docs'); // Leave Lobby, Join Docs
stop(); // Leave Docs
```

Conservez le nom de chaque salle au moment de l’abonnement. Quand la salle passe de `'Lobby'` à `'Docs'`, le nettoyage affiche `Leave Lobby` avant que la réaction affiche `Join Docs`. Au moment du nettoyage, `room.get()` renvoie déjà le nouveau nom.

Utilisez [`reaction`](reaction.md) pour comparer une valeur avant d’exécuter un effet et [`when`](when.md) pour arrêter dès que la condition est satisfaite.

## Suivre une seule box ou valeur calculée {#subscribe}

Utilisez `subscribe(source, listener)` si la source est connue à l’avance. La fonction reçoit immédiatement la valeur courante, même dans une transaction. Les écritures qui précèdent la notification sont regroupées en une seule mise à jour en fin de transaction. Si une fonction abonnée écrit à nouveau, une autre notification peut avoir lieu avant le retour de `runInAction`. Dans cet exemple, la console affiche `false`, puis `true`. La valeur 2 conserve la même parité.

```ts
import { computed, observable, runInAction } from '@xmob/core';
import { subscribe } from '@xmob/core/subscribe';

const count = observable.box(0);
const odd = computed(() => count.get() % 2 === 1);
const stop = subscribe(odd, (value) => console.log(value)); // false
count.set(2);
runInAction(() => {
  count.set(4);
  count.set(5);
}); // true
stop();
```

À chaque mise à jour, xmob lit la valeur une seule fois pour tous les abonnés. La lecture d’autres observables dans la fonction ne crée aucune dépendance supplémentaire. Pour suivre des dépendances qui varient, utilisez `autorun`.

Appelez `stop()` ou utilisez `Symbol.dispose` pour vous désabonner. L’injecteur ne gère pas cet abonnement. Une exception au premier appel annule l’inscription. Lors des mises à jour suivantes, xmob appelle les autres abonnés puis propage la première erreur au code appelant.
