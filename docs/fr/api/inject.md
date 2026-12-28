# inject

`inject(token, options?)` cherche le fournisseur le plus proche à partir de l’[injecteur courant](create-injector.md). Importez cette fonction depuis `@xmob/core` ou `@xmob/core/di`.

Dans cet exemple, la page redéfinit la langue de l’application. `inject(Locale)` renvoie `fr`, la langue de la page. Avec `skipSelf: true`, la recherche ignore la page et trouve `en` à la racine.

```ts
import { createInjector, inject, InjectionToken } from '@xmob/core';

const Locale = new InjectionToken<string>('locale');
const root = createInjector([{ provide: Locale, useValue: 'en' }]);
const page = root.createChild([{ provide: Locale, useValue: 'fr' }]);

page.run(() => {
  console.log(inject(Locale)); // fr
  console.log(inject(Locale, { skipSelf: true })); // en
});
root.destroy();
```

## Où commence et où s’arrête la recherche ? {#parameters-and-return-value}

Un `Token<T>` peut être une classe, un jeton typé ou un symbole partagé. Par défaut, `inject` renvoie une valeur de type `T` et les trois indicateurs de `InjectOptions` valent `false`.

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

Appelez `inject` dans l’initialiseur d’un champ de modèle ou de service, dans son constructeur ou dans un [composant JSX imbriqué](/fr/models.md#inject-a-parent-model). Récupérez le service avant `await`. Pour une recherche ultérieure, appelez `injector.get(token)` tant que l’injecteur est actif.
