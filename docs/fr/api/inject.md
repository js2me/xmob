# inject

À la fermeture de la page, xmob libère les [modèles qu’elle a créés](/fr/di.md#owned-models), leurs abonnements et leurs requêtes.

## Comment appeler inject {#models}

| Appel                                         | Résultat                                                  |
| --------------------------------------------- | --------------------------------------------------------- |
| `inject(Cart)`                                | Un nouveau panier à chaque appel                          |
| `inject(Product, { id })`                     | Un modèle distinct même pour le même produit              |
| `inject.singleton(Session)`                   | Une session par injecteur racine de l’application         |
| `inject.scoped(Cart)`                         | Un panier par injecteur courant                           |
| `inject.factory(Product)`                     | Une fabrique synchrone de produits                        |
| `inject.lazy(() => import('./product-form'))` | Une fabrique asynchrone de formulaires                    |
| `inject.get(token, options?)`                 | La valeur enregistrée la plus proche                      |
| `inject.optional(token, options?)`            | La valeur la plus proche ou `null` si le jeton est absent |

## Charger un formulaire vierge à la demande {#lazy}

Le code du formulaire se charge à la première ouverture. Deux boîtes de dialogue ouvertes en même temps partagent ce chargement et chacune démarre avec un brouillon vide.

<<< ../../../examples/models/product-page.ts

Gardez `return await`. Avec `return form.open()`, la fonction quitterait le bloc `using` et libérerait le formulaire avant la fermeture de la boîte de dialogue.

En cas d’échec du chargement, l’appel suivant réessaie. Si la page se ferme pendant le chargement, les appels en attente échouent avec `AbortError` et le formulaire ne s’ouvre pas.

Pour un export nommé, utilisez `inject.lazy(() => import('./product-form').then(m => m.ProductForm))`.

::: details Code du formulaire et de la boîte de dialogue

<<< ../../../examples/models/product-form.ts

<<< ../../../examples/models/dialog.ts

:::

## Rechercher un fournisseur {#lookup}

Une page peut changer de langue pour un aperçu. Utilisez `skipSelf` pour retrouver la langue qui s’appliquerait sans ce réglage local.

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
