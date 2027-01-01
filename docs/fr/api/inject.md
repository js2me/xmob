# inject

L’injecteur courant gère les [modèles créés avec `inject`](/fr/di.md#owned-models). Sa destruction libère ces instances, leurs abonnements et leurs requêtes.

## Comment appeler inject {#models}

| Appel                                         | Résultat                                                        |
| --------------------------------------------- | --------------------------------------------------------------- |
| `inject(Cart)`                                | Une nouvelle instance du modèle `Cart` à chaque appel           |
| `inject(Product, { id })`                     | Une nouvelle instance de `Product` même à `id` identique        |
| `inject.singleton(Session)`                   | Une instance de `Session` par injecteur racine                  |
| `inject.scoped(Cart)`                         | Une instance de `Cart` propre à l’injecteur courant             |
| `inject.provide(Cart)`                        | Enregistre un fournisseur local sans le créer                   |
| `inject.factory(Product)`                     | Une fabrique synchrone d’instances de `Product`                 |
| `inject.lazy(() => import('./product-form'))` | Une fabrique asynchrone d’instances de `ProductForm`            |
| `inject.get(token, options?)`                 | La valeur du fournisseur le plus proche pour `token`            |
| `inject.optional(token, options?)`            | La valeur de `get` ou `null` si aucun fournisseur ne correspond |
| `inject.token<string>('API_URL')`             | Une nouvelle clé pour une valeur de type `string`               |
| `inject.token.shared<string>(id)`             | La même clé pour un même `id` dans plusieurs bundles            |

## Chargement différé d’un modèle {#lazy}

La fabrique `createForm` charge le module au premier appel. Deux appels simultanés partagent le même import et créent deux instances de `ProductForm`, chacune avec son propre brouillon `draft`.

<<< ../../../examples/models/product-page.ts

Grâce à `using`, `openForm` libère le formulaire à la sortie de la fonction. Avec `return await form.open()`, elle attend la fermeture de la boîte de dialogue. Sans `await`, elle renverrait la promesse et libérerait le formulaire immédiatement.

Après un échec de l’import, l’appel suivant réessaie. Si l’injecteur est détruit pendant le chargement, les appels en attente échouent avec `AbortError` et le constructeur ne s’exécute pas.

Pour un export nommé, utilisez `inject.lazy(() => import('./product-form').then(m => m.ProductForm))`.

::: details Code de `ProductForm` et `showDialog`

<<< ../../../examples/models/product-form.ts

<<< ../../../examples/models/dialog.ts

:::

## Enregistrer un service local {#model}

Un modèle est une classe ordinaire. Utilisez `inject.scoped` pour enregistrer et résoudre un service dans l’injecteur courant.

```ts
import { inject } from '@xmob/core';

class Cart {}

class Page {
  cart = inject.scoped(Cart);
}
```

Chaque instance de `Page` reçoit son propre `Cart` lors de l’initialisation du champ. Les composants enfants retrouvent la même instance avec `inject.get(Cart)`. Un fournisseur déjà enregistré dans l’injecteur courant reste prioritaire.

Si seuls les descendants ont besoin du service, appelez `inject.provide(Class, ...args)` dans le constructeur du parent au lieu de conserver une instance inutilisée.

```ts
import { inject } from '@xmob/core';

class TodoStore {
  constructor(readonly listId: number) {}
}

class TodoAppVM {
  constructor(props: { listId: number }) {
    inject.provide(TodoStore, props.listId);
  }
}

class TodoListVM {
  store = inject.get(TodoStore);
}
```

Au premier appel à `inject.get(TodoStore)`, l’injecteur passe au constructeur du store la valeur de `props.listId` fournie lors de l’enregistrement. La méthode `inject.provide` renvoie `void`. Si un fournisseur local existe déjà, par exemple pour un test, il reste prioritaire. L’injecteur libère le service à sa fermeture.

Pour configurer explicitement la portée du modèle, passez [`injector` et `providers`](/fr/models.md#component-options) dans les options de `component` ou `createModel`. Les fournisseurs locaux sont enregistrés avant l’initialisation des champs et l’appel du constructeur.

Les modèles créés avec `inject`, `inject.factory` ou `inject.lazy` conservent comme parent l’injecteur courant ou celui capturé par la fabrique. Leur propre injecteur peut enregistrer des services avec `inject.scoped`, ou d’autres jetons avec `inject.get(Injector).provide([...])` avant la première résolution.

## Rechercher un fournisseur {#lookup}

Un fournisseur local est prioritaire sur celui du parent. Avec `skipSelf`, la recherche commence dans l’injecteur parent.

```ts
import { createInjector, inject } from '@xmob/core';

const Locale = inject.token<string>('locale');
const root = createInjector([{ provide: Locale, useValue: 'en' }]);
const page = root.createChild([{ provide: Locale, useValue: 'fr' }]);

page.run(() => {
  console.log(inject.get(Locale)); // fr
  console.log(inject.get(Locale, { skipSelf: true })); // en
});
root.destroy();
```

Comme `page` redéfinit `Locale`, `inject.get(Locale)` renvoie `'fr'`. Avec `skipSelf: true`, la recherche commence chez le parent et renvoie `'en'`.

## Où commence et où s’arrête la recherche ? {#parameters-and-return-value}

Un `Token<T>` peut être une classe, un jeton typé ou un symbole partagé. Par défaut, `inject.get` renvoie une valeur de type `T` et les trois indicateurs de `InjectOptions` valent `false`.

| Option     | Effet                                                                                   |
| ---------- | --------------------------------------------------------------------------------------- |
| `optional` | Renvoie `null` si aucun fournisseur ne correspond. Le type devient `T \| null`.         |
| `self`     | Limite la recherche à l’injecteur de départ.                                            |
| `skipSelf` | Commence par le parent. Si `self` est aussi activé, la recherche se limite à ce parent. |

`inject.optional` accepte aussi `self` et `skipSelf`. En l’absence de fournisseur, vous obtenez `null` au lieu de l’[erreur xmob 11](/fr/errors/11.md). Une valeur `undefined` enregistrée reste inchangée. Les erreurs du fournisseur, l’absence de contexte ([xmob 8](/fr/errors/8.md)) et les dépendances circulaires ([xmob 10](/fr/errors/10.md)) lèvent toujours une exception.

## inject.token et Injectable {#injectiontoken-and-injectable}

Déclarez la clé une seule fois au niveau du module. `inject.token` ne nécessite aucun injecteur actif. Deux appels avec le même nom créent des clés distinctes.

```ts
import { component, inject } from '@xmob/core';

export const API_URL = inject.token<string>('API_URL');

class Client {
  url = inject.get(API_URL);
}

class Page {
  client = inject(Client);
}

export const View = component(Page, (page) => page.client.url, {
  providers: [{ provide: API_URL, useValue: '/api' }],
});
```

En l’absence de fournisseur, `inject.token('API_URL', { factory: () => '/api' })` fournit une valeur par défaut. TypeScript déduit le type `string`. Chaque injecteur racine appelle la fabrique à la première utilisation et conserve le résultat.

- À identifiant égal, `inject.token.shared<T>(id)` fournit un [symbole commun à des bundles indépendants](/fr/modules.md#independent-bundles).
- `@Injectable({ providedIn: 'root' })` crée une instance par racine à la première utilisation. Un fournisseur plus proche peut la remplacer.

## Quand appeler inject ? {#injection-context}

Importez `inject` depuis `@xmob/core` ou `@xmob/core/di`.

L’[injecteur courant](create-injector.md) est accessible le temps de l’appel synchrone. Pour créer des modèles au clic ou après `await`, conservez la fabrique obtenue avec `inject.factory` ou `inject.lazy` dans un champ ou dans le constructeur. TypeScript déduit les types des arguments et du résultat à partir de la classe. Pour une recherche ultérieure, conservez l’injecteur et appelez `injector.get(token)` tant qu’il est actif.

Dans une [vue JSX imbriquée](/fr/models.md#inject-a-parent-model), récupérez les dépendances pendant le rendu. En TypeScript, `injector.run(fn)` et `runInInjectionContext(injector, fn)` rétablissent le contexte précédent au retour de `fn`. Hors contexte, `getCurrentInjector()` renvoie `undefined`.

## Contraintes sur les classes {#class-requirements}

- Une classe ordinaire suffit pour `inject(Class, ...args)`. L’instance doit être extensible pour que xmob puisse ajouter une propriété non énumérable `Symbol.dispose`. Chaque instance dispose de son propre [injecteur enfant et de ses abonnements](/fr/di.md#owned-models).
- `inject.scoped(Class, ...args)` déduit les types des arguments à partir du constructeur. Par exemple, `inject.scoped(Product, { id })` enregistre une instance de `Product` dans l’injecteur courant. Les arguments ne servent qu’à enregistrer un nouveau fournisseur local ; les appels suivants renvoient la même instance et un fournisseur déjà enregistré a priorité. Les modèles descendants peuvent obtenir cette instance avec `inject.get(Product)`.
- `inject.singleton(Class)` exige toujours une classe sans argument obligatoire. Pour le [SSR](/fr/ssr.md#per-request-state), créez une racine par requête.
