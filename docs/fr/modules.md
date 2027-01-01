# Chargement et déchargement des modules {#modular-architecture}

`createModule()` gère les connexions aux plugins, aux tâches de fond et aux [microfrontends](#microfrontends). Chaque connexion a son propre injecteur. La déconnexion libère ses services et ses abonnements.

## Connecter un plugin local {#connect-a-local-plugin}

Un plugin local peut fonctionner sans interface ni compilation séparée.

```ts
import { autorun, observable } from '@xmob/core';
import { createModule } from '@xmob/core/modules';

const reviewed = observable.box(0);
const modules = createModule();
const log = modules.connect('review-log', () => ({
  mount() {
    autorun(() => console.log(reviewed.get()));
  },
}));

await log.ready; // Prints 0.
reviewed.set(1); // Prints 1.
log.disconnect();
reviewed.set(2); // The count changes silently.
modules.destroy();
```

L’appel à `log.disconnect()` ferme l’[injecteur](di.md) du module `review-log` et arrête l’[abonnement](reactions.md) créé dans `mount`. Après `reviewed.set(2)`, le compteur vaut `2`, mais le plugin n’affiche plus sa valeur.

## Charger un module à la demande {#load-a-feature-on-demand}

Un `ModuleLoader` peut renvoyer un module ou une promesse. Avec `import()`, le chargement commence à l’appel de `connect`. Exportez `mount` et les éventuels `providers` locaux du module.

Essayez [les deux compteurs](examples.md#connect-a-module) pour voir ce qui change à la reconnexion du module. Pour lancer l’exemple en local, exécutez `pnpm dev:modules`.

### Connecter le module depuis l’application hôte {#connect-from-the-host}

Pour accéder à la même instance de `Workspace` dans l’injecteur racine, l’application et le module doivent utiliser le même constructeur comme jeton. Dans une même compilation, il suffit d’importer la classe depuis le même fichier.

```ts
// workspace.ts
export class Workspace {
  name = 'project-a';
}
```

```ts
// host.ts
import { createInjector } from '@xmob/core';
import { createModule } from '@xmob/core/modules';
import { Workspace } from './workspace.js';

const root = createInjector([Workspace]);
const modules = createModule(root);

export function openReview() {
  return modules.connect('review', () => import('./review.js')).ready;
}

export function closeReview() {
  modules.disconnect('review');
}

export function shutdown() {
  root.destroy();
}
```

<div id="mount-the-remote"></div>

### Fournisseurs locaux du module {#mount-the-module}

`openReview()` charge le module `review`, qui enregistre le service `Review` et affiche `project-a` sur la page. L’appel à `closeReview()` retire l’élément et libère `Review`. À la connexion suivante, le module reçoit une nouvelle instance de `Review` et réutilise la même instance de `Workspace`.

```ts
// review.ts
import { inject } from '@xmob/core';
import type { ModuleContext } from '@xmob/core/modules';
import { Workspace } from './workspace.js';

class Review {
  workspace = inject.get(Workspace);
}

export const providers = [Review];

export function mount({ onDestroy }: ModuleContext) {
  const view = document.createElement('section');
  view.textContent = inject.get(Review).workspace.name;
  document.body.append(view);
  onDestroy(() => view.remove());
}
```

Pour lier la connexion à une route, connectez le module dans [`afterOpen`](routing.md#load-data-or-connect-a-module) et renvoyez `connection.disconnect`. Le module peut [réutiliser le cache de requêtes de l’application](queries.md#choose-the-cache-lifetime) ou enregistrer son propre client.

## Disponibilité de la connexion et annulation {#readiness-and-cancellation}

`connect(id, load, providers?)` renvoie immédiatement une `ModuleConnection`. Vous pouvez la déconnecter avant la fin du chargement. Réutiliser le même identifiant renvoie la connexion en attente ou déjà active. Pour charger une nouvelle version, déconnectez d’abord l’ancienne.

Chaque connexion a un injecteur enfant. Il enregistre d’abord les fournisseurs passés en troisième argument à `connect`, puis les `providers` du module une fois le chargement terminé. Pour un même jeton, le module peut remplacer le fournisseur de l’application uniquement avant sa première utilisation.

Si `connection.injector.get(Token)` obtient la valeur du fournisseur de l’application pendant le chargement, son remplacement déclenche [l’erreur xmob 9](errors/9.md). Le module ne démarre pas et `await connection.ready` lève une exception.

Attendez que `await connection.ready` renvoie `true` avant de récupérer le service avec `connection.injector.get(Token)`.

Le chargeur reçoit un `AbortSignal`. Une déconnexion pendant `import()` déclenche ce signal, évite l’appel à `mount` et résout `ready` avec `false`. Le fichier peut quand même finir de se télécharger. Si le démarrage échoue, `ready` est rejetée, xmob libère les ressources enregistrées et l’identifiant redevient disponible.

Si `mount` est asynchrone, vérifiez `signal.aborted` après chaque `await` avant de toucher à l’interface. Enregistrez le nettoyage avec `onDestroy` dès l’acquisition de la ressource. Vous pouvez aussi renvoyer une fonction de nettoyage depuis `mount`, directement ou dans une promesse. Si elle arrive après la déconnexion, elle s’exécute aussitôt.

Fermez une connexion avec `disconnect(id)` ou `connection.disconnect()`. `modules.destroy()` les ferme toutes et garde l’injecteur parent actif. Détruire le parent ferme aussi ses connexions.

## Monter un composant React {#attach-a-component}

Renommez `review.ts` en `review.tsx` et remplacez son contenu par le code ci-dessous. Ajoutez `<div id="review"></div>` à la page hôte. Appelez `component` dans `mount` et transmettez l’[injecteur parent](models.md#component-options) de la connexion.

```tsx
import { component, inject } from '@xmob/core';
import type { ModuleContext } from '@xmob/core/modules';
import { createRoot } from 'react-dom/client';
import { Workspace } from './workspace.js';

export function mount({ injector }: ModuleContext) {
  class Panel {
    workspace = inject.get(Workspace);
  }

  const Page = component(Panel, (panel) => <h1>{panel.workspace.name}</h1>, { injector });
  const root = createRoot(document.getElementById('review')!);
  root.render(<Page />);
  return () => root.unmount();
}
```

## Micro-frontends {#microfrontends}

Un module déployé séparément exporte aussi `mount` et se connecte via `connect`. L’application peut utiliser Module Federation ou son propre registre. Elle gère l’URL, le cache et les nouvelles tentatives.

### Partager un service entre compilations indépendantes {#independent-bundles}

Si chaque compilation inclut sa propre classe `Workspace`, les constructeurs sont des [jetons d’injection](di.md#resolve-dependencies) distincts. Deux appels à `inject.token('name')` créent aussi des jetons distincts. Utilisez la même chaîne versionnée et le même type de valeur avec `inject.token.shared` dans les deux compilations.

```ts
import { inject } from '@xmob/core';

export const SharedWorkspace = inject.token.shared<{ name: string }>('review/v1/workspace');
export const Target = inject.token.shared<HTMLElement>('review/v1/target');
```

Le troisième argument de `connect` accepte les fournisseurs de l’instance existante de `Workspace` et de l’élément DOM de montage.

- Avec `{ provide: SharedWorkspace, useExisting: Workspace }`, `inject.get(SharedWorkspace)` renvoie la même instance.
- Enregistrez `{ provide: Target, useValue: container }`. Dans `mount`, appelez `createRoot(inject.get(Target))`.

Si possible, partagez une seule copie du cœur, de chaque framework et de chaque adaptateur. Dans un même environnement JavaScript (realm), les copies compatibles de xmob partagent le suivi et le contexte d’injection synchrone courant grâce à des symboles versionnés. Chaque injecteur racine reste distinct. Entre fenêtres, workers ou versions incompatibles, échangez des messages ou des instantanés de données.

Le cœur utilise la version 4 du protocole du graphe de dépendances. Il stocke les métadonnées des champs sur chaque instance et réutilise les tables de dépendances entre lectures. Les anciens protocoles ont des files de réactions et des contextes d’injection distincts. Si les modules partagent des observables ou des injecteurs, [recompilez-les et déployez-les ensemble](migration.md#upgrading-independent-bundles).

Le [test d’intégration](../tests/microfrontends.test.ts) compile séparément [l’application React](../tests/fixtures/host.tsx) et [le module Solid](../tests/fixtures/remote.tsx). Une reconnexion réinitialise l’état local du module et conserve l’état partagé.
