# Reaction

Utilisez `new Reaction(name, invalidate, onError?)` si votre moteur de rendu doit planifier ses mises à jour. Appelez `track` pendant le rendu. Quand une dépendance change, xmob appelle `invalidate` et le moteur choisit quand relire les valeurs. Pour des mises à jour automatiques, utilisez [`reaction`](reaction.md) ou [`autorun`](autorun.md).

```ts
import { observable, Reaction } from '@xmob/core';

const label = observable.box('Draft');
const view = new Reaction('Title', () => queueMicrotask(render));

function render() {
  view.track(() => console.log(label.get()));
}

render(); // Draft
label.set('Saved');
await Promise.resolve(); // Saved
view.dispose();
```

Le premier appel à `render()` affiche `Draft`. Après `label.set('Saved')`, `invalidate` place `render` dans la file des microtâches. Quand `await Promise.resolve()` se termine, la console affiche déjà `Saved`.

## Constructeur {#constructor}

- `name: string` identifie la réaction dans les diagnostics.
- `invalidate: () => void` s’exécute quand une dépendance change. Planifiez ici un nouvel appel à `track` pour relire les valeurs et relever à nouveau les dépendances.
- `onError(error, reaction)` reçoit les erreurs synchrones levées dans `track`. Sans gestionnaire, l’erreur remonte à l’appelant.

## Méthodes {#methods}

| Méthode                 | Comportement                                                                                                                                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `track<T>(fn: () => T)` | Exécute `fn` et remplace les dépendances précédentes par celles que la fonction vient de lire. Renvoie son résultat ou `undefined` si la réaction est arrêtée définitivement ou si une erreur a été traitée. |
| `detach()`              | Annule les abonnements actuels. Le prochain appel à `track` peut se réabonner.                                                                                                                               |
| `dispose()`             | Arrête définitivement la réaction. Les appels suivants à `track` n’exécutent plus `fn`.                                                                                                                      |

Pour arrêter la réaction, vous pouvez aussi appeler `view[Symbol.dispose]()`. Pour signaler à xmob les changements d’une source externe, consultez [`createAtom`](create-atom.md).
