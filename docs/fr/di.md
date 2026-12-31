# Injection de dépendances {#dependency-injection}

L’**injecteur** recherche les dépendances par jeton. Un **fournisseur** définit une valeur ou indique comment la créer. Un injecteur enfant hérite des fournisseurs de son parent et peut les redéfinir localement.

`component` crée et détruit l’injecteur du modèle. Utilisez [`createInjector`](api/create-injector.md) pour gérer vous-même la durée de vie des dépendances, par exemple dans un test.

L’injecteur où la classe est enregistrée gère la durée de vie de l’instance. Après `tab.destroy()`, l’instance de `Session` reste disponible à la racine. En [SSR](ssr.md#per-request-state), créez une racine par requête.

```ts
import { createInjector, inject, Injector } from '@xmob/core';

const Workspace = inject.token<string>('workspace');

class Session {
  id = crypto.randomUUID();
}

class Tab {
  workspace = inject.get(Workspace);
  session = inject.singleton(Session);
  lifetime = inject.get(Injector);
}

const root = createInjector();
const tab = root.createChild([Tab, { provide: Workspace, useValue: 'project-a' }]);
const model = tab.get(Tab);

console.log(model.workspace, model.session === root.get(Session));
tab.destroy();
console.log(model.lifetime.signal.aborted);
root.destroy();
```

## Où enregistrer un service {#register-providers}

Pour créer une instance de `Service` par [modèle de composant](models.md#choose-a-factory-lifetime), appelez `inject.scoped(Service)` dans un champ ou le constructeur. Il enregistre et résout le service dans l’injecteur courant, sauf si un fournisseur y est déjà enregistré. Les descendants retrouvent la même instance avec `inject.get(Service)`. Utilisez `inject.provide(Service, ...args)` pour un enregistrement différé si seuls les descendants ont besoin du service.

Pour définir explicitement la portée, `component` et `createModel` acceptent les options `injector` et `providers`. Ces fournisseurs utilisent le même format que `createInjector()` et sont enregistrés avant l’initialisation du modèle. Pour remplacer des dépendances dans un test, utilisez les options de [`createModel`](api/create-model.md#parameters).

| Enregistrement                                               | Qui crée et libère la valeur ?                                                                               |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `Service` ou `{ provide: Api, useClass: Service }`           | L’injecteur qui enregistre le service crée une instance à la première demande et la libère à sa destruction. |
| `{ provide: Api, useFactory: () => new Service() }`          | Le même injecteur appelle la fabrique une seule fois, de façon synchrone, et gère son résultat.              |
| `{ provide: Name, useValue: 'docs' }`                        | Vous fournissez la valeur et restez responsable de sa gestion.                                               |
| `{ provide: Alias, useExisting: Api }`                       | Les deux jetons désignent le même fournisseur. Le nettoyage a lieu une seule fois.                           |
| `inject.token('id', { factory: () => crypto.randomUUID() })` | La racine fournit la valeur par défaut sauf si un fournisseur plus proche la remplace.                       |

## Un modèle distinct par appel {#owned-models}

Chaque instance de `Product` a ses propres abonnements. Dans `Product`, utilisez `inject.get(Cart)` pour partager l’instance de `Cart` de `ProductPage`. Avec `inject.scoped(Cart)`, chaque instance de `Product` aurait son propre `Cart`.

```ts
import { inject } from '@xmob/core';

class Cart {
  items: number[] = [];
}

class Product {
  cart = inject.get(Cart);
  constructor(readonly props: { id: number }) {}
}

class ProductPage {
  cart = inject.scoped(Cart);
  first = inject(Product, { id: 1 });
  createProduct = inject.factory(Product);

  select(id: number) {
    return this.createProduct({ id });
  }
}
```

La fabrique conserve l’injecteur de `ProductPage` et fonctionne après `await`. Chaque instance de `Product` dispose de son propre injecteur enfant. La destruction du parent libère les modèles, leurs requêtes et leurs abonnements. Utilisez [`using`](api/inject.md#lazy) pour libérer une instance plus tôt.

## Comment inject trouve une dépendance {#resolve-dependencies}

Dans un [composant JSX imbriqué](models.md#inject-a-parent-model), appelez `inject.get(Token)` dans le corps de la fonction. Le plugin Vite fait démarrer la recherche au modèle le plus proche. Utilisez l’objet obtenu dans les gestionnaires d’événements et les rappels asynchrones.

En TypeScript sans framework, appelez `inject` à l’initialisation des champs d’un modèle ou d’un service, ou utilisez `scope.run(() => inject.get(Token))`. Récupérez la dépendance avant `await`. [L’injecteur courant](errors/8.md) est accessible seulement pendant l’appel synchrone. Pour une recherche ultérieure, gardez `scope`, vérifiez son signal et appelez `scope.get(Token)`.

Par défaut, la recherche commence ici et remonte la chaîne des parents. `self` vérifie seulement cet injecteur. `skipSelf` démarre chez son parent. Avec `optional: true`, [l’absence de fournisseur](errors/11.md) donne `null`. Une [dépendance circulaire](errors/10.md) lève toujours une exception.

Ajoutez les fournisseurs avec `scope.provide([...])` avant la première recherche. Pour un même jeton, le dernier enregistrement l’emporte jusqu’à la première demande. Le remplacer ensuite provoque [xmob 9](errors/9.md). Le parent crée ses services à partir de ses propres fournisseurs et de ceux de ses ancêtres. Il ne voit pas les enregistrements de ses enfants.

Importez les fonctions d’injection et de store par leur nom depuis `@xmob/core` pour permettre au bundler d’éliminer les exports inutilisés. `@xmob/core/di` donne accès aux mêmes classes, jetons et injecteur courant.

### Créer un service à partir d’une prop {#register-a-service-from-constructor-inputs}

Passez les arguments du constructeur directement à `inject.scoped`. L’injecteur met en cache la première instance de `Client`. Modifier `props.url` ne recrée pas l’instance.

```ts
import { inject } from '@xmob/core';

class Client {
  constructor(readonly url: string) {}
}

class Panel {
  readonly client: Client;

  constructor(readonly props: { url: string }) {
    this.client = inject.scoped(Client, this.props.url);
  }
}
```

Pour obtenir un nouveau client à chaque changement d’URL, [injectez la fabrique et appelez-la depuis un getter calculé](models.md#choose-a-factory-lifetime).

## Effet de destroy {#release-services}

L’appel à `destroy()` déclenche l’annulation de `Injector.signal`. Toute recherche ultérieure provoque [xmob 7](errors/7.md). Les injecteurs enfants sont détruits avant les fonctions de nettoyage du parent. Ces fonctions s’exécutent dans l’ordre inverse, même si l’une d’elles lève une exception. Un service créé par l’injecteur peut implémenter `[Symbol.dispose]()` ou `ngOnDestroy()`. Le nettoyage est synchrone et vous pouvez rappeler `destroy()` sans risque.

L’injecteur courant arrête aussi [`autorun`, `reaction` et `when`](reactions.md). Leurs fonctions de rappel peuvent appeler `inject.get(token)` de façon synchrone à chaque exécution. Pour choisir l’injecteur, utilisez `injector.run(() => autorun(...))`. Avec `{ manualCleanup: true }`, appelez vous-même la fonction d’arrêt. Si l’abonnement peut survivre à l’injecteur, récupérez les dépendances dès le départ.

## Remplacer un fournisseur dans un test {#override-a-service-in-a-test}

Redéfinissez `Clock` dans un injecteur enfant pour isoler le test sans modifier `Date.now` globalement.

```ts
import { createInjector, inject } from '@xmob/core';

const Clock = inject.token<() => number>('clock');
const root = createInjector([{ provide: Clock, useValue: Date.now }]);
const test = root.createChild([{ provide: Clock, useValue: () => 42 }]);

const timestamp = test.run(() => inject.get(Clock)());
console.log(timestamp); // 42
test.destroy();
root.destroy();
```

Deux appels à `inject.token('clock')` créent des clés distinctes malgré le nom identique. Importez partout le même jeton ou utilisez un [jeton partagé](modules.md#independent-bundles) entre des bundles indépendants.
