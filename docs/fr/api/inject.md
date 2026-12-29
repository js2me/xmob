# inject

L’injecteur courant gère les [modèles créés avec `inject`](/fr/di.md#owned-models). Sa destruction libère ces instances, leurs abonnements et leurs requêtes.

## Comment appeler inject {#models}

| Appel                                         | Résultat                                                        |
| --------------------------------------------- | --------------------------------------------------------------- |
| `inject(Cart)`                                | Une nouvelle instance du modèle `Cart` à chaque appel           |
| `inject(Product, { id })`                     | Une nouvelle instance de `Product` même à `id` identique        |
| `inject.singleton(Session)`                   | Une instance de `Session` par injecteur racine                  |
| `inject.scoped(Cart)`                         | Une instance de `Cart` propre à l’injecteur courant             |
| `inject.factory(Product)`                     | Une fabrique synchrone d’instances de `Product`                 |
| `inject.lazy(() => import('./product-form'))` | Une fabrique asynchrone d’instances de `ProductForm`            |
| `inject.get(token, options?)`                 | La valeur du fournisseur le plus proche pour `token`            |
| `inject.optional(token, options?)`            | La valeur de `get` ou `null` si aucun fournisseur ne correspond |

## Chargement différé d’un modèle {#lazy}

Le premier appel de la fabrique charge le module. Les appels simultanés partagent le chargement et chacun reçoit sa propre instance de `ProductForm`.

<<< ../../../examples/models/product-page.ts

Avec `return await`, `using` libère l’instance à la fin de `form.open()`. Sans `await`, le nettoyage aurait lieu dès le retour de la promesse.

Après un échec de l’import, l’appel suivant réessaie. Si l’injecteur est détruit pendant le chargement, les appels en attente échouent avec `AbortError` et le constructeur ne s’exécute pas.

Pour un export nommé, utilisez `inject.lazy(() => import('./product-form').then(m => m.ProductForm))`.

::: details Code de `ProductForm` et `showDialog`

<<< ../../../examples/models/product-form.ts

<<< ../../../examples/models/dialog.ts

:::

## Rechercher un fournisseur {#lookup}

Un fournisseur local est prioritaire sur celui du parent. Avec `skipSelf`, la recherche commence dans l’injecteur parent.

```ts
import { createInjector, inject, InjectionToken } from '@xmob/core';

const Locale = new InjectionToken<string>('locale');
const root = createInjector([{ provide: Locale, useValue: 'en' }]);
const page = root.createChild([{ provide: Locale, useValue: 'fr' }]);

page.run(() => {
  console.log(inject.get(Locale)); // fr
  console.log(inject.get(Locale, { skipSelf: true })); // en
});
root.destroy();
```

## Où commence et où s’arrête la recherche ? {#parameters-and-return-value}

Un `Token<T>` peut être une classe, un jeton typé ou un symbole partagé. Par défaut, `inject.get` renvoie une valeur de type `T` et les trois indicateurs de `InjectOptions` valent `false`.

| Option     | Effet                                                                                   |
| ---------- | --------------------------------------------------------------------------------------- |
| `optional` | Renvoie `null` si aucun fournisseur ne correspond. Le type devient `T \| null`.         |
| `self`     | Limite la recherche à l’injecteur de départ.                                            |
| `skipSelf` | Commence par le parent. Si `self` est aussi activé, la recherche se limite à ce parent. |

`inject.optional` accepte aussi `self` et `skipSelf`. En l’absence de fournisseur, vous obtenez `null` au lieu de l’[erreur xmob 11](/fr/errors/11.md). Une valeur `undefined` enregistrée reste inchangée. Les erreurs du fournisseur, l’absence de contexte ([xmob 8](/fr/errors/8.md)) et les dépendances circulaires ([xmob 10](/fr/errors/10.md)) lèvent toujours une exception.

## InjectionToken et Injectable {#injectiontoken-and-injectable}

- `new InjectionToken<T>(description, { factory })` définit pour le jeton typé une valeur par défaut que la racine crée à la première utilisation. Pour exiger un fournisseur, omettez l’objet d’options contenant `factory`. La description sert de libellé. Deux jetons distincts peuvent avoir la même description.
- À identifiant égal, `InjectionToken.shared<T>(id)` fournit un [symbole commun à des bundles indépendants](/fr/modules.md#independent-bundles).
- `@Injectable({ providedIn: 'root' })` crée une instance par racine à la première utilisation. Un fournisseur plus proche peut la remplacer.

## Quand appeler inject ? {#injection-context}

Importez `inject` depuis `@xmob/core` ou `@xmob/core/di`.

L’[injecteur courant](create-injector.md) est accessible le temps de l’appel synchrone. Pour créer des modèles au clic ou après `await`, conservez la fabrique obtenue avec `inject.factory` ou `inject.lazy` dans un champ ou dans le constructeur. TypeScript déduit les types des arguments et du résultat à partir de la classe. Pour une recherche ultérieure, conservez l’injecteur et appelez `injector.get(token)` tant qu’il est actif.

Dans une [vue JSX imbriquée](/fr/models.md#inject-a-parent-model), récupérez les dépendances pendant le rendu. En TypeScript, `injector.run(fn)` et `runInInjectionContext(injector, fn)` rétablissent le contexte précédent au retour de `fn`. Hors contexte, `getCurrentInjector()` renvoie `undefined`.

## Contraintes sur les classes {#class-requirements}

- Une classe ordinaire suffit pour `inject(Class, ...args)`. L’instance doit être extensible pour que xmob puisse ajouter une propriété non énumérable `Symbol.dispose`. Chaque instance a ses propres [fournisseurs et abonnements](/fr/di.md#owned-models).
- `scoped` et `singleton` exigent une classe sans argument obligatoire. Un fournisseur enregistré dans l’injecteur choisi a priorité. Pour le [SSR](/fr/ssr.md#per-request-state), créez une racine par requête.
