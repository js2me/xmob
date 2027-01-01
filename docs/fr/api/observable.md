# observable

`observable(value)` crée un objet ou une collection observable. Pour une valeur primitive, la fonction renvoie une boîte (`box`). Dans cet exemple, `autorun` recalcule le total quand le prix ou la quantité change.

```ts
import { autorun, observable } from '@xmob/core';

const order = observable({ price: 5, quantity: 2 });
const stop = autorun(() => {
  console.log(order.price * order.quantity);
}); // 10

order.quantity = 3; // 15
stop();
```

## Valeur de retour {#signatures-and-return-values}

- `observable(record, annotations?, options?)` crée un nouvel [objet observable](#observable-object) de même type TypeScript que l’entrée.
- `observable(array, options?)` renvoie un `IObservableArray<T>`. Pour un tableau en lecture seule, appelez directement [`observable.array`](observable-array.md).
- `observable(map, options?)` renvoie une `ObservableMap<K, V>`. Pour partir d’un objet ou d’un itérable de paires, utilisez [`observable.map`](observable-map.md).
- `observable(set, options?)` renvoie un `ObservableSet<T>`. Pour partir d’un itérable quelconque, utilisez [`observable.set`](observable-set.md).
- `observable(primitive, options?)` renvoie une `IObservableValue<T>`. Lisez-la avec `get()` et modifiez-la avec `set(value)`. Utilisez [`observable.box`](observable-box.md) pour envelopper n’importe quelle valeur de cette façon.

Une valeur déjà observable ou une instance de classe définie par l’utilisateur est renvoyée telle quelle. Pour suivre les champs de la classe, appelez [`makeAutoObservable`](make-auto-observable.md) ou [`makeObservable`](make-observable.md) dans le constructeur.

## observable.object

`observable.object(props, annotations?, options?)` fonctionne comme `observable({ ... })`. Les deux créent un objet et déduisent les champs observables, [getters calculés](computed.md), [actions automatiques](make-auto-observable.md#inference) et [flows](flow.md). Modifiez l’objet renvoyé. xmob ne voit pas les écritures sur l’objet d’origine.

Si vous ne connaissez pas les noms des champs à l’avance, créez l’objet avec `const filters = observable<Record<string, string>>({})`. Une réaction qui [lit `filters.owner` avant sa première affectation](/fr/collections.md#dynamic-fields) se déclenche dès l’ajout du champ. Utilisez `'owner' in filters` pour suivre sa présence et `Object.keys(filters)` pour suivre la liste des clés. Si vos clés sont des objets, choisissez [`observable.map`](observable-map.md).

## Choisir le suivi de chaque champ {#annotations}

Pour un objet simple, passez un `AnnotationsMap<T>` en deuxième argument avec les noms de champs comme clés.

### observable.deep

`observable` et `observable.deep` suivent le remplacement du champ et convertissent récursivement les objets, tableaux, Map et Set imbriqués. C’est le réglage par défaut des champs de données déduits.

Dans le [store `review`](/fr/stores.md#start-with-a-plain-object), une réaction qui lit uniquement `review.owner.name` s’exécute si le nom change ou si vous remplacez l’objet `owner`. Modifier le compteur `review.done` ne la relance pas.

### observable.ref

La valeur reste telle quelle et xmob suit son remplacement. C’est utile pour un client externe ou un instantané remplacé en entier. Si la valeur est déjà observable, la lecture de ses champs peut toujours créer des abonnements.

### observable.shallow

xmob suit le remplacement de la collection et les changements de son contenu, tout en conservant les références aux éléments d’origine. Ici, `table.rows` est un tableau observable. Une réaction peut suivre l’ajout de lignes sans se déclencher quand `row.id` change.

```ts
import { isObservable, observable } from '@xmob/core';

const row = { id: 1 };
const table = observable(
  { rows: [row], selection: row },
  { rows: observable.shallow, selection: observable.ref },
);

console.log(isObservable(table.rows)); // true
console.log(table.rows[0] === row, table.selection === row); // true true
```

### observable.struct

À l’affectation, xmob [compare le contenu](comparer.md). Si les contenus sont égaux, le champ garde sa valeur précédente. xmob conserve la nouvelle valeur telle quelle. Traitez-la comme immuable et affectez un nouvel instantané à chaque modification.

### Exclure un champ ou utiliser des décorateurs {#excluded-fields-and-decorators}

Indiquez `false` pour exclure un membre. Avec les [décorateurs standard](/fr/stores.md#standard-decorators), écrivez `@observable accessor count = 0`. Les formes nommées `observableDeep`, `observableRef`, `observableShallow` et `observableStruct` fonctionnent comme décorateurs et comme entrées d’une table d’annotations.

## Options {#options}

Pour un objet, `CreateObservableOptions` vient après les annotations, comme dans `observable(props, {}, { deep: false })`. Pour les collections et les [boîtes](observable-box.md), les options arrivent en deuxième position.

| Option     | Effet                                                                                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `deep`     | Vaut `true` par défaut. Choisissez `false` pour conserver les références d’origine dans le conteneur.                                                                    |
| `equals`   | Compare l’ancienne et la nouvelle valeur d’un champ ou d’une boîte. Par défaut, `Object.is`. Les collections ont leurs propres règles pour les modifications d’éléments. |
| `autoBind` | Avec `true`, lie les méthodes et générateurs au nouvel objet. Par défaut, `false`.                                                                                       |
| `name`     | Donne un nom à l’objet dans [DevTools](/fr/devtools.md).                                                                                                                 |

La conversion en profondeur requiert des données sans cycle. Si une bibliothèque vous fournit un objet avec des références circulaires, rangez-le dans un champ `observable.ref`. Prenez un instantané des données observables avec [`toJS`](to-js.md).
