# Injection de dépendances {#dependency-injection}

Deux onglets peuvent afficher des projets différents tout en partageant la même session. Avec l’injection de dépendances (DI), chacun demande un nom de projet et une session. Un **injecteur** les recherche. Un **fournisseur** indique quelle valeur renvoyer ou comment la créer.

Donnez à l’application un injecteur racine et à chaque onglet un injecteur enfant. Sur le serveur, créez une racine par requête. Ici, l’onglet reçoit `project-a` de son propre injecteur et `Session` de la racine.

```ts
import { createInjector, inject, InjectionToken, Injector } from '@xmob/core';

const Workspace = new InjectionToken<string>('workspace');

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

La console affiche `project-a true`. `inject.singleton(Session)` enregistre la session dans l’injecteur racine de l’application. Fermer l’onglet déclenche `model.lifetime.signal` et laisse la session disponible à la racine.

Pour donner à chaque [modèle de composant](models.md#choose-a-factory-lifetime) son propre service, déclarez `static providers = [Service]`. xmob enregistre ces fournisseurs avant l’initialisation des champs et l’exécution du constructeur. L’enregistrement local prime sur celui du parent.

`static providers` accepte les mêmes entrées que `createInjector()`. L’option `providers` de `component()` et de `createModel()` ajoute ses entrées après les enregistrements statiques. Vous pouvez ainsi remplacer un seul service dans un test.

| Enregistrement                                                     | Qui crée et libère la valeur ?                                                                               |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `Service` ou `{ provide: Api, useClass: Service }`                 | L’injecteur qui enregistre le service crée une instance à la première demande et la libère à sa destruction. |
| `{ provide: Api, useFactory: () => new Service() }`                | Le même injecteur appelle la fabrique une seule fois, de façon synchrone, et gère son résultat.              |
| `{ provide: Name, useValue: 'docs' }`                              | Vous fournissez la valeur et restez responsable de sa gestion.                                               |
| `{ provide: Alias, useExisting: Api }`                             | Les deux jetons désignent le même fournisseur. Le nettoyage a lieu une seule fois.                           |
| `new InjectionToken('id', { factory: () => crypto.randomUUID() })` | La racine fournit la valeur par défaut sauf si un fournisseur plus proche la remplace.                       |

## Un modèle distinct par appel {#owned-models}

Appelez `inject(Product, { id })` pour créer une instance immédiatement. Pour en créer plus tard, conservez `inject.factory(Product)`. La fabrique garde l’injecteur de la page après `await`. Chaque produit possède ses abonnements et accède au panier de la page.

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

Quand la page se ferme, xmob libère ses modèles, requêtes et abonnements. Pour libérer une instance plus tôt, écrivez `using product = this.createProduct({ id })`. Consultez [l’exemple du formulaire](api/inject.md#lazy) pour charger la classe au premier appel.

## Comment inject trouve une dépendance {#resolve-dependencies}

Dans un [composant JSX imbriqué](models.md#inject-a-parent-model), appelez `inject.get(Token)` dans le corps de la fonction. Le plugin Vite fait démarrer la recherche au modèle le plus proche. Utilisez l’objet obtenu dans les gestionnaires d’événements et les rappels asynchrones.

En TypeScript sans framework, appelez `inject` à l’initialisation des champs d’un modèle ou d’un service, ou utilisez `scope.run(() => inject.get(Token))`. Récupérez la dépendance avant `await`. [L’injecteur courant](errors/8.md) est accessible seulement pendant l’appel synchrone. Pour une recherche ultérieure, gardez `scope`, vérifiez son signal et appelez `scope.get(Token)`.

Par défaut, la recherche commence ici et remonte la chaîne des parents. `self` vérifie seulement cet injecteur. `skipSelf` démarre chez son parent. Avec `optional: true`, [l’absence de fournisseur](errors/11.md) donne `null`. Une [dépendance circulaire](errors/10.md) lève toujours une exception.

Ajoutez les fournisseurs avec `scope.provide([...])` avant la première recherche. Pour un même jeton, le dernier enregistrement l’emporte jusqu’à la première demande. Le remplacer ensuite provoque [xmob 9](errors/9.md). Le parent crée ses services à partir de ses propres fournisseurs et de ceux de ses ancêtres. Il ne voit pas les enregistrements de ses enfants.

Importez les fonctions d’injection et de store par leur nom depuis `@xmob/core` pour permettre au bundler d’éliminer les exports inutilisés. `@xmob/core/di` donne accès aux mêmes classes, jetons et injecteur courant.

### Créer un service à partir d’une prop {#register-a-service-from-constructor-inputs}

Ce panneau a besoin d’un client pour son URL initiale. Enregistrez une fabrique dans le constructeur, puis appelez `inject.get(Client)`. Le client garde cette URL jusqu’au démontage du panneau.

```ts
import { inject, Injector } from '@xmob/core';

class Client {
  constructor(readonly url: string) {}
}

class Panel {
  readonly client: Client;

  constructor(readonly props: { url: string }) {
    inject
      .get(Injector)
      .provide([{ provide: Client, useFactory: () => new Client(this.props.url) }]);
    this.client = inject.get(Client);
  }
}
```

Pour obtenir un nouveau client à chaque changement d’URL, [injectez la fabrique et appelez-la depuis un getter calculé](models.md#choose-a-factory-lifetime).

## Effet de destroy {#release-services}

L’appel à `destroy()` déclenche l’annulation de `Injector.signal`. Toute recherche ultérieure provoque [xmob 7](errors/7.md). Les injecteurs enfants sont détruits avant les fonctions de nettoyage du parent. Ces fonctions s’exécutent dans l’ordre inverse, même si l’une d’elles lève une exception. Un service créé par l’injecteur peut implémenter `[Symbol.dispose]()` ou `ngOnDestroy()`. Le nettoyage est synchrone et vous pouvez rappeler `destroy()` sans risque.

L’injecteur courant arrête aussi [`autorun`, `reaction` et `when`](reactions.md). Leurs fonctions de rappel peuvent appeler `inject.get(token)` de façon synchrone à chaque exécution. Pour choisir l’injecteur, utilisez `injector.run(() => autorun(...))`. Avec `{ manualCleanup: true }`, appelez vous-même la fonction d’arrêt. Si l’abonnement peut survivre à l’injecteur, récupérez les dépendances dès le départ.

## Remplacer l’horloge dans un test {#override-a-service-in-a-test}

Le code testé attend une fonction qui renvoie un nombre. Donnez-lui un jeton typé, `Clock`. L’injecteur enfant peut fournir une fonction qui renvoie une constante pendant que le reste de l’application continue d’utiliser `Date.now`.

```ts
import { createInjector, inject, InjectionToken } from '@xmob/core';

const Clock = new InjectionToken<() => number>('clock');
const root = createInjector([{ provide: Clock, useValue: Date.now }]);
const test = root.createChild([{ provide: Clock, useValue: () => 42 }]);

const timestamp = test.run(() => inject.get(Clock)());
console.log(timestamp); // 42
test.destroy();
root.destroy();
```

Deux appels à `new InjectionToken('clock')` créent des clés distinctes malgré le nom identique. Importez partout le même jeton ou utilisez un [jeton partagé](modules.md#independent-bundles) entre des bundles indépendants.
