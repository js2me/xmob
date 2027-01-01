# flow

`flow(generator)` transforme un générateur synchrone en une fonction qui renvoie une `CancellablePromise<T>`. Chaque étape s’exécute dans sa propre [action](action.md), y compris la reprise après `yield`.

Ici, `load` active `page.busy` avant de charger le titre. Le bloc `finally` réinitialise ce champ en cas de succès, d’échec ou d’annulation.

```ts
import { flow, observable } from '@xmob/core';

const page = observable({ title: '', busy: false });
const load = flow(function* (
  source: Promise<string>,
): Generator<Promise<string>, number, string> {
  page.busy = true;
  try {
    page.title = yield source;
    return page.title.length;
  } finally {
    page.busy = false;
  }
});

const length = await load(Promise.resolve('Docs'));
console.log(length, page.title, page.busy); // 4 Docs false
```

Quand la promesse `source` fournit la chaîne `'Docs'`, celle-ci devient le résultat de `yield source` et la nouvelle valeur de `page.title`. Le générateur renvoie la longueur du titre. Le résultat de `await load(...)` vaut donc `4`.

## Fonctionnement de yield et return {#parameters-and-result}

Le générateur reçoit les arguments et le `this` de l’appel. Si la promesse passée à `yield` se résout, sa valeur devient le résultat de l’expression. Si elle est rejetée, le générateur reçoit une exception au niveau de `yield`. Un `return` de type `T` résout la promesse externe. Une exception non interceptée la rejette.

## Annuler un flow en cours {#cancellation}

Appelez `cancel()` sur la promesse du flow. xmob appelle `cancel()` sur la valeur en attente si elle possède cette méthode, exécute la partie synchrone de `finally` et rejette la promesse avec `FlowCancellationError`. Pour arrêter aussi une requête `fetch` native, utilisez un [`AbortController`](/fr/actions.md#cancel-a-flow).

```ts
import { flow, isFlowCancellationError } from '@xmob/core';

const load = flow(function* () {
  yield Promise.resolve();
  return 'done';
});

const request = load();
request.cancel();
try {
  await request;
} catch (error) {
  if (!isFlowCancellationError(error)) throw error;
  console.log('Cancelled');
}
```

La promesse `request` renvoyée par `load()` est rejetée. Le gestionnaire reconnaît l’annulation avec `isFlowCancellationError` et affiche `Cancelled`.

## flow.bound

[`makeAutoObservable`](make-auto-observable.md) reconnaît automatiquement les méthodes génératrices synchrones. Pour conserver `this` quand vous passez la méthode en rappel, utilisez `flow.bound` dans la [table d’annotations](make-observable.md#annotations) ou `@flowBound` sur la méthode. Avec `@flow`, `this` dépend de l’appel.

## flowResult

TypeScript peut encore voir un générateur là où xmob a installé un flow. Enveloppez l’appel dans `flowResult(result)` pour obtenir le type `CancellablePromise<T>`. À l’exécution, `flowResult` renvoie son argument tel quel. La méthode doit donc déjà être un flow.

```ts
import { flowResult, makeAutoObservable } from '@xmob/core';

class Tasks {
  constructor() {
    makeAutoObservable(this);
  }

  *load() {
    yield Promise.resolve();
    return 3;
  }
}

const request = flowResult(new Tasks().load());
console.log(await request); // 3
```
