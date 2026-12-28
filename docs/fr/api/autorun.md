# autorun

`autorun(view, options?)` exécute `view` une fois puis surveille ce qu’elle a lu. Chaque exécution remplace la liste des dépendances.

La première exécution affiche `Offline` sans lire `user.name`. Changer le nom n’a aucun effet tant que `user.online` ne passe pas à `true`. Ensuite, une modification de l’un ou l’autre champ peut relancer la fonction.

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

`view(context)` suit les lectures synchrones, y compris dans les fonctions appelées. Les lectures dans une [action](action.md) explicite, après `await` ou dans un minuteur sont exclues. xmob ignore la valeur renvoyée par `view`.

Le rappel reçoit un `IReactionContext` avec deux méthodes.

- `onCleanup(fn)` exécute `fn` avant le prochain appel à `view` et à l’arrêt de l’abonnement. Si vous enregistrez plusieurs rappels, xmob les exécute de façon synchrone dans l’ordre inverse sans suivre leurs lectures.
- Avec `dispose()`, `view` peut s’arrêter elle-même dès la première exécution.

Pour arrêter de l’extérieur, appelez le `IReactionDisposer` renvoyé par `autorun` (`stop` ci-dessus). Si votre environnement accepte `Symbol.dispose`, vous pouvez écrire `using stop = autorun(...)`. Détruire un [injecteur](create-injector.md) arrête normalement les abonnements créés dans son contexte.

## Options

Par défaut, `autorun` s’exécute de façon synchrone à la fin du groupe de mises à jour en cours. Si l’activation du modèle est différée, le premier appel attend le montage. [`reaction`](reaction.md) accepte les mêmes `IAutorunOptions`.

| Option           | Effet                                                                                                                 |
| ---------------- | --------------------------------------------------------------------------------------------------------------------- |
| `name`           | Identifie l’abonnement dans les diagnostics.                                                                          |
| `delay`          | Délai en millisecondes avant l’exécution. Par défaut, `0`.                                                            |
| `scheduler(run)` | Appelez `run` au moment voulu. Cette option fait ignorer `delay`.                                                     |
| `signal`         | L’annulation arrête l’abonnement. Un signal déjà annulé empêche la première exécution.                                |
| `onError(error)` | Traite les erreurs synchrones. Sans gestionnaire, xmob arrête l’abonnement et relance l’exception.                    |
| `manualCleanup`  | Avec `true`, vous gérez l’arrêt à la destruction de l’injecteur. L’activation différée et `signal` restent effectifs. |

## Quitter une salle avant d’entrer dans la suivante {#cleanup-example}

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

`onCleanup` mémorise la salle de chaque exécution. Le passage à `Docs` fait d’abord quitter `Lobby`. L’appel à `stop()` fait quitter `Docs`.

Utilisez [`reaction`](reaction.md) pour comparer une valeur avant d’exécuter un effet et [`when`](when.md) pour arrêter dès que la condition est satisfaite.
