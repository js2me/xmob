# createInjector

`createInjector(providers?, parent?)` renvoie un nouvel `Injector`. Passez `parent` pour accéder aux services du parent. Sans `parent`, la fonction crée un injecteur racine indépendant.

```ts
import { createInjector, Injector, inject } from '@xmob/core';

class Session {
  lifetime = inject.get(Injector);
}

const root = createInjector([Session]);
const tab = root.createChild();
const session = tab.get(Session);
console.log(session === root.get(Session)); // true

tab.destroy();
console.log(session.lifetime.destroyed); // false
root.destroy();
console.log(session.lifetime.destroyed); // true
```

`tab.get(Session)` et `root.get(Session)` renvoient la même instance. Elle appartient à `root` et reste disponible après `tab.destroy()`.

## Enregistrer un service {#providers}

Passez les fournisseurs dans un tableau `readonly Provider[]`. L’injecteur crée chaque service à la première demande et le conserve jusqu’à sa fermeture. Un enfant peut enregistrer son propre fournisseur pour le même `Token<T>`.

| Enregistrement                                       | Résultat                                                                                       |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `Service` ou `{ provide: Token, useClass: Service }` | Appelle le constructeur de `Type<T>` sans argument dans l’injecteur où vous l’avez enregistré. |
| `{ provide: Token, useFactory: fn }`                 | Appelle `fn()` dans cet injecteur et met le résultat en cache.                                 |
| `{ provide: Token, useValue: value }`                | Renvoie `value` tel quel. Vous vous chargez du nettoyage.                                      |
| `{ provide: Token, useExisting: Other }`             | Associe à `Token` la même instance qu’à `Other`.                                               |

Terminez les enregistrements avant la première recherche. Remplacer un fournisseur après cette étape déclenche l’erreur [xmob 9](/fr/errors/9.md).

## Méthodes de l’injecteur {#injector-methods}

- `get(token, options?)` renvoie la valeur associée au jeton et accepte les [mêmes options que `inject.get`](inject.md#parameters-and-return-value).
- `run(fn)` fait de cet injecteur l’injecteur courant pendant l’exécution synchrone de `fn` et renvoie son résultat.
- `provide(providers)` ajoute des fournisseurs à l’injecteur courant.
- `createChild(providers?)` crée un injecteur enfant avec ses propres fournisseurs.
- `destroy()` ferme l’injecteur. Vous pouvez répéter cet appel sans risque. Après la fermeture, `get` déclenche l’erreur [xmob 7](/fr/errors/7.md). La méthode `[Symbol.dispose]()` appelle aussi `destroy()`.

## Libérer les ressources d’un service {#lifetime}

Pour annuler une requête à la fermeture de l’injecteur, passez `inject.get(Injector).signal` de type `AbortSignal` à `fetch`. À l’émission du signal, `destroyed` passe à `true`.

Enregistrez une fonction de nettoyage avec `onDestroy(fn)`. La fonction renvoyée permet de désinscrire `fn`. Si la fermeture a déjà commencé, `onDestroy` exécute `fn` immédiatement.

Après l’annulation, l’injecteur ferme ses enfants, puis exécute les fonctions de nettoyage dans l’ordre inverse de leur enregistrement. Si une fonction lève une exception, l’injecteur exécute les autres et regroupe les erreurs dans une `AggregateError`.

Pour libérer de façon synchrone les ressources d’un service créé par une classe ou une fabrique, implémentez `[Symbol.dispose]()` ou `ngOnDestroy()`. L’injecteur [arrête aussi ses abonnements](/fr/di.md#release-services), sauf si vous avez choisi le nettoyage manuel.
