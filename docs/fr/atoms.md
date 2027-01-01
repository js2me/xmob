# Suivre des données externes {#custom-observables}

Pour suivre la largeur d’un élément, reliez `ResizeObserver` à xmob avec [`createAtom`](api/create-atom.md). L’atome conserve la liste des abonnés. Lisez la largeur directement dans `element.clientWidth`.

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

Après le montage, appelez `const stop = watchWidth(element)`. Quand `autorun` appelle `read`, `width.reportObserved()` enregistre cette lecture. Au premier abonnement, `resize.observe(element)` lance l’observation. Quand la largeur change, `width.reportChanged()` demande à xmob de relancer la réaction.

Avant de retirer l’élément, appelez `stop()`. Au départ du dernier abonné, xmob appelle `resize.disconnect()`. Si vous appelez `read()` en dehors d’une réaction, `reportObserved()` renvoie `false` et l’observation ne démarre pas.

Utilisez `getAtom(target, key)` pour un champ ou `getAtom(target)` pour une `box` ou un `computed`. L’absence d’atome provoque [l’erreur xmob 5](errors/5.md). Pour effectuer une vérification sans exception, utilisez [`isObservable`, `isObservableProp` ou `isComputedProp`](api/is-observable.md).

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

À la première lecture de `state.count`, la console affiche `first reader` puis `0`. Après `stop()`, elle affiche `last reader left`. Les rappels restent enregistrés jusqu’à ce que vous appeliez `offStart()` et `offEnd()`.

## Planifier soi-même le rendu {#drive-tracking-manually}

Avec [`Reaction`](api/reaction-class.md), vous choisissez quand mettre à jour l’interface. Appelez `track` à chaque rendu pour que xmob réévalue les dépendances.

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

Le premier appel à `render()` affiche `0`. Après `count.set(1)`, la réaction programme un autre appel à `render`, qui affiche `1`. Appelez `dispose()` quand la vue disparaît.

Pour les abonnements courants, [`autorun` et `reaction`](reactions.md) gèrent la prochaine exécution et renvoient une fonction d’arrêt.
