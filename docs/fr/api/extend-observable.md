# extendObservable

`extendObservable(target, props, annotations?, options?)` ajoute des champs et des méthodes à un objet existant. La fonction renvoie cet objet avec le type TypeScript `T & P`, où `P` décrit `props`.

```ts
import { extendObservable, isObservableProp } from '@xmob/core';

const user = { id: 42 };
const profile = extendObservable(user, { name: 'Ada' });

console.log(profile === user); // true
console.log(isObservableProp(profile, 'id')); // false
console.log(isObservableProp(profile, 'name')); // true
profile.name = 'Lin';
```

`profile` et `user` désignent le même objet. xmob suit le nouveau champ `name`, tandis que `id` reste un champ ordinaire.

## Paramètres {#parameters}

- L’objet `target` doit accepter de nouvelles propriétés. Utilisez la valeur de retour pour que TypeScript reconnaisse les nouveaux champs.
- Placez les nouveaux champs, getters et méthodes dans `props`. Par défaut, xmob [déduit leurs annotations](make-auto-observable.md#inference).
- Précisez les annotations des nouveaux membres dans `annotations` ([`AnnotationsMap<P>`](make-observable.md#annotations)). Le paramètre `options` accepte un objet de type [`CreateObservableOptions`](observable.md#options).

## Si le champ existe déjà {#updating-an-existing-key}

Modifiez un champ existant par affectation directe, par exemple `profile.name = 'Lin'`. Passer une clé déjà observable à `extendObservable` déclenche [l’erreur xmob 6](/fr/errors/6.md). Pour vous abonner avant la création de la clé, utilisez [`observable.object`](observable.md#observable-object) ou [`observable.map`](observable-map.md).
