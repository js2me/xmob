---
title: API
description: Retrouvez une fonction xmob par paquet, consultez ses arguments et son type de retour et essayez un exemple TypeScript.
---

# API {#api-by-package}

## @xmob/core

| Fonction                              | Quand l’utiliser                                                                               |
| ------------------------------------- | ---------------------------------------------------------------------------------------------- |
| [`observable`](api/observable.md)     | Suivre les changements d’un objet, d’une collection ou d’une valeur isolée.                    |
| [`computed`](api/computed.md)         | Calculer à la demande et avertir les abonnés seulement si le résultat change.                  |
| [`action`](api/action.md)             | Envelopper une fonction pour que les réactions voient toutes ses modifications ensemble.       |
| [`runInAction`](api/run-in-action.md) | Appliquer immédiatement plusieurs modifications ensemble, par exemple après `await`.           |
| [`autorun`](api/autorun.md)           | Exécuter une fonction maintenant puis à chaque changement d’une valeur observable qu’elle lit. |
| [`reaction`](api/reaction.md)         | Suivre une expression et lancer un effet quand son résultat change.                            |
| [`when`](api/when.md)                 | Attendre une seule fois qu’une condition soit remplie, avec un rappel ou une promesse.         |

### Configurer un store {#stores-and-annotations}

- Appelez [`makeAutoObservable`](api/make-auto-observable.md) dans le constructeur pour déduire les champs observables, les getters calculés, les actions et les flows.
- Précisez chaque membre dans [`makeObservable`](api/make-observable.md) pour un contrôle explicite. Ajoutez ensuite des champs avec [`extendObservable`](api/extend-observable.md).
- Utilisez [`observable.object`](api/observable.md#observable-object) pour un objet dont les clés peuvent changer. Avec [`observable.box`](api/observable-box.md), lisez et modifiez une valeur avec `get()` et `set(value)`.
- Choisissez le suivi de chaque champ avec [`observable.deep`](api/observable.md#observable-deep), [`observable.ref`](api/observable.md#observable-ref), [`observable.shallow`](api/observable.md#observable-shallow) ou [`observable.struct`](api/observable.md#observable-struct). Les [décorateurs correspondants](api/observable.md#excluded-fields-and-decorators) s’appellent `observableDeep`, `observableRef`, `observableShallow` et `observableStruct`.
- Choisissez un test d’égalité dans [`comparer`](api/comparer.md) ou importez directement [`compareDefault`, `compareIdentity`, `compareShallow` ou `compareStructural`](api/comparer.md#functions). Pour comparer la structure des résultats d’un getter, utilisez [`computed.struct` ou `computedStruct`](api/computed.md#computed-struct).

### Collections et instantanés {#collections-and-snapshots}

- Conservez l’ordre des éléments avec [`observable.array`](api/observable-array.md). Cette fonction ajoute `remove`, `replace` et `clear` aux méthodes standard des tableaux.
- Suivez les clés d’une `ObservableMap` une à une avec [`observable.map`](api/observable-map.md). Pour suivre la présence d’une valeur dans un `ObservableSet`, utilisez [`observable.set`](api/observable-set.md).
- [`keys`, `values` et `entries`](api/collection-helpers.md#keys-values-and-entries) renvoient des tableaux. Cherchez les éléments avec [`get` et `has`](api/collection-helpers.md#get-and-has), modifiez-les avec [`set`](api/collection-helpers.md#set) et supprimez-les avec [`remove`](api/collection-helpers.md#remove).
- Prenez un instantané des données observables avec [`toJS`](api/to-js.md) pour obtenir des objets et des collections ordinaires.

### Actions asynchrones et mises à jour groupées {#async-work-and-batching}

- Avec [`flow`](api/flow.md), exécutez chaque étape d’un générateur dans une action et annulez l’opération au besoin. [`flowResult`](api/flow.md#flowresult) indique le type de la promesse à TypeScript. [`isFlowCancellationError`](api/flow.md#cancellation) reconnaît une `FlowCancellationError`.
- Pour conserver `this` quand vous passez une méthode en rappel, utilisez [`action.bound` ou `actionBound`](api/action.md#action-bound) et [`flow.bound` ou `flowBound`](api/flow.md#flow-bound).
- Regroupez les écritures avec [`transaction`](api/transaction.md) pour continuer de suivre les lectures. Placez les lectures à exclure de l’abonnement dans [`untracked`](api/untracked.md).
- En développement, utilisez [`configure`](api/configure.md) avec `enforceActions: 'observed'` pour signaler les modifications hors action des champs qui ont des abonnés. Choisissez `'always'` pour vérifier tous les champs observables.

### Vérifier ce que xmob suit {#inspect-a-value}

[`isObservable(value)`](api/is-observable.md) vérifie la valeur elle-même. Si `store.count` contient un nombre, `isObservable(store.count)` renvoie `false`. Pour vérifier si xmob suit le champ `count`, appelez [`isObservableProp(store, 'count')`](api/is-observable.md#properties).

| Élément à vérifier         | Fonctions                                                                                                          |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Objet, tableau, Map ou Set | [`isObservableObject`, `isObservableArray`, `isObservableMap`, `isObservableSet`](api/is-observable.md#containers) |
| Boîte ou valeur calculée   | [`isBoxedObservable`, `isComputed`](api/is-observable.md#containers)                                               |
| Getter calculé             | [`isComputedProp`](api/is-observable.md#properties)                                                                |
| Fonction enveloppée        | [`isAction`, `isFlow`](api/is-observable.md#functions)                                                             |

### Suivre une source externe {#custom-tracking}

- Avec [`createAtom` et `Atom`](api/create-atom.md), signalez à xmob les changements d’une source externe. Pour une valeur déjà suivie, utilisez [`getAtom`](api/create-atom.md#getatom).
- Utilisez [`onBecomeObserved` et `onBecomeUnobserved`](api/create-atom.md#onbecomeobserved-and-onbecomeunobserved) pour démarrer l’écoute à la première inscription et l’arrêter au départ du dernier abonné.
- Dans un moteur de rendu personnalisé, [`Reaction`](api/reaction-class.md) permet de choisir quand suivre les lectures et comment planifier le rendu suivant.

### Composants {#views}

[`component`](api/component.md) crée un modèle à chaque montage. [`observer`](api/observer.md) suit les lectures dans React et renvoie la fonction d’origine dans Solid. Si vous importez l’une de ces fonctions depuis `@xmob/core`, ajoutez [`xmob()` à Vite](vite.md).

xmob appelle la méthode [`onMount(signal)`](api/component.md#lifetime) du modèle au montage dans le navigateur. Renvoyez une fonction pour arrêter un minuteur ou fermer une connexion au démontage.

### Injection de dépendances {#dependency-injection}

- [`inject(Class, ...args)`](api/inject.md#models) crée une instance à chaque appel. Utilisez `inject.scoped(Class)` pour une instance par injecteur et `inject.singleton(Class)` pour une instance par injecteur racine.
- `inject.factory` conserve l’injecteur courant pour les appels ultérieurs. [`inject.lazy`](api/inject.md#lazy) reporte aussi le chargement de la classe au premier appel de la fabrique.
- Passez les fournisseurs à [`createInjector`](api/create-injector.md). Dans le service, utilisez [`inject.get(Injector)`](api/create-injector.md#lifetime) pour obtenir le signal d’annulation `signal` ou enregistrer une fonction de nettoyage avec `onDestroy`.
- [`inject.get`](api/inject.md) renvoie la valeur du fournisseur le plus proche. En l’absence de fournisseur, `inject.optional` renvoie `null`. Utilisez [`inject.token` et `Injectable`](api/inject.md#injectiontoken-and-injectable) pour définir un jeton ou enregistrer une classe.
- Consultez l’injecteur courant ou exécutez une fonction avec un autre injecteur grâce à [`getCurrentInjector` et `runInInjectionContext`](api/inject.md#injection-context). Les mêmes fonctions sont disponibles depuis `@xmob/core/di`.

### Types TypeScript {#typescript-types}

Importez ces types depuis `@xmob/core` avec `import type`. Chaque lien montre comment la fonction correspondante utilise le type.

- **Champs** · [`CreateObservableOptions`](api/observable.md#options) · [`AnnotationsMap`, `AnnotationMapEntry`](api/make-observable.md#annotations)
- **Conteneurs** · [`IObservableValue`](api/observable-box.md) · [`IObservableArray`](api/observable-array.md) · [`IObservableMapInitialValues`](api/observable-map.md) · [`IObservableSetInitialValues`](api/observable-set.md)
- **Valeurs calculées** · [`IComputedValue`, `IWritableComputedValue`](api/computed.md#signatures-and-return-values) · [`IComputedValueOptions`](api/computed.md#options) · [`IEqualsComparer`](api/comparer.md#functions)
- **Effets** · [`IAutorunOptions`](api/autorun.md#options) · [`IReactionOptions`](api/reaction.md#options) · [`IWhenOptions`](api/when.md#options-and-cancellation) · [`CancellablePromise`](api/flow.md)
- **Suivi** · [`IReactionDisposer`, `IReactionContext`](api/autorun.md#callback-and-return-value) · [`IReactionPublic`](api/reaction.md#parameters-and-return-value) · [`IAtom`, `Lambda`](api/create-atom.md#iatom)
- **Vues** · [`ComponentOptions`, `ModelType`](api/component.md#parameters-and-result) · [`OnMount`](api/component.md#lifetime)
- **Injection** · [`Type`, `Provider`](api/create-injector.md#providers) · [`Token`, `InjectOptions`](api/inject.md#parameters-and-return-value)

## @xmob/core/model

Avec [`createModel`](api/create-model.md), exécutez un modèle sans JSX dans un test ou un moteur de rendu personnalisé. Le `ModelScope` renvoyé expose `model` et `injector`. Appelez `update(props)` pour passer de nouvelles props et `destroy()` pour simuler le démontage dans un test.

## @xmob/core/modules

[`createModule`](api/create-module.md) charge un module à la demande. Un `ModuleLoader` fournit un `Module` dont la fonction `mount` reçoit un `ModuleContext`. Conservez la `ModuleConnection` renvoyée par `connect` pour appeler `disconnect()` à la fermeture du module.

## @xmob/queries

- Lisez les données du cache avec [`query`](api/query.md), chargez les pages une à une avec [`infiniteQuery`](api/infinite-query.md) et suivez l’avancement d’une écriture avec [`mutation`](api/mutation.md).
- Créez un cache partagé avec [`createQueryClient`](api/create-query-client.md) et enregistrez le client sous `QUERY_CLIENT`. Pour le personnaliser, étendez `BaseQueryClient`. [`hashQueryKey`](api/create-query-client.md#hashquerykey) convertit la clé de requête en identifiant de cache.

## @xmob/queries-api

- Envoyez des requêtes HTTP via [`Endpoint` et `HttpClient`](queries-api.md#use-the-generated-endpoints). Enregistrez votre transport sous `HTTP_CLIENT`.
- Appelez `request` directement sur un point d’accès généré ou convertissez-le avec [`toQuery`, `toMutation`](queries-api.md#reactive-reads-and-writes) ou [`toInfiniteQuery`](queries-api.md#load-more-pages). Actualisez les données associées avec `invalidateEndpoints`.
- Configurez et lancez le générateur avec [`defineConfig` et `generateApi`](queries-api.md#generator-options) depuis `@xmob/queries-api/cli`. Pour les tests, importez les [simulations Vitest, outils de capture des requêtes et gestionnaires MSW](queries-api.md#test-endpoints) depuis `@xmob/queries-api/testing`.

## @xmob/routing

- Créez un routeur avec des chemins typés, des routes virtuelles et des groupes via [`createRouter`](api/create-router.md). Récupérez-le avec `inject.get(ROUTER)`.
- Choisissez un historique ou bloquez la navigation avec [`createBrowserHistory`, `createHashHistory`, `createMemoryHistory` et `blockHistoryWhile`](routing.md#choose-and-block-a-history).
- Lisez les paramètres d’URL avec [`createQueryParams`](routing.md#work-with-query-parameters). Ajoutez des [schémas Zod](routing.md#validate-query-parameters-with-zod) pour les valider.

## @xmob/vite-plugin

Ajoutez [`xmob(options?)`](vite.md#options) aux plugins Vite. Le paquet l’exporte par son nom et par défaut. Avec `XmobOptions`, choisissez le framework ou configurez les alias de compatibilité.

## Adaptateurs React et Solid {#react-and-solid-adapters}

- [`@xmob/react`](react.md#explicit-tracking) exporte `observer`, `Observer`, `useObserver`, `useLocalObservable`, `enableStaticRendering` et `isUsingStaticRendering`.
- [`@xmob/solid`](solid.md#keep-reads-inside-reactive-expressions) exporte `enableObservableTracking` et `disableObservableTracking`. La fonction `obs` est obsolète.

## @xmob/core/mobx

L’[alias de compatibilité MobX](migration.md#mobx-imports) utilise cette entrée pour l’espace de noms des stores et les points d’intégration. Pour du nouveau code, importez depuis `@xmob/core`.

## @xmob/core/cli

La commande `xmob` est fournie avec `@xmob/core`. Lancez-la dans le répertoire où vous souhaitez créer les fichiers.

```sh
pnpm exec xmob generate component UserCard
pnpm exec xmob generate model Session
pnpm exec xmob generate --help
```

- `component UserCard` crée un [composant React ou Solid](models.md) dans `user-card/index.tsx` et la classe `UserCardVM` dans `user-card/model/vm.ts`. Ajoutez les props au type `UserCardProps` dans `vm.ts`.
- `model Session` crée une classe autonome `Session` dans `session/model.ts`. Ajoutez les dépendances avec [`inject.scoped` ou `inject.get`](api/inject.md#models) si nécessaire.

Les deux commandes acceptent les noms en PascalCase ou en kebab-case et préservent les fichiers existants. Pour générer un client à partir d’OpenAPI, utilisez [`xmob generate api`](queries-api.md#install-and-generate).

Pour ajouter un générateur, placez sa description et le chemin de son module dans `commands.generate`. Exportez depuis ce module une fonction asynchrone `run({ cwd, args })`.

Le point d’entrée Node exporte `runCli`, `commands`, `CommandRegistry`, `CommandHandler` et `CommandContext`.
