# Collections et instantanés {#collections-and-snapshots}

Dans une liste de fichiers, un [tableau](api/observable-array.md) fixe l’ordre d’affichage, une [Map](api/observable-map.md) retrouve un fichier par son identifiant et un [Set](api/observable-set.md) conserve les identifiants sélectionnés. Un objet simple convient aux filtres nommés comme `owner`. Ces quatre structures peuvent être modifiées sur place.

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

`remove` supprime le premier élément correspondant et indique si la recherche a abouti. Ici, `replace` remplace le dernier chemin, `renamed.ts`, par `new.ts`. Les méthodes `replace` et `clear` renvoient les éléments retirés.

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

La première lecture de `files.get('a')` renvoie `undefined` et abonne la réaction à cette clé. L’ajout de `b` n’affiche rien. L’ajout de `a` affiche `2`, puis la modification de son champ `lines` affiche `3`.

| Lecture                                   | Ce qui déclenche la mise à jour                                 |
| ----------------------------------------- | --------------------------------------------------------------- |
| `map.get(id)`                             | Ajout, modification ou suppression de la valeur associée à `id` |
| `map.has(id)`                             | Apparition ou disparition de la clé                             |
| `map.size`, `map.keys()`                  | Modification des clés ou de leur ordre                          |
| `map.values()`, `map.entries()`, parcours | Modification ou déplacement d’une entrée                        |
| `set.has(id)`, `set.size`, parcours       | Ajout ou retrait d’éléments                                     |

Pour actualiser uniquement les clés fournies, utilisez `map.merge(entries)`. Si les données représentent toute la Map, appelez `map.replace(entries)`. Les clés absentes disparaissent et l’ordre suit celui des données reçues. Un changement d’ordre seul ne déclenche ni les abonnés à `get(id)` ni ceux à `has(id)`. Remplacer la valeur d’une clé existante affecte `get(id)`, tandis que `has(id)` reste vrai.

Un Set peut envelopper un objet simple lors de l’ajout. Une recherche avec la référence d’origine risque alors d’échouer. Stockez les identifiants ou passez `{ deep: false }` pour conserver les objets d’origine.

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

Cet `autorun` lit à la fois `keys(filters)` et `filters.owner`. Ajouter `state` modifie la liste des clés. Une réaction qui lirait seulement `filters.owner` ignorerait cet ajout. Pour suivre uniquement la présence de `owner`, lisez `'owner' in filters`. Passer de `'Ada'` à `'Lin'` laisse ce test vrai.

[`keys`, `values` et `entries`](api/collection-helpers.md) renvoient des tableaux. `get` lit une valeur et `has` vérifie la présence d’une clé. `set` écrit un champ, en modifie plusieurs à la fois ou ajoute une valeur à un Set. `remove` supprime un champ, une entrée de Map ou un élément de Set. Dans un tableau, il retire l’élément à l’indice donné et décale les suivants.

## Prendre un instantané avec toJS {#convert-to-plain-data}

```ts
import { observable, toJS } from '@xmob/core';

const selection = observable({ paths: new Set(['README.md']) });
const copy = toJS(selection);
selection.paths.add('index.ts');

console.log(copy.paths.size); // 1
console.log(JSON.stringify({ paths: [...copy.paths] }));
```

Après l’ajout de `index.ts` au Set d’origine, l’instantané ne contient toujours qu’un chemin. [`toJS`](api/to-js.md) extrait le contenu des boîtes et des valeurs calculées. Il copie les tableaux, Map et Set observables et les propriétés propres énumérables à clé textuelle des objets observables. Il garde les clés des Map et les objets non observables par référence et préserve les cycles entre objets observables.

Pour produire du JSON, choisissez les champs utiles, éliminez les cycles et convertissez les Map et les Set dans un format accepté par le destinataire. Ici, `paths` devient un tableau. Ajoutez explicitement les résultats des getters nécessaires. La sortie omet les méthodes du prototype et les accesseurs non énumérables.
