# comparer

Pour choisir les changements qui déclenchent une mise à jour, passez une fonction de comparaison dans l’option `equals` de [`computed`](computed.md), [`reaction`](reaction.md) ou [`observable.box`](observable-box.md).

Utilisez `comparer.shallow` si chaque lecture produit un nouveau tableau. Un changement de référence ne déclenche pas l’effet si les éléments restent identiques.

```ts
import { comparer, observable, reaction } from '@xmob/core';

const cart = observable({ item: 'tea', count: 1 });
const stop = reaction(
  () => [cart.item, cart.count > 0],
  ([item, available]) => console.log(item, available),
  { equals: comparer.shallow },
);

cart.count = 2; // same pair, no output
cart.count = 0; // tea false
stop();
```

Quand `cart.count` passe de `1` à `2`, la fonction renvoie un nouveau tableau avec les mêmes éléments `['tea', true]`. `comparer.shallow` considère ces tableaux comme égaux. L’effet se déclenche quand le stock est épuisé.

## Choisir une méthode de comparaison {#functions}

Les quatre fonctions respectent la signature `IEqualsComparer<T> = (previous: T, next: T) => boolean`. Si la fonction renvoie `true`, xmob ignore la mise à jour. Vous pouvez écrire votre propre fonction. Les lectures effectuées pendant la comparaison [ne sont pas suivies](untracked.md).

- `comparer.default` (`compareDefault`) utilise `Object.is`. Deux valeurs `NaN` sont égales, mais `0` et `-0` sont distincts.
- `comparer.identity` (`compareIdentity`) utilise `===`. Deux valeurs `NaN` sont distinctes et les deux zéros sont égaux.
- `comparer.shallow` (`compareShallow`) s’arrête au premier niveau. Deux objets imbriqués sont égaux si leurs références désignent le même objet.
- `comparer.structural` (`compareStructural`) compare le contenu des valeurs à tous les niveaux.

## Comparaison des collections {#collection-equality}

`shallow` et `structural` comparent les objets par leurs clés de type chaîne énumérables et les tableaux par position. L’ordre de parcours compte pour les Map et les Set. Si une clé de Map est un objet, sa référence doit être identique même pour une comparaison structurelle. Les dates se comparent par horodatage et les expressions régulières par leur représentation textuelle.

Comparer un objet à lui-même après l’avoir modifié ne permet pas de retrouver ses anciennes valeurs. Renvoyez le champ qui vous intéresse ou créez une nouvelle copie à chaque exécution, comme dans l’exemple.
