# createAtom

`createAtom(name, onObserved?, onUnobserved?)` renvoie un `IAtom` qui relie une valeur externe à xmob. Votre code conserve la valeur. L’atome mémorise les fonctions qui la lisent et les avertit quand elle change.

```ts
import { autorun, createAtom } from '@xmob/core';

let width = 320;
const size = createAtom(
  'width',
  () => console.log('Start'),
  () => console.log('Stop'),
);

function readWidth() {
  size.reportObserved();
  return width;
}

const stop = autorun(() => console.log(readWidth())); // Start, 320
width = 640;
size.reportChanged(); // 640
stop(); // Stop
```

L’affectation `width = 640` modifie une variable ordinaire. La console affiche `640` dès que vous appelez `size.reportChanged()`.

## IAtom

Passez un nom sous forme de chaîne et, si besoin, deux fonctions de rappel de type `Lambda` (`() => void`). Ouvrez la connexion à la source dans `onObserved` au premier abonnement. Fermez-la dans `onUnobserved` au départ du dernier abonné.

- Appelez `reportObserved(): boolean` dans le getter. La méthode enregistre la lecture et renvoie `false` si personne ne la suit.
- Une fois la valeur à jour, appelez `reportChanged(): void` pour avertir les abonnés.

Pour créer un atome sans fonction de rappel, utilisez `new Atom()`. Voyez comment [suivre la taille d’un élément](/fr/atoms.md#connect-an-external-source) dans le navigateur avec `ResizeObserver`.

## getAtom

`getAtom(target, key?)` renvoie un `IAtom` existant. Passez directement la boîte, la valeur calculée ou la collection observable. Pour un champ, passez l’objet et la clé du champ. Si le champ n’a pas d’atome, xmob déclenche l’erreur [xmob 5](/fr/errors/5.md). Vous pouvez le vérifier au préalable avec [`isObservableProp`](is-observable.md#properties).

Pour une `ObservableMap`, suivez une clé avec `map.has(key)`.

## onBecomeObserved et onBecomeUnobserved {#onbecomeobserved-and-onbecomeunobserved}

`onBecomeObserved(target, callback)` exécute la fonction de rappel au premier abonnement. Pour suivre un champ, précisez aussi sa clé, comme dans `onBecomeObserved(user, 'name', callback)`. `onBecomeUnobserved` prend les mêmes arguments et exécute la fonction au départ du dernier abonné. Chaque appel renvoie une fonction qui retire uniquement l’écouteur concerné.

```ts
import { autorun, observable, onBecomeObserved, onBecomeUnobserved } from '@xmob/core';

const user = observable({ name: 'Ada' });
const offStart = onBecomeObserved(user, 'name', () => console.log('Start'));
const offEnd = onBecomeUnobserved(user, 'name', () => console.log('Stop'));

const stop = autorun(() => console.log(user.name)); // Start, Ada
stop(); // Stop
offStart();
offEnd();
```

L’appel à `stop()` arrête l’abonnement. Utilisez `offStart()` et `offEnd()` pour retirer les deux rappels.
