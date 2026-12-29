# inject

## Créer un modèle ou partager un service {#models}

| Appel                                         | Résultat                                                  |
| --------------------------------------------- | --------------------------------------------------------- |
| `inject(Cart)`                                | Un nouveau panier à chaque appel                          |
| `inject(Product, { id })`                     | Un nouveau produit avec les arguments du constructeur     |
| `inject.singleton(Session)`                   | Une session par injecteur racine de l’application         |
| `inject.scoped(Cart)`                         | Un panier par injecteur courant                           |
| `inject.factory(Product)`                     | Une fabrique synchrone de produits                        |
| `inject.lazy(() => import('./product-form'))` | Une fabrique asynchrone de formulaires                    |
| `inject.get(token, options?)`                 | La valeur enregistrée la plus proche                      |
| `inject.optional(token, options?)`            | La valeur la plus proche ou `null` si le jeton est absent |

`inject(Class, ...args)` renvoie directement l’instance. Chaque instance possède un injecteur enfant avec ses propres `static providers`, abonnements et requêtes. Fermer le parent libère tous les modèles encore actifs. Utilisez `using` pour en libérer un plus tôt. Aucune classe de base n’est nécessaire. xmob ajoute une propriété non énumérable `Symbol.dispose` à l’instance, qui doit donc être extensible.

`scoped` et `singleton` utilisent le fournisseur déjà enregistré dans l’injecteur choisi ou y enregistrent une classe sans argument obligatoire. Avec `inject.get(Cart)`, le modèle enfant partage le panier de la page. Avec `inject.scoped(Cart)`, il obtient son propre panier. En SSR, créez une racine par requête.

## Charger un formulaire vierge à la demande {#lazy}

Conservez la fabrique dans un champ ou dans le constructeur. `factory` et `lazy` mémorisent l’injecteur. Vous pouvez les appeler dans un gestionnaire d’événement ou après `await`. TypeScript déduit les arguments et le type de retour du constructeur.

<<< ../../../examples/models/product-page.ts

Le premier appel charge l’export par défaut. Pour un export nommé, utilisez `inject.lazy(() => import('./product-form').then(m => m.ProductForm))`. Les appels simultanés partagent le chargement. Chacun reçoit un formulaire vierge distinct. Vous pouvez réessayer après un échec. Si le propriétaire se ferme pendant l’import, les appels échouent avec `AbortError` et aucun modèle n’est créé.

Gardez `return await` dans le bloc contenant `using` pour conserver le formulaire jusqu’à la fermeture de la boîte de dialogue. Son fournisseur reçoit le modèle et son signal d’annulation.

<<< ../../../examples/models/product-form.ts

<<< ../../../examples/models/dialog.ts

## Rechercher un fournisseur {#lookup}

`inject.get(token, options?)` cherche le fournisseur le plus proche à partir de l’[injecteur courant](create-injector.md). Importez cette fonction depuis `@xmob/core` ou `@xmob/core/di`.

`inject.optional` accepte `self` et `skipSelf`. La méthode propage les erreurs du fournisseur et préserve une valeur `undefined` enregistrée.

Dans cet exemple, la page redéfinit la langue de l’application. `inject.get(Locale)` renvoie `fr`, la langue de la page. Avec `skipSelf: true`, la recherche ignore la page et trouve `en` à la racine.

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

Même avec `optional: true`, il faut un injecteur actif. Sans lui, vous obtenez [xmob 8](/fr/errors/8.md). Un fournisseur obligatoire manquant déclenche [xmob 11](/fr/errors/11.md) et un cycle entre fournisseurs déclenche [xmob 10](/fr/errors/10.md).

## InjectionToken et Injectable {#injectiontoken-and-injectable}

- `new InjectionToken<T>(description, { factory })` définit pour le jeton typé une valeur par défaut que la racine crée à la première utilisation. Pour exiger un fournisseur, omettez l’objet d’options contenant `factory`. La description sert de libellé. Deux jetons distincts peuvent avoir la même description.
- À identifiant égal, `InjectionToken.shared<T>(id)` fournit un [symbole commun à des bundles indépendants](/fr/modules.md#independent-bundles).
- `@Injectable({ providedIn: 'root' })` crée une instance par racine à la première utilisation. Un fournisseur plus proche peut la remplacer.

## Quand appeler inject ? {#injection-context}

`getCurrentInjector()` renvoie l’`Injector` actif ou `undefined`. Utilisez `runInInjectionContext(injector, fn)` ou `injector.run(fn)` pour exécuter `fn` avec cet injecteur. Les deux appels renvoient le résultat de `fn` et rétablissent l’injecteur précédent à la fin de l’appel synchrone.

Dans un [composant JSX imbriqué](/fr/models.md#inject-a-parent-model), utilisez `inject.get`. Créez les instances dans le modèle ou appelez la fabrique depuis un gestionnaire d’événement. Pour une recherche ultérieure, appelez `injector.get(token)` tant que l’injecteur est actif.
