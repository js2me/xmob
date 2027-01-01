# Injection de dépendances {#dependency-injection}

Comment donner au bouton « Ajouter au panier » accès au panier du catalogue sans le passer dans les props ? Créez le panier dans le modèle du catalogue avec [`inject.scoped(Cart)`](api/inject.md#model). Le composant imbriqué `AddToCart` récupère la même instance avec [`inject.get(Cart)`](models.md#inject-a-parent-model).

```tsx
import { component, inject, observable } from '@xmob/core';

class Cart {
  count = observable.box(0);
}

class CatalogModel {
  cart = inject.scoped(Cart);
}

function AddToCart() {
  const cart = inject.get(Cart);
  return (
    <button onClick={() => cart.count.set(cart.count.get() + 1)}>Ajouter au panier</button>
  );
}

export const Catalog = component(CatalogModel, (model) => (
  <section>
    <AddToCart />
    <output>Panier : {model.cart.count.get()}</output>
  </section>
));
```

Ajoutez deux composants `<Catalog />` à la page. Cliquez deux fois sur le bouton du premier catalogue. Son compteur affiche **Panier : 2** et celui du second affiche toujours **Panier : 0**. Chaque catalogue a son propre panier.

## Durée de vie d’un service {#release-services}

Le panier existe aussi longtemps que le catalogue. Avec [`component`](api/component.md), xmob crée l’injecteur du modèle au montage et le ferme au démontage. Vous n’avez pas à appeler `destroy()`.

- Si vous retirez seulement le bouton `AddToCart`, le compteur indique toujours deux articles.
- Si vous démontez tout le composant `Catalog`, xmob libère son modèle et son panier. Au prochain montage, le compteur repart de zéro.
- Pour conserver le panier quand vous changez de page, [enregistrez-le chez un parent commun](scopes.md#project-state) qui reste à l’écran.

Par défaut, xmob arrête les abonnements [`autorun`, `reaction` et `when`](reactions.md) créés dans le modèle. Si vous lancez un minuteur dans [`onMount`](api/component.md#lifetime), renvoyez une fonction qui l’arrête. xmob l’appellera au démontage.

## Où enregistrer un service ? {#register-providers}

L’**injecteur** recherche un service à partir d’une clé appelée **jeton**. Dans l’exemple du panier, la classe `Cart` sert de jeton. Le **fournisseur** indique comment créer le service ou quelle valeur existante renvoyer.

- Si le parent et ses descendants utilisent le service, appelez `inject.scoped(Service)` dans le modèle du parent. C’est ainsi que `CatalogModel` obtient le panier.
- Si seuls les descendants utilisent le service, appelez [`inject.provide(Service, ...args)`](api/inject.md#model) dans le constructeur du parent. L’injecteur créera le service dès qu’un descendant le demandera.
- Pour réutiliser l’injecteur de l’application ou remplacer un service dans un test, passez [`injector` ou `providers`](models.md#component-options) à `component` ou à `createModel`. xmob enregistre les fournisseurs avant d’initialiser les champs du modèle.

| Enregistrement                                               | Qui crée et libère la valeur ?                                                                                               |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `Service` ou `{ provide: Api, useClass: Service }`           | L’injecteur crée l’instance à la première demande et la libère à sa fermeture.                                               |
| `{ provide: Api, useFactory: () => new Service() }`          | L’injecteur appelle la fabrique une seule fois, de façon synchrone. Il conserve le résultat et le libère à sa fermeture.     |
| `{ provide: Name, useValue: 'docs' }`                        | L’injecteur renvoie la valeur fournie. Il revient au code qui la fournit de la libérer.                                      |
| `{ provide: Alias, useExisting: Api }`                       | Les deux jetons donnent accès au même service. L’injecteur ne le libère qu’une fois.                                         |
| `inject.token('id', { factory: () => crypto.randomUUID() })` | L’injecteur racine appelle la fabrique à la première demande. Vous pouvez définir une autre valeur dans un injecteur enfant. |

## Un modèle par appel {#owned-models}

Chaque appel à `inject(Product, { id })` crée un modèle de produit, même si `id` est identique. Pour partager un panier entre tous les produits, créez-le dans `ProductPage` avec `inject.scoped(Cart)`.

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

La fabrique conserve l’injecteur de `ProductPage` et fonctionne après `await`. Chaque instance de `Product` possède son propre injecteur enfant. Quand le parent disparaît, xmob libère les modèles et annule leurs requêtes et abonnements. Pour les libérer plus tôt, utilisez [`using`](api/inject.md#lazy).

## Comment inject recherche une dépendance {#resolve-dependencies}

Dans un [composant JSX imbriqué](models.md#inject-a-parent-model), appelez `inject.get(Token)` dans le corps de la fonction. Avec le plugin Vite, xmob commence par l’injecteur du modèle le plus proche. Dans les gestionnaires d’événements et les fonctions asynchrones, réutilisez l’objet obtenu.

En TypeScript sans JSX, appelez `inject.get(Token)` à l’initialisation des champs du modèle ou du service. Pour choisir explicitement un injecteur, utilisez `scope.run(() => inject.get(Token))`.

[L’injecteur courant](errors/8.md) n’est disponible que pendant l’appel synchrone. Récupérez la dépendance avant `await` ou conservez `scope`. Après `await`, vérifiez `scope.signal.aborted` et appelez `scope.get(Token)` si l’injecteur est encore actif.

Par défaut, xmob recherche le fournisseur en remontant de l’injecteur courant jusqu’à la racine. Il ignore les fournisseurs des descendants.

- Avec `{ self: true }`, xmob consulte uniquement l’injecteur courant.
- Avec `{ skipSelf: true }`, la recherche commence chez le parent.
- Avec `{ optional: true }`, vous obtenez `null` si [aucun fournisseur ne correspond](errors/11.md). Une [dépendance circulaire](errors/10.md) déclenche toujours une exception.

Ajoutez des fournisseurs avec `scope.provide([...])`. Jusqu’à la première demande du jeton, le dernier fournisseur enregistré l’emporte. Une fois la valeur obtenue, remplacer ce fournisseur déclenche [l’erreur xmob 9](errors/9.md).

Importez les fonctions par leur nom depuis `@xmob/core` pour que l’outil de compilation puisse éliminer le code inutilisé. Le point d’entrée `@xmob/core/di` expose les mêmes classes, jetons et injecteur courant.

### Passer une prop à un service {#register-a-service-from-constructor-inputs}

Passez les arguments du constructeur du service à `inject.scoped`. Ici, `Panel` crée un client avec l’adresse fournie par `props.url`.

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

Si `props.url` change, l’injecteur continue de renvoyer le même `Client`. Si chaque nouvelle URL nécessite un autre client, [récupérez une fabrique avec `inject.get` et appelez-la dans un getter calculé](models.md#choose-a-factory-lifetime).

## Remplacer un fournisseur dans un test {#override-a-service-in-a-test}

Pour obtenir toujours la même heure dans un test, redéfinissez `Clock` dans un injecteur enfant. Cet exemple n’utilise aucun composant. Le test crée donc lui-même l’injecteur racine avec [`createInjector()`](api/create-injector.md).

```ts
import { createInjector, inject } from '@xmob/core';

const Clock = inject.token<() => number>('clock');
const root = createInjector([{ provide: Clock, useValue: Date.now }]);
const test = root.createChild([{ provide: Clock, useValue: () => 42 }]);

const timestamp = test.run(() => inject.get(Clock)());
console.log(timestamp); // 42
root.destroy();
```

À la fin du test, un seul appel à [`root.destroy()`](api/create-injector.md#injector-methods) suffit. xmob ferme aussi l’injecteur enfant `test`.

Deux appels à `inject.token('clock')` créent deux clés distinctes. Importez la même instance du jeton ou utilisez [`inject.token.shared` pour des bundles indépendants](modules.md#independent-bundles).
