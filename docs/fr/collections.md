# Collections et instantanés {#collections-and-snapshots}

Utilisez un [tableau](api/observable-array.md) pour l’accès par indice, une [Map](api/observable-map.md) pour la recherche par clé et un [Set](api/observable-set.md) pour les valeurs uniques. Un objet simple convient aux champs nommés. Ces quatre structures se modifient sur place.

## Modifier un tableau sur place {#arrays}

```ts
import { observable } from '@xmob/core';

const paths = observable.array(['one.ts', 'two.ts']);
paths.push('three.ts');
paths[0] = 'renamed.ts';
paths.splice(1, 1);
paths.remove('three.ts'); // true
const removed = paths.replace(['new.ts']); // ['renamed.ts']
console.log(removed, paths.length);
paths.clear();
```

`remove` supprime le premier élément correspondant et indique si la recherche a abouti. Les méthodes `replace` et `clear` renvoient les éléments retirés.

xmob suit le tableau entier. Une réaction qui lit `paths[0]` peut se relancer quand un autre indice change. Un appel tel que `splice` regroupe les écritures. La réaction ne voit que le tableau final.

## Quelles modifications une Map ou un Set signale-t-il ? {#maps-and-sets}

```ts
import { autorun, observable } from '@xmob/core';

const files = observable.map<string, { lines: number }>();
const selected = observable.set<string>();
const stop = autorun(() => console.log(files.get('a')?.lines));

files.set('b', { lines: 4 });
files.set('a', { lines: 2 });
files.get('a')!.lines++;
selected.add('a');
files.merge({ c: { lines: 5 } });
selected.replace(['b', 'c']);
stop();
```

`map.get(id)` permet de s’abonner à une clé avant sa création. Les modifications des autres clés ne déclenchent pas cet abonnement.

Au départ, `autorun` affiche `undefined`. L’ajout de la clé `'b'` ne relance pas la réaction. Quand la clé `'a'` apparaît, la réaction affiche `2` et s’abonne à `lines`. Après `lines++`, la console affiche `3`.

| Lecture                                   | Ce qui déclenche la mise à jour                                                                                     |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `map.get(id)`                             | Ajout, modification ou suppression de la valeur associée à `id`                                                     |
| `map.has(id)`                             | Apparition ou disparition de la clé                                                                                 |
| `map.size`, `map.keys()`                  | Modification des clés ou de leur ordre                                                                              |
| `map.values()`, `map.entries()`, parcours | Modification ou déplacement d’une entrée                                                                            |
| `set.has(id)`, `set.size`, parcours       | Ajout ou retrait d’éléments ou remplacement du contenu avec [`replace`](api/observable-set.md#methods-and-tracking) |

Pour actualiser uniquement les clés fournies, utilisez `map.merge(entries)`. Si les données représentent toute la Map, appelez `map.replace(entries)`. Les clés absentes disparaissent et l’ordre suit celui des données reçues.

Un Set peut envelopper un objet simple lors de l’ajout. Une recherche avec la référence d’origine risque alors d’échouer. Stockez les identifiants ou passez `{ deep: false }` pour conserver les objets d’origine. Contrairement à une Map, une modification du Set peut relancer la réaction même si le résultat de `set.has` reste le même.

## Champs ajoutés après la création {#dynamic-fields}

```ts
import { autorun, keys, observable, remove, set } from '@xmob/core';

const filters = observable<Record<string, string>>({});
const stop = autorun(() => console.log(keys(filters), filters.owner));
filters.owner = 'Ada';
set(filters, { state: 'open', owner: 'Lin' });
remove(filters, 'owner');
stop();
```

`filters.owner` suit la valeur, `'owner' in filters` la présence de la clé et `keys(filters)` l’ensemble des clés. Seule la dernière expression réagit à l’ajout d’une autre clé.

[`keys`, `values` et `entries`](api/collection-helpers.md) renvoient des tableaux. `get` lit une valeur et `has` vérifie la présence d’une clé. `set` écrit un champ, en modifie plusieurs à la fois ou ajoute une valeur à un Set. `remove` supprime un champ, une entrée de Map ou un élément de Set. Dans un tableau, il retire l’élément à l’indice donné et décale les suivants.

## Prendre un instantané avec toJS {#convert-to-plain-data}

Pour conserver l’état actuel de la collection, prenez un instantané. Même après l’ajout de `'index.ts'` à `selection.paths`, l’instantané ne contient que `'README.md'`.

```ts
import { observable, toJS } from '@xmob/core';

const selection = observable({ paths: new Set(['README.md']) });
const copy = toJS(selection);
selection.paths.add('index.ts');

console.log(copy.paths.size); // 1
console.log(JSON.stringify({ paths: [...copy.paths] }));
```

[`toJS`](api/to-js.md) extrait le contenu des boîtes et des valeurs calculées. Il copie les tableaux, Map et Set observables et les propriétés propres énumérables à clé textuelle des objets observables. Il garde les clés des Map et les objets non observables par référence et préserve les cycles entre objets observables.

Pour produire du JSON, choisissez les champs utiles, éliminez les cycles et convertissez les Map et les Set dans un format accepté par le destinataire. Ajoutez explicitement les résultats des getters nécessaires. La sortie omet les méthodes du prototype et les accesseurs non énumérables.
