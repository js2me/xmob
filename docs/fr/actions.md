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

Chaque écriture est visible immédiatement dans l’action. Les réactions attendent la fin de l’action la plus externe. Une exception n’annule pas les écritures précédentes.

Dans une action, plusieurs lectures d’une [valeur calculée](computed.md#when-the-cache-is-shared) peuvent réutiliser le même résultat. Si une entrée change, la lecture suivante en tient compte immédiatement.

| API                                                 | Quand l’utiliser                                                                              |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| [`action(fn)` ou `action(name, fn)`](api/action.md) | Envelopper une fonction réutilisable. Ses lectures n’ajoutent aucune dépendance à l’appelant. |
| [`runInAction(fn)`](api/run-in-action.md)           | Appliquer plusieurs modifications maintenant et récupérer le résultat de `fn`.                |
| [`transaction(fn)`](api/transaction.md)             | Regrouper les écritures tout en suivant les lectures pour l’appelant.                         |
| [`untracked(fn)`](api/untracked.md)                 | Lire une valeur une fois sans s’y abonner.                                                    |
| [`action.bound`](api/action.md#action-bound)        | Passer une méthode comme gestionnaire d’événement en conservant `this`.                       |

`makeAutoObservable` s’adapte au contexte d’appel. Depuis un gestionnaire de clic, la méthode s’exécute comme une action. Depuis un getter calculé, xmob suit les champs lus par la méthode pour le compte du getter.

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

Une requête antérieure peut se terminer en dernier. [Annulez-la quand la prop change](reactions.md#restart-work-when-inputs-change) et vérifiez le signal avant d’écrire le résultat.

## Annuler une requête avec flow {#cancel-a-flow}

Enveloppez un générateur synchrone dans [`flow`](api/flow.md) pour obtenir une fonction qui renvoie une promesse annulable. xmob exécute chaque étape dans une action, y compris le code qui reprend après `yield`.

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

Appelez la fonction renvoyée par `start` pour annuler le flow. xmob appelle `cancel()` sur la valeur fournie à `yield` si cette méthode existe, exécute le bloc `finally` synchrone du générateur et rejette la promesse avec `FlowCancellationError`. La promesse de `fetch` n’a pas de méthode `cancel()`. Le bloc `finally` appelle donc `controller.abort()` pour interrompre la requête HTTP.

Pour une méthode de classe, `flow.bound` conserve `this`. Si TypeScript voit toujours le type de retour du générateur d’origine, `flowResult(model.load())` donne celui de la promesse annulable.

## Repérer les écritures hors action {#check-action-boundaries}

En développement, [`configure({ enforceActions: 'observed' })`](api/configure.md) signale les modifications hors action des champs qui ont des abonnés. Choisissez `'always'` pour inclure les champs sans abonnés. La valeur par défaut est `'never'`. L’écriture a lieu dans tous les modes. Les versions de production n’émettent aucun avertissement.

Ce réglage vaut pour tout l’environnement d’exécution. Si un test le modifie, rétablissez ensuite la valeur précédente.
