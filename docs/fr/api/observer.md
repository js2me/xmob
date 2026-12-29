# observer

`observer(view)`, fourni par `@xmob/core`, prend un composant fonction et conserve sa signature TypeScript. Le [plugin `xmob()` pour Vite](/fr/vite.md#tracking-jsx) sélectionne l’implémentation React ou Solid. Sans cette étape, la fonction du paquet principal déclenche l’erreur [xmob 1](/fr/errors/1.md).

```tsx
import { observable, observer } from '@xmob/core';

const unread = observable.box(2);

export const Inbox = observer(() => (
  <button onClick={() => unread.set(0)}>Unread {unread.get()}</button>
));
```

Toutes les instances de `Inbox` partagent la valeur `unread` définie dans le module. Pour un état propre à chaque instance, utilisez [`component`](component.md).

## React

Le plugin utilise `observer` de `@xmob/react`. Le composant renvoyé est mémoïsé et suit les lectures observables pendant le rendu. Une modification de `unread` planifie un nouveau rendu, même si les props restent identiques.

Le plugin détecte automatiquement la plupart des fonctions qui contiennent du JSX. Si la fonction ne contient aucun JSX reconnaissable, [appelez `observer` explicitement](/fr/react.md#explicit-tracking), comme dans `observer(() => String(unread.get()))`.

## Solid

Pour Solid, le plugin laisse la fonction intacte. Lisez les données dans les [expressions JSX réactives](/fr/solid.md#keep-reads-inside-reactive-expressions) ou dans les fonctions qu’elles appellent. Une primitive lue à l’initialisation conserve sa valeur initiale.
