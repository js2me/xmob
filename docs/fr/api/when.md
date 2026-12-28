# when

`when` attend qu’une condition synchrone devienne vraie une fois. Le suivi s’arrête avant l’appel du rappel ou la résolution de la promesse. Ici, la connexion a une seconde pour s’ouvrir.

```ts
import { observable, when } from '@xmob/core';

const connected = observable.box(false);
const ready = when(() => connected.get(), { timeout: 1000 });

connected.set(true);
await ready;
console.log('Connected');
```

## Attendre avec une promesse ou un rappel {#signatures-and-return-values}

- `when(predicate, options?)` renvoie une `CancellablePromise<void>`. Attendez que la condition soit remplie avec `await`. L’appel à `cancel()` rejette la promesse.
- `when(predicate, effect, options?)` renvoie un `IReactionDisposer`. Appelez-le pour arrêter l’attente sans exécuter l’effet.

`predicate: () => boolean` s’exécute au démarrage et s’abonne aux champs lus. Si le premier test réussit, l’attente est déjà terminée. Le rappel `effect: () => void` s’exécute une seule fois dans une [action](action.md). Ce compteur affiche `All done` seulement au premier passage à zéro.

```ts
import { observable, when } from '@xmob/core';

const count = observable.box(2);
const stop = when(
  () => count.get() === 0,
  () => console.log('All done'),
);

count.set(0); // All done
count.set(1);
count.set(0); // no output
stop(); // safe after a match
```

## Options et annulation {#options-and-cancellation}

Dans `IWhenOptions`, fixez `timeout` en millisecondes pour limiter l’attente. Par défaut, elle est illimitée. Vous pouvez aussi passer `name`, `signal`, `onError` et `manualCleanup`. Dans un [contexte d’injection](inject.md), détruire l’injecteur termine l’attente sauf si vous avez défini `manualCleanup: true`.

Placez `await` dans un bloc `try/catch` et consultez le message d’erreur pour connaître la cause de l’arrêt.

- `WHEN_CANCELLED` indique un appel à `promise.cancel()` dans votre code.
- `WHEN_ABORTED` indique que le signal d’annulation a été déclenché ou que l’injecteur propriétaire a été détruit.
- `WHEN_TIMEOUT` indique que le délai a expiré avant que la condition soit remplie.

Avec un rappel, la suppression de l’abonnement et l’annulation par signal arrêtent l’attente en silence. Un dépassement de délai ou une exception synchrone est transmis à `onError(error)`. Sans ce gestionnaire, xmob lève l’exception.
