# createRouter

`createRouter(options?)`, dans `@xmob/routing`, renvoie un `Router`. Enregistrez vos routes, puis attendez la fin de `start()` avant d’en ouvrir une. Avec l’[injection de dépendances](create-injector.md), `inject.get(ROUTER)` fournit un routeur par injecteur racine.

Cet exemple ouvre `/users/42` en mémoire. L’adresse affichée par le navigateur reste inchangée.

```ts
import { createMemoryHistory, createRouter } from '@xmob/routing';

const history = createMemoryHistory();
const router = createRouter({ history });
const user = router.route('/users/:id');

try {
  await router.start();
  await user.open({ params: { id: 42 } });
  console.log(user.isOpened, user.params?.id); // true 42
} finally {
  router.destroy();
  history.destroy();
}
```

## RouterOptions

| Option    | Comportement                                                                                                                                                                                                              |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `history` | Utilise l’historique du navigateur si `window` existe, sinon un historique en mémoire. Si vous fournissez votre propre [historique](/fr/routing.md#choose-and-block-a-history), appelez vous-même sa méthode `destroy()`. |
| `baseUrl` | Ajoute un préfixe aux chemins des routes. La valeur par défaut est une chaîne vide.                                                                                                                                       |
| `signal`  | L’annulation de ce signal détruit le routeur.                                                                                                                                                                             |
| `onError` | Traite les erreurs en arrière-plan. Par défaut, utilise `console.error`.                                                                                                                                                  |

## Définir des routes et des groupes {#routes}

- `route(path, options?)` renvoie une `Route`. `InputParams` décrit les paramètres acceptés par `open` et `createUrl`. `PathParams` décrit les chaînes extraites de l’URL. Utilisez [`extend` pour les chemins imbriqués](/fr/routing.md#matching-and-nested-paths).
- Utilisez `virtual(options?)` pour créer une [`VirtualRoute`](/fr/routing.md#virtual-routes) pour un panneau ou une boîte de dialogue.
- `group(routes, options?)` crée un `RouteGroup`. Pour choisir la route à ouvrir par défaut, passez `{ index: route }`.

## Naviguer et vérifier le résultat {#navigation}

Lisez `location`, `matches`, `isNotFound` et [`query`](/fr/routing.md#work-with-query-parameters) dans un composant ou une réaction. Passez un objet `Navigation` à `navigate({ url, ...options })`. Pour parcourir l’historique, appelez `back()`, `forward()` ou `go(delta)`.

Attendez le résultat de la promesse de navigation. Vous obtenez `true` si la route s’est ouverte, `false` si la navigation a été bloquée, annulée ou remplacée par une plus récente. Une erreur entraîne le rejet de la promesse. Les [gardes de navigation](/fr/routing.md#guard-a-transition) peuvent bloquer ou rediriger la transition.

Lorsque vous appelez `destroy()`, le routeur ferme aussi l’historique qu’il a lui-même créé.
