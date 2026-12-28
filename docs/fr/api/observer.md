# observer

`observer(view)`, fourni par `@xmob/core`, prend un composant fonction et conserve sa signature TypeScript. Le [plugin `xmob()` pour Vite](/fr/vite.md#tracking-jsx) sélectionne l’implémentation React ou Solid. Sans cette étape, la fonction du paquet principal déclenche l’erreur [xmob 1](/fr/errors/1.md).

```tsx
import { observable, observer } from '@xmob/core';

const unread = observable.box(2);

export const Inbox = observer(() => (
  <button onClick={() => unread.set(0)}>Unread {unread.get()}</button>
));
```

Affichez deux instances de `Inbox` et cliquez sur l’un des boutons. Les deux passent de `Unread 2` à `Unread 0`, car ils partagent la boîte `unread` du module. Pour donner à chaque instance son propre état, utilisez [`component`](component.md).

## React

Le plugin utilise `observer` de `@xmob/react`. Le composant renvoyé est mémoïsé et suit les lectures observables pendant le rendu. Une modification de `unread` planifie un nouveau rendu, même si les props restent identiques.

Le plugin détecte automatiquement la plupart des fonctions qui contiennent du JSX. Si la fonction ne contient aucun JSX reconnaissable, [appelez `observer` explicitement](/fr/react.md#explicit-tracking), comme dans `observer(() => String(unread.get()))`.

## Solid

Le plugin laisse la fonction telle quelle. Solid suit `unread.get()` dans l’[expression JSX](/fr/solid.md#keep-reads-inside-reactive-expressions) du bouton. Si vous lisez le compteur une seule fois à l’initialisation, le bouton garde la valeur initiale. Lisez-le dans le JSX ou dans une fonction appelée par le JSX.
