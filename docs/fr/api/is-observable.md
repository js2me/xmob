# isObservable

`isObservable(value: unknown): boolean` reconnaît les objets et collections observables, les boîtes, les valeurs calculées et les atomes.

Distinguez le champ de sa valeur actuelle. `isObservable(order.price)` teste le nombre `4`. Pour savoir si xmob suit le prix, passez l’objet et le nom du champ à `isObservableProp`.

```ts
import { isComputedProp, isObservable, isObservableProp, observable } from '@xmob/core';

const order = observable({
  price: 4,
  get cents() {
    return this.price * 100;
  },
});

console.log(isObservable(order)); // true
console.log(isObservable(order.price)); // false, the number 4
console.log(isObservableProp(order, 'price')); // true
console.log(isObservableProp(order, 'cents')); // true
console.log(isComputedProp(order, 'cents')); // true
```

## Tester une propriété sans la lire {#properties}

- `isObservableProp(target, key)` renvoie `true` pour `price`, le champ stocké, et pour `cents`, le getter calculé.
- `isComputedProp(target, key)` renvoie `true` uniquement pour le getter calculé `cents`.

Passez un objet et une clé de type `PropertyKey`. Les deux fonctions renvoient `false` si la propriété est absente et aucune n’appelle le getter. Pour obtenir l’atome du champ, appelez [`getAtom(target, key)`](create-atom.md#getatom).

## Identifier un conteneur {#containers}

Ces fonctions acceptent une valeur de type `unknown`. Si le test réussit, TypeScript précise le type de la valeur.

| Test de type         | Type reconnu                                                                       |
| -------------------- | ---------------------------------------------------------------------------------- |
| `isObservableObject` | [Objets simples](observable.md#observable-object) et stores définis par une classe |
| `isObservableArray`  | [Tableaux](observable-array.md)                                                    |
| `isObservableMap`    | [Map](observable-map.md)                                                           |
| `isObservableSet`    | [Set](observable-set.md)                                                           |
| `isBoxedObservable`  | Une [boîte](observable-box.md) accessible en écriture                              |
| `isComputed`         | Une [valeur calculée](computed.md), même accessible en écriture                    |

```ts
import { computed, isBoxedObservable, isComputed, observable } from '@xmob/core';

const count = observable.box(2);
const doubled = computed(() => count.get() * 2);

console.log(isBoxedObservable(count), isComputed(doubled)); // true true
console.log(isComputed(doubled.get())); // false, the number 4
```

## Tester une fonction {#functions}

Passez la fonction elle-même à `isAction(fn)` ou `isFlow(fn)`. La première reconnaît les [actions](action.md) explicites et celles que xmob a déduites. La seconde vérifie si la fonction [a été enveloppée par flow](flow.md). Toutes deux renvoient un booléen.

```ts
import { action, flow, isAction, isFlow } from '@xmob/core';

const save = action(() => 'saved');
const load = flow(function* () {
  yield Promise.resolve();
});

console.log(isAction(save), isFlow(load)); // true true
```

Dans un bloc `catch`, [`isFlowCancellationError(error)`](flow.md#cancellation) indique si le flow a été annulé.
