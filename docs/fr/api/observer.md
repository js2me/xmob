# observer

`observer(view)`, fourni par `@xmob/core`, prend un composant fonction et conserve sa signature TypeScript. Le [plugin `xmob()` pour Vite](/fr/vite.md#tracking-jsx) sélectionne l’implémentation React ou Solid. Sans cette étape, la fonction du paquet principal déclenche l’erreur [xmob 1](/fr/errors/1.md).

```tsx
import { observable, observer } from '@xmob/core';

const unread = observable.box(2);

export const Inbox = observer(() => (
  <button onClick={() => unread.set(0)}>Unread {unread.get()}</button>
));
```

Toutes les instances d’`Inbox` partagent la valeur `unread` définie dans le module. Cliquez sur un bouton. Tous les boutons passent de `Unread 2` à `Unread 0`. Pour des compteurs indépendants, utilisez [`component`](component.md).

## React

La fonction `observer` de `@xmob/react` enveloppe le composant dans `memo` et suit les lectures observables pendant le rendu. Quand `unread` change, React relance le rendu de `Inbox`, même si les props restent identiques.

Le plugin détecte automatiquement la plupart des fonctions qui contiennent du JSX. Si la fonction ne contient aucun JSX reconnaissable, [appelez `observer` explicitement](/fr/react.md#explicit-tracking), comme dans `observer(() => String(unread.get()))`.

## Solid

Dans Solid, le plugin renvoie `view` sans la modifier. Lisez les données dans les [expressions JSX réactives](/fr/solid.md#keep-reads-inside-reactive-expressions) ou dans les fonctions qu’elles appellent. Avec `const count = unread.get()` à l’initialisation, `count` garde sa valeur initiale `2`, même après un clic.
