# action

`action(fn)` enveloppe une fonction que vous pouvez rappeler. Chaque appel regroupe les écritures et exclut ses lectures des dépendances de l’appelant.

Déplacez les deux bornes dans une seule action pour éviter de montrer aux abonnés un intervalle de longueur incorrecte.

```ts
import { action, autorun, observable } from '@xmob/core';

const range = observable({ start: 0, end: 5 });
const move = action((by: number) => {
  range.start += by;
  range.end += by;
  return range.end;
});

const stop = autorun(() => console.log(range.start, range.end)); // 0 5
move(2); // 2 7
stop();
```

`move(2)` décale les deux bornes et renvoie `7`. La console passe directement de `0 5` à `2 7`. Si vous modifiiez les bornes séparément, `autorun` afficherait aussi la paire intermédiaire `2 5`.

## Déclarer une action {#signatures}

- `action(fn)` conserve les paramètres et le type de retour de `fn`. La forme `action(name, fn)` accepte un nom pour la compatibilité avec MobX.
- Sur une méthode de classe, utilisez `@action` ou `@action(name)`. Vous pouvez aussi indiquer `action` dans la [table d’annotations](make-observable.md#annotations).
- Vérifiez avec [`isAction(fn)`](is-observable.md#functions) si une fonction est une action.

La fonction enveloppante appelle `fn` immédiatement. Les réactions attendent la fin du groupe de mises à jour le plus externe. Si `fn` lève une exception, les écritures précédentes restent en place.

Le premier `await` termine la partie synchrone de l’appel. Regroupez les écritures suivantes avec [`runInAction`](run-in-action.md) ou utilisez [`flow`](flow.md) pour une série d’étapes asynchrones.

## action.bound

Si vous passez une méthode comme gestionnaire d’événement, elle peut perdre son `this`. Liez-la à l’instance avec `action.bound` ou son export nommé `actionBound`. Même appelé séparément, `increment()` met alors à jour le compteur `counter`.

```ts
import { action, makeObservable, observable } from '@xmob/core';

class Counter {
  count = 0;

  constructor() {
    makeObservable(this, { count: observable, increment: action.bound });
  }

  increment() {
    this.count++;
  }
}

const counter = new Counter();
const increment = counter.increment;
increment();
console.log(counter.count); // 1
```

Avec les [décorateurs standard](/fr/stores.md#standard-decorators), annotez la méthode avec `@actionBound`. Pour lier toutes les méthodes déduites, passez `autoBind: true` à [`makeAutoObservable`](make-auto-observable.md).
