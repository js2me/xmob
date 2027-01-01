# Actions et code asynchrone {#actions-and-async-work}

Regroupez les écritures liées dans une [action](api/action.md) pour que les réactions ne voient pas les valeurs intermédiaires.

## Ce que voit une réaction {#batch-writes}

```ts
import { action, autorun, observable, runInAction } from '@xmob/core';

const review = observable({ done: 0, total: 0 });
const stop = autorun(() => console.log(review.done, review.total));
const finish = action(() => {
  review.done = review.total;
});

runInAction(() => {
  review.total = 4;
  finish();
});
stop();
```

`autorun` affiche d’abord `0 0`. La fonction `finish` voit déjà la nouvelle valeur de `review.total` et affecte `4` à `review.done`. À la fin de `runInAction`, `autorun` affiche `4 4`. La console ne montre jamais la paire intermédiaire `0 4`.

Chaque écriture est visible immédiatement dans l’action. Les réactions attendent la fin de l’action la plus externe. Une exception n’annule pas les écritures précédentes.

Dans une action, plusieurs lectures d’une [valeur calculée](computed.md#when-the-cache-is-shared) peuvent réutiliser le même résultat. Si une entrée change, la lecture suivante en tient compte immédiatement.

| API                                                 | Quand l’utiliser                                                                              |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| [`action(fn)` ou `action(name, fn)`](api/action.md) | Envelopper une fonction réutilisable. Ses lectures n’ajoutent aucune dépendance à l’appelant. |
| [`runInAction(fn)`](api/run-in-action.md)           | Appliquer plusieurs modifications maintenant et récupérer le résultat de `fn`.                |
| [`transaction(fn)`](api/transaction.md)             | Regrouper les écritures tout en suivant les lectures pour l’appelant.                         |
| [`untracked(fn)`](api/untracked.md)                 | Lire une valeur une fois sans s’y abonner.                                                    |
| [`action.bound`](api/action.md#action-bound)        | Passer une méthode comme gestionnaire d’événement en conservant `this`.                       |

Quand une réaction appelle une fonction créée avec `action`, elle ne s’abonne pas aux champs lus par cette fonction. Pour les méthodes que [`makeAutoObservable`](api/make-auto-observable.md) détecte, le contexte compte. Depuis un gestionnaire de clic, la méthode s’exécute comme une action. Depuis un getter calculé, les champs lus par la méthode deviennent des dépendances du getter.

## Ce qui change après await {#update-after-an-await}

Une action asynchrone se termine au premier `await`. Utilisez `runInAction` pour regrouper les écritures après chaque `await`.

```ts
import { observable, runInAction } from '@xmob/core';

const review = observable({ files: [] as string[], status: 'idle' });

export async function loadFiles(load: () => Promise<string[]>) {
  runInAction(() => {
    review.status = 'loading';
  });
  try {
    const files = await load();
    runInAction(() => {
      review.files = files;
      review.status = 'ready';
    });
  } catch (error) {
    runInAction(() => {
      review.status = 'error';
    });
    throw error;
  }
}
```

Si le chargement aboutit, les abonnés voient en même temps la nouvelle liste et le statut `ready`. En cas d’échec, `loadFiles` passe au statut `error` et propage l’exception.

Si plusieurs appels à `loadFiles` se chevauchent, une requête antérieure peut se terminer en dernier. [Annulez-la quand la prop change](reactions.md#restart-work-when-inputs-change) et vérifiez `signal.aborted` avant de modifier le modèle.

## Annuler une requête avec flow {#cancel-a-flow}

Pour pouvoir annuler un chargement, passez une fonction génératrice à [`flow`](api/flow.md). Ici, `load(url)` renvoie une promesse dotée d’une méthode `cancel()`. À chaque reprise du générateur après `yield`, xmob démarre une nouvelle action.

```ts
import { flow, isFlowCancellationError, observable } from '@xmob/core';

const state = observable({ text: '', busy: false });

const load = flow(function* (url: string): Generator<Promise<string>, void, string> {
  const controller = new AbortController();
  state.busy = true;
  try {
    state.text = yield fetch(url, { signal: controller.signal }).then((res) => res.text());
  } finally {
    controller.abort();
    state.busy = false;
  }
});

export function start(url: string) {
  const request = load(url);
  request.catch((error) => {
    if (!isFlowCancellationError(error)) console.error(error);
  });
  return () => request.cancel();
}
```

Conservez la fonction d’annulation renvoyée par `start(url)` avec `const cancel = start(url)`. Appelez `cancel()` pour arrêter le chargement. xmob appelle `cancel()` sur la valeur fournie à `yield` si elle possède cette méthode. La promesse de `fetch` ne la possède pas. Le bloc `finally` appelle donc `controller.abort()` pour interrompre la requête HTTP et remet `state.busy` à `false`. La promesse `request` du flow échoue avec `FlowCancellationError`. Le gestionnaire reconnaît l’annulation avec `isFlowCancellationError`.

Pour une méthode de classe, [`flow.bound`](api/flow.md#flow-bound) conserve `this`. Si TypeScript voit toujours le type du générateur d’origine, [`flowResult(model.load())`](api/flow.md#flowresult) donne celui de la promesse annulable.

## Repérer les écritures hors action {#check-action-boundaries}

En développement, [`configure({ enforceActions: 'observed' })`](api/configure.md) signale les modifications hors action des champs qui ont des abonnés. Choisissez `'always'` pour inclure les champs sans abonnés. La valeur par défaut est `'never'`. L’écriture a lieu dans tous les modes. Les versions de production n’émettent aucun avertissement. Le message `Use action` vous indique quelle modification examiner.

Ce réglage vaut pour tout l’environnement d’exécution. Si un test le modifie, rétablissez ensuite la valeur précédente.
