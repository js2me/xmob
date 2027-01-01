# makeObservable

`makeObservable(target, annotations?, options?)` modifie uniquement les membres indiqués et renvoie le même objet.

```ts
import { action, computed, makeObservable, observable } from '@xmob/core';

class Timer {
  seconds = 0;
  label = 'Elapsed';

  constructor() {
    makeObservable(this, {
      seconds: observable,
      minutes: computed,
      tick: action.bound,
    });
  }

  get minutes() {
    return Math.floor(this.seconds / 60);
  }

  tick() {
    this.seconds++;
  }
}

const timer = new Timer();
timer.tick();
console.log(timer.seconds, timer.minutes); // 1 0
```

xmob suit `seconds`, calcule `minutes` et lie l’action `tick` à l’instance de `Timer`. Sans annotation, `label` reste un champ ordinaire.

## Quelle annotation choisir ? {#annotations}

Passez un objet `AnnotationsMap<T, AdditionalKeys>` comme argument `annotations`. Chaque clé désigne une propriété existante et son entrée `AnnotationMapEntry` indique à xmob comment la traiter.

| Membre              | Annotation                                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Champ               | [`observable`, `observable.deep`, `observable.ref`, `observable.shallow`, `observable.struct`](observable.md#annotations) |
| Getter              | [`computed`](computed.md), `computed(options)` ou [`computed.struct`](computed.md#computed-struct)                        |
| Méthode             | [`action` ou `action.bound`](action.md#action-bound)                                                                      |
| Méthode génératrice | [`flow` ou `flow.bound`](flow.md#flow-bound)                                                                              |
| Tout membre         | `true` pour [laisser xmob choisir](make-auto-observable.md#inference), `false` pour ignorer le membre                     |

Pour un champ TypeScript `private`, indiquez son nom dans le deuxième paramètre de type, comme dans `makeObservable<this, 'count'>(this, { count: observable })`. Les champs JavaScript `#private` ne sont pas accessibles par leur nom.

## Options {#options}

Le troisième argument, [`CreateObservableOptions`](observable.md#options), définit les options par défaut des membres de l’objet. Une annotation explicite comme `observable.ref` est prioritaire pour le champ concerné.

Initialisez les champs et vérifiez que l’objet est encore extensible. Utilisez [`makeAutoObservable`](make-auto-observable.md) pour laisser xmob choisir la plupart des annotations, ou les [décorateurs standard](/fr/stores.md#standard-decorators) pour placer chaque annotation à côté de sa déclaration.
