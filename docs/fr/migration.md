# Migrer depuis MobX {#migrating-from-mobx}

Vous pouvez essayer xmob dans une application Vite en gardant les imports de MobX. Commencez par les rediriger avec `compat`. Une fois les vérifications terminées, [passez aux imports de xmob dans le code source](#finish-the-migration).

[Copier le prompt de migration pour un agent de programmation](#migrate-with-an-ai-agent)

## Installer l’adaptateur de votre framework {#install-xmob}

Choisissez l’onglet de votre framework. Gardez les paquets MobX et le plugin React ou Solid en place. Ils serviront au premier test.

::: code-group

```sh [Solid]
npm install @xmob/core @xmob/solid
npm install -D @xmob/vite-plugin
```

```sh [React]
npm install @xmob/core @xmob/react
npm install -D @xmob/vite-plugin
```

:::

## Rediriger les imports dans Vite {#mobx-imports}

Ouvrez `vite.config.ts` et ajoutez `xmob(...)` à la liste des plugins. Sélectionnez les paquets que votre application importe réellement.

::: code-group

```ts [Solid]
import { defineConfig } from 'vite';
import solid from 'vite-plugin-solid';
import xmob from '@xmob/vite-plugin';

export default defineConfig({
  plugins: [xmob({ compat: ['mobx', 'mobx-solid'] }), solid()],
});
```

```ts [React]
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import xmob from '@xmob/vite-plugin';

export default defineConfig({
  plugins: [xmob({ compat: ['mobx', 'mobx-react-lite'] }), react()],
});
```

:::

Conservez les imports de vos composants et stores. Vite redirige uniquement les noms qui correspondent exactement à une entrée de `compat`. Sans options, `xmob()` laisse les imports de MobX intacts.

| Import actuel     | Module chargé par Vite |
| ----------------- | ---------------------- |
| `mobx`            | `@xmob/core/mobx`      |
| `mobx-solid`      | `@xmob/solid`          |
| `mobx-react-lite` | `@xmob/react`          |

Vous pouvez garder `tsconfig.json` tel quel. TypeScript utilise encore les déclarations des paquets MobX installés. Il vérifiera les types de xmob quand vous remplacerez les imports.

## Tester l’application avant de modifier les sources {#run-your-existing-application}

1. Redémarrez le serveur de développement. Ouvrez une page qui lit un store, modifiez une valeur et vérifiez que la page reflète la modification.
2. Lancez vos tests habituels et la compilation de production.
3. Si l’application utilise le rendu serveur, ouvrez directement une page et vérifiez que le navigateur l’hydrate et réagit à un clic.

Le [plugin Vite](vite.md#mobx-compatibility) redirige aussi les imports des workers et des dépendances imbriquées. Si un test ou le serveur se comporte différemment du navigateur, vérifiez si Vitest ou le SSR utilise une configuration distincte. Réutilisez les mêmes réglages Vite partout.

## Points à vérifier lors de la migration {#compatibility-boundary}

xmob implémente [une partie de l’API MobX](api.md). Commencez par les paquets qui appellent des fonctions privées de MobX ou vérifient une classe particulière avec `instanceof`.

- **Diagnostic.** En développement, `configure` peut signaler les écritures hors action. `enforceActions` accepte `never` par défaut, `observed` et `always`. Examinez l’application avec [xmob DevTools pour Chrome](devtools.md). En production, consultez le [code d’erreur](errors/index.md). xmob ne prend en charge ni le protocole MobX DevTools, ni `spy`, `intercept`, `observe` ou un planificateur global de réactions.
- **Stores.** Remplacez les anciens décorateurs TypeScript par des décorateurs standard comme `@observable accessor` ou des annotations explicites. La conversion en profondeur des objets et collections suppose des données sans cycle. Gardez les objets externes ayant des cycles ou un état privé dans `observable.ref`. `toJS` préserve les références en retour ajoutées après conversion.
- **Réactions.** Elles s’exécutent de façon synchrone et suivent les lectures jusqu’au premier `await`. Regroupez les écritures suivantes dans une action. L’ordre des réactions indépendantes peut changer. Si le résultat dépend de cet ordre, essayez un [getter calculé](computed.md). Parcourir une collection peut vous abonner à toute la collection.
- **Composants.** Le plugin React reconnaît les composants fonctionnels synchrones dans les fichiers JSX. Vérifiez séparément les composants de classe et les fabriques personnalisées. Solid conserve ses règles habituelles de propriété et de mise à jour par expression.
- **Dépendances.** Cherchez un second moteur d’exécution dans le bundle de production. MobX et xmob suivent les changements indépendamment. Une bibliothèque peut embarquer MobX ou contourner un alias en important un sous-chemin. Des paquets comme `mobx-view-model` gardent leurs propres points d’entrée.

### Déploiements séparés de l’application et de ses modules {#upgrading-independent-bundles}

La version actuelle de `@xmob/core` utilise la version 4 du protocole du graphe de dépendances. Si l’application et les [modules compilés séparément](modules.md#independent-bundles) partagent un état ou des services, mettez le cœur à jour dans chaque compilation et déployez le tout ensemble. Les versions 3 et 4 ont des files de réactions et des contextes d’injection distincts. Avec une seule copie du cœur, vous pouvez garder votre configuration.

Appelez `makeObservable` ou `makeAutoObservable` avant de sceller ou de geler l’instance. xmob ajoute pour ses métadonnées une propriété non énumérable dont la clé est un symbole. `Reflect.ownKeys` et `Object.getOwnPropertySymbols` la voient. Utilisez `Object.keys` pour les clés textuelles énumérables et les [fonctions d’inspection](api/is-observable.md) pour identifier les champs observables.

### Remplacer refBox et l’ancienne API Signals {#migrating-from-signals}

Remplacez `refBox(value)` par `observable.box(value, { deep: false })` et importez `observable` depuis `@xmob/core`. Les appels à `.get()` et `.set(next)` restent identiques. Si votre projet utilise `@xmob/queries`, `@xmob/queries-api` ou `@xmob/routing`, mettez ces paquets à jour avec le cœur.

::: details Si votre code importe @xmob/core/signals

Le point d’entrée `@xmob/core/signals` a été supprimé avant la version 1.0. Utilisez le tableau ci-dessous pour remplacer les appels comme `count()`. Le graphe partagé et le contexte d’injection ont aussi changé. Recompilez ensemble l’application hôte et ses micro-frontends.

Les fonctions internes `$mobx`, `_getGlobalState` et `_isComputingDerivation` sont accessibles uniquement via l’alias `mobx`. Dans votre code, utilisez les [fonctions publiques d’inspection](api/is-observable.md).

| Ancien code                               | Équivalent dans le cœur                                                      |
| ----------------------------------------- | ---------------------------------------------------------------------------- |
| `signal(value)` de `@xmob/core/signals`   | `observable.box(value, { deep: false })`                                     |
| `count()`, `count.set(n)`                 | `count.get()`, `count.set(n)`                                                |
| `count.update(n => n + 1)`                | `runInAction(() => count.set(count.get() + 1))`                              |
| `count.asReadonly()`                      | Passez `count.get` comme rappel en lecture seule                             |
| `computed(read, { equal })`               | `computed(read, { equals: equal })` puis lecture avec `.get()`               |
| `effect(cleanup => ...)`, `ref.destroy()` | `autorun(({ onCleanup }) => ...)` puis appel de la fonction d’arrêt renvoyée |
| `batch(fn)`                               | `transaction(fn)`                                                            |

Une [valeur calculée](computed.md) garde son résultat en cache tant qu’elle a des abonnés et pendant une action ou une transaction. Pour comparer vous-même les valeurs d’une boîte, utilisez `observable.box(value, { deep: false, equals })`. Les options acceptant un `AbortSignal` natif et les primitives propres à Solid fonctionnent comme avant.

:::

## Migrer un composant depuis mobx-view-model {#replacing-a-view-model}

Si vous remplacez `mobx-view-model` par les modèles de composants de xmob, commencez par un seul composant. Sinon, [passez aux changements d’imports](#finish-the-migration).

React et Solid utilisent tous deux `component(Model, view, options?)` depuis `@xmob/core`. Définissez le composant en dehors de la fonction de rendu. Le constructeur du modèle reçoit les props. Le modèle peut appeler `inject` dans un initialiseur de champ ou dans le constructeur. Ici, `Avatar` construit l’URL de l’image. Le JSX a seulement besoin de lire `avatar.url`.

Lors de la mise à jour de xmob, remplacez les recherches `inject(Token)` par `inject.get(Token)` ou `inject.optional(Token)`. Remplacez `inject(DestroyRef)` par `inject.get(Injector)`. Mettez à jour le cœur, l’adaptateur et le plugin Vite ensemble.

```tsx
import { component, inject } from '@xmob/core';

class Images {
  avatar(id: string) {
    return '/api/avatar/' + encodeURIComponent(id);
  }
}

class Avatar {
  static providers = [Images];

  private images = inject.get(Images);

  constructor(readonly props: { id: string }) {}

  get url() {
    return this.images.avatar(this.props.id);
  }
}

export const Photo = component(Avatar, (avatar) => <img alt="Account" src={avatar.url} />);
```

Affichez `<Photo id={account.id} />` et changez de compte. L’URL change et le modèle reste en place. Si la création d’un service dépend d’une prop, [injectez une fabrique](models.md#choose-a-factory-lifetime) et appelez-la depuis un getter calculé. Le [test de changement de compte](../tests/solid-di.test.ts) montre comment `autorun` annule la requête précédente et ignore une réponse tardive.

| Code actuel                                                     | Équivalent dans xmob                                                                     |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `withPropsViewModel` et données transmises                      | `component(Model, view)` et `constructor(readonly props: Props)`                         |
| Donner à chaque composant un modèle accessible à ses enfants    | Chaque montage crée un modèle. Les enfants le récupèrent avec `inject.get(ParentModel)`. |
| Partager un service dans une branche                            | Déclarez `static providers = [Images]` sur le modèle du parent commun le plus proche.    |
| Utiliser l’injecteur d’un module                                | Passez `{ injector: connection.injector }` au composant racine du module.                |
| Exécuter du code une fois dans le navigateur                    | Définissez `onMount(signal: AbortSignal)` sur le modèle.                                 |
| `unmountSignal`                                                 | `inject.get(Injector).signal`                                                            |
| Annuler une opération ou arrêter un abonnement                  | Utilisez `autorun(({ onCleanup }) => ...)`, `Injector.onDestroy` ou `ngOnDestroy`.       |
| Chercher un enfant par son identifiant pour appeler une méthode | Placez l’action commune dans un service du parent commun le plus proche.                 |

xmob modifie l’objet de props sur place. Pour obtenir l’identifiant actuel, lisez `this.props.id` dans un getter, un rappel de `autorun` ou le JSX. Une copie dans un champ du constructeur garde la valeur initiale. Le suivi des props s’arrête au premier niveau. Les objets et les fonctions conservent leur identité. Gardez les modifications locales dans des champs observables distincts.

- **React.** Omettez `fallback` pour rendre tout le HTML sur le serveur. Toute valeur explicite, y compris `null`, reporte la création du modèle au montage dans le navigateur. React applique les changements de props avant l’affichage.
- **API du navigateur.** Avec `xmob()`, les appels autonomes à `fetch`, `setTimeout` et `setInterval` dans les constructeurs des modèles attendent le montage dans les deux frameworks. Utilisez [`onMount(signal)`](ssr.md#custom-startup-with-onmount) pour les clients personnalisés, les appels dont vous gardez le résultat et les opérations lancées auparavant dans les initialiseurs de champs. Pour relancer un traitement au changement d’une prop, utilisez [`autorun` avec `onCleanup`](reactions.md#restart-work-when-inputs-change).
- **Solid.** Le propriétaire courant dans Solid possède aussi l’injecteur du modèle. Les enfants JSX sont évalués à la demande et peuvent donc retrouver le modèle parent. Pour recréer le modèle quand l’identifiant change, utilisez un bloc à clé dans Solid ou `key` dans React.
- **Services partagés.** Les deux adaptateurs libèrent les modèles au démontage. Le rechargement à chaud peut en créer d’autres. Pour un service lié à l’application ou à une requête serveur, créez l’injecteur hors du composant. Passez-le via `injector` et détruisez-le quand l’application ou la requête se termine.

Pour un exemple complet, comparez le [JSX de la liste de fichiers](../examples/file-list.tsx) et [ses modèles](../examples/review.ts). La section [Où conserver l’état ?](scopes.md) explique pourquoi chaque liste a son propre service.

## Importer directement depuis xmob {#finish-the-migration}

Dans Solid, `obs` est obsolète. Si vous avez activé `xmob()`, supprimez l’appel à `obs` et [lisez les champs observables directement dans le JSX](solid.md#keep-reads-inside-reactive-expressions).

```diff
- import { obs } from 'mobx-solid';

  function Counter() {
-   const count = obs(() => store.count);
-   return <span>{count()}</span>;
+   return <span>{store.count}</span>;
  }
```

Remplacez les imports MobX restants par des imports directs depuis xmob, y compris les imports de types et les réexports. Importez les stores depuis le point d’entrée public `@xmob/core`.

```diff
- import { makeAutoObservable, reaction } from 'mobx';
+ import { makeAutoObservable, reaction } from '@xmob/core';

- import { observer } from 'mobx-react-lite';
+ import { observer } from '@xmob/react';
```

Relancez la vérification des types, les tests et la compilation de production. Avant de désinstaller les anciens paquets, vérifiez si une dépendance les importe encore ou les déclare dans `peerDependencies`.

Gardez `xmob({ compat: ['mobx'] })` si une bibliothèque importe encore `mobx`. Quand la dernière a migré, retirez `compat` et laissez [`xmob()` à côté du plugin du framework](getting-started.md#add-xmob-to-an-existing-app).

## Migrer avec un agent IA {#migrate-with-an-ai-agent}

Si vous utilisez un agent de programmation, donnez-lui accès au projet et collez le prompt suivant.

::: code-group

```text [Migrate]
Migrate this project from MobX to xmob.

Read the official documentation first.

https://js2me.github.io/xmob/migration.html
https://js2me.github.io/xmob/api.html
https://js2me.github.io/xmob/vite.html

Analyze the project's dependencies, source code, framework,
Vite configuration and test setup before making changes.

1. Identify every MobX dependency, import, re-export,
   decorator and third-party integration.

2. Install @xmob/core, @xmob/vite-plugin and the appropriate
   framework adapter using the existing package manager.

3. Enable compatibility in the existing Vite configuration.
   For Solid use xmob({ compat: ['mobx', 'mobx-solid'] }).
   For React use xmob({ compat: ['mobx', 'mobx-react-lite'] }).

4. Replace MobX observe calls with reaction before testing compat.
   For example, change
   observe(store, 'id', change => load(change.newValue))
   to reaction(() => store.id, id => load(id)).
   Dispose of the reaction at the same point. Use
   { fireImmediately: true } only if the original listener ran
   on subscription. Adapt and test handlers that rely on every
   mutation, since reaction sees only the final value after an action.
   Keep the other imports and MobX packages in place for now.
   Run the existing tests and verify application behavior.

5. In Solid with xmob() tracking enabled, replace deprecated
   obs wrappers with direct JSX reads or Solid's createMemo.
   Replace remaining application imports from mobx with @xmob/core,
   mobx-solid with @xmob/solid and mobx-react-lite with
   @xmob/react. Include type imports and re-exports.

6. Identify unsupported APIs and migrate them using documented
   xmob equivalents. Preserve application behavior, reactivity,
   component lifecycles and cleanup semantics.

7. Remove unnecessary MobX dependencies. Keep compat enabled
   only for third-party dependencies that still require it.

8. Run type checking, tests and production builds. Verify SSR,
   hydration and workers where applicable. Check that the
   application does not bundle multiple reactive runtimes.

Preserve existing business logic, architecture and unrelated
user changes. Do not introduce unnecessary abstractions,
TypeScript path aliases, mocks or weakened tests.

Complete the migration and fix any regressions you introduce.

Report the changes, verification results, remaining MobX
dependencies and any unresolved compatibility issues.
```

:::
