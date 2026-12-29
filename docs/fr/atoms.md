# Suivre des données externes {#custom-observables}

Le navigateur connaît déjà la largeur d’un élément. Pour l’utiliser dans une réaction, reliez `ResizeObserver` à xmob avec `createAtom`. L’atome signale à xmob les lectures de la largeur et les changements possibles. La valeur reste dans le navigateur.

## Surveiller la largeur d’un élément {#connect-an-external-source}

```ts
import { autorun, createAtom } from '@xmob/core';

export function watchWidth(element: HTMLElement) {
  const resize = new ResizeObserver(() => width.reportChanged());
  const width = createAtom(
    'element width',
    () => resize.observe(element),
    () => resize.disconnect(),
  );

  function read() {
    width.reportObserved();
    return element.clientWidth;
  }

  return autorun(() => console.log(read()));
}
```

Après le montage, appelez `const stop = watchWidth(element)`, puis `stop()` au retrait de l’élément. Un seul `ResizeObserver` peut servir tous les abonnés et se déconnecte au départ du dernier. Hors suivi, `reportObserved()` renvoie `false` sans démarrer l’observation.

Pour une valeur déjà observable, utilisez `getAtom(target, key)` pour un champ ou `getAtom(target)` pour une boîte ou une valeur calculée. L’absence d’atome provoque [xmob 5](errors/5.md). Pour un simple oui ou non, utilisez `isObservable`, `isObservableProp` ou `isComputedProp`.

## Détecter le premier abonnement et le dernier départ {#listen-to-an-existing-observable}

```ts
import { autorun, observable, onBecomeObserved, onBecomeUnobserved } from '@xmob/core';

const state = observable({ count: 0 });
const offStart = onBecomeObserved(state, 'count', () => console.log('first reader'));
const offEnd = onBecomeUnobserved(state, 'count', () => console.log('last reader left'));
const stop = autorun(() => console.log(state.count));
stop();
offStart();
offEnd();
```

Les rappels restent enregistrés après le départ du dernier abonné. Retirez-les séparément si les prochains abonnements ne vous intéressent plus.

## Planifier soi-même le rendu {#drive-tracking-manually}

Avec `Reaction`, le moteur de rendu décide du moment où redessiner. Appelez `track` à chaque rendu, car l’image suivante peut dépendre d’autres données.

```ts
import { observable, Reaction } from '@xmob/core';

const count = observable.box(0);
const view = new Reaction('label', () => queueMicrotask(render));

function render() {
  view.track(() => console.log(count.get()));
}

render();
count.set(1);
await Promise.resolve();
view.dispose();
```

Pour les abonnements courants, [`autorun` et `reaction`](reactions.md) gèrent la prochaine exécution et renvoient une fonction d’arrêt.
