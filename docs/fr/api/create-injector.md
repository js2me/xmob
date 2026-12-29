# createInjector

`createInjector(providers?, parent?)` renvoie un `Injector`. Omettez `parent` pour créer une racine indépendante. L’injecteur crée chaque service à sa première utilisation et le conserve jusqu’à sa propre destruction.

Dans cet exemple, l’onglet est le premier à demander `Session`. Comme le service est enregistré à la racine, la session reste ouverte à la fermeture de l’onglet et prend fin à la fermeture de la racine.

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

## Enregistrer un service {#providers}

Passez un tableau `readonly Provider[]`. L’instance créée par un fournisseur appartient à l’injecteur où il est enregistré. Un enfant peut enregistrer son propre fournisseur pour le même `Token<T>`.

| Enregistrement                                       | Résultat                                                                                       |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `Service` ou `{ provide: Token, useClass: Service }` | Appelle le constructeur de `Type<T>` sans argument dans l’injecteur où vous l’avez enregistré. |
| `{ provide: Token, useFactory: fn }`                 | Appelle `fn()` dans cet injecteur et met le résultat en cache.                                 |
| `{ provide: Token, useValue: value }`                | Renvoie `value` tel quel. Vous vous chargez du nettoyage.                                      |
| `{ provide: Token, useExisting: Other }`             | Associe à `Token` la même instance qu’à `Other`.                                               |

Terminez les enregistrements avant la première recherche. Remplacer un fournisseur après cette étape déclenche l’erreur [xmob 9](/fr/errors/9.md).

## Méthodes de l’injecteur {#injector-methods}

- `get(token, options?)` recherche un service et accepte les [mêmes options que `inject.get`](inject.md#parameters-and-return-value).
- `run(fn)` fait de cet injecteur l’injecteur courant pendant l’exécution synchrone de `fn`, puis renvoie le résultat de `fn`.
- `provide(providers)` ajoute des fournisseurs à cet injecteur. `createChild(providers?)` crée un injecteur enfant avec ses propres enregistrements.
- `destroy()` ferme l’injecteur une seule fois. Toute recherche ultérieure déclenche l’erreur [xmob 7](/fr/errors/7.md). `Symbol.dispose` appelle aussi `destroy()`.

## signal · onDestroy {#lifetime}

Appelez `inject.get(Injector)` pour savoir quand un service doit s’arrêter. Au début de la fermeture, `signal` (de type `AbortSignal`) se déclenche et `destroyed` passe à `true`.

Enregistrez une fonction de nettoyage avec `onDestroy(fn)`. La fonction renvoyée permet de désinscrire `fn`. Si la fermeture a déjà commencé, `onDestroy` exécute `fn` immédiatement.

L’injecteur ferme d’abord ses enfants, puis exécute les fonctions de nettoyage dans l’ordre inverse de leur enregistrement. Un service créé par une classe ou une fabrique peut implémenter `[Symbol.dispose]()` ou `ngOnDestroy()`. L’injecteur arrête également ses [abonnements](autorun.md), sauf si vous avez choisi le nettoyage manuel.
