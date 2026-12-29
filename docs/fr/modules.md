# Chargement et déchargement des modules {#modular-architecture}

Quand on ferme le panneau de suivi, ses abonnements doivent s’arrêter et l’application doit continuer à compter les fichiers. Avec `createModule()`, le panneau dispose de ses propres services et abonnements. Un appel suffit à le déconnecter. La même API convient à une tâche de fond, à un plugin ou à un [micro-frontend](#microfrontends).

## Un plugin qui affiche la progression dans la console {#connect-a-local-plugin}

Commençons par un plugin dans le même fichier. Il affiche le nombre de fichiers vérifiés à chaque changement. Vous pouvez l’exécuter sans interface ni compilation séparée.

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

La console affiche `0` et `1`. Après `log.disconnect()`, le compteur de l’application atteint `2` sans nouvel affichage. Le plugin a créé son [abonnement](reactions.md) dans `mount`. À la déconnexion, [l’injecteur](di.md) de la connexion a donc arrêté cet abonnement. L’application garde `reviewed`.

## Charger un panneau à l’ouverture {#load-a-feature-on-demand}

Un `ModuleLoader` peut renvoyer immédiatement un module comme dans l’exemple précédent, ou une promesse. Avec `import()`, gardez le panneau dans un fichier séparé. Exportez `mount` ainsi que `providers` si le panneau a besoin de ses propres services.

Essayez l’onglet **Modules** des [exemples interactifs](examples.md) ou lancez `pnpm dev:modules` en local. Vous pouvez aussi consulter le [code du panneau de suivi](examples.md#connect-a-module).

### Ouvrir et fermer le panneau depuis l’application {#connect-from-the-host}

L’application enregistre `Workspace` une fois dans son injecteur racine. Elle et le panneau importent la classe depuis `workspace.ts`. Ils utilisent donc la même clé pour retrouver l’espace de travail courant.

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

### Donner au panneau son propre service {#mount-the-module}

Appelez `await openReview()` pour afficher le nom du projet et `closeReview()` pour retirer le panneau. À la réouverture, vous obtenez une nouvelle instance de `Review` avec le même `Workspace`.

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

Pour ouvrir le panneau avec une route, connectez-le dans [`afterOpen`](routing.md#load-data-or-connect-a-module). Le module peut [réutiliser le cache de requêtes de l’application](queries.md#choose-the-cache-lifetime) ou enregistrer son propre client.

## Si l’utilisateur ferme le panneau en cours de chargement {#readiness-and-cancellation}

`connect(id, load, providers?)` renvoie immédiatement une `ModuleConnection`. Vous pouvez la déconnecter avant la fin du chargement. Réutiliser le même identifiant renvoie la connexion en attente ou déjà active. Pour charger une nouvelle version, déconnectez d’abord l’ancienne.

Chaque connexion a un injecteur enfant. Il enregistre d’abord les fournisseurs de l’application passés en troisième argument, puis les `providers` exportés par le module. Dès que `connection.ready` se résout avec `true`, récupérez un service public avec `connection.injector.get(Token)`.

Le chargeur reçoit un `AbortSignal`. Une déconnexion pendant `import()` déclenche ce signal, évite l’appel à `mount` et résout `ready` avec `false`. Le fichier peut quand même finir de se télécharger. Si le démarrage échoue, `ready` est rejetée, xmob libère les ressources enregistrées et l’identifiant redevient disponible.

Si `mount` est asynchrone, vérifiez `signal.aborted` après chaque `await` avant de toucher à l’interface. Enregistrez le nettoyage avec `onDestroy` dès l’acquisition de la ressource. Vous pouvez aussi renvoyer une fonction de nettoyage depuis `mount`, directement ou dans une promesse. Si elle arrive après la déconnexion, elle s’exécute aussitôt.

Fermez une connexion avec `disconnect(id)` ou `connection.disconnect()`. `modules.destroy()` les ferme toutes et garde l’injecteur parent actif. Détruire le parent ferme aussi ses connexions.

## Afficher le panneau dans React {#attach-a-component}

Renommez `review.ts` en `review.tsx` et remplacez son contenu par le code suivant. Ajoutez `<div id="review"></div>` à la page hôte. En passant l’injecteur du module à [`component`](models.md), vous permettez à `Panel` de retrouver le `Workspace` de l’application.

```tsx
import { component, inject } from '@xmob/core';
import type { ModuleContext } from '@xmob/core/modules';
import { createRoot } from 'react-dom/client';
import { Workspace } from './workspace.js';

class Panel {
  workspace = inject.get(Workspace);
}

export function mount({ injector }: ModuleContext) {
  const Page = component(Panel, (panel) => <h1>{panel.workspace.name}</h1>, { injector });
  const root = createRoot(document.getElementById('review')!);
  root.render(<Page />);
  return () => root.unmount();
}
```

À la déconnexion du panneau, la fonction de nettoyage appelle `root.unmount()`. Les autres modules continuent de fonctionner.

## Micro-frontends {#microfrontends}

Un panneau déployé séparément se connecte aussi via `connect` et exporte `mount`. L’application peut le charger avec un environnement Module Federation ou son propre registre. Elle choisit l’URL, décide quoi mettre en cache et gère les nouvelles tentatives.

### Partager un service entre compilations indépendantes {#independent-bundles}

Si chaque compilation embarque sa propre classe `Workspace`, les deux constructeurs sont des [jetons d’injection](di.md#resolve-dependencies) distincts. Deux appels à `new InjectionToken('name')` donnent aussi des clés différentes. Convenez d’une chaîne incluant une version et d’un type de valeur pour déclarer le même jeton partagé des deux côtés.

```ts
import { InjectionToken } from '@xmob/core';

export const SharedWorkspace = InjectionToken.shared<{ name: string }>('review/v1/workspace');
export const Target = InjectionToken.shared<HTMLElement>('review/v1/target');
```

Passez en troisième argument de `connect` l’espace de travail actuel de l’application et l’élément DOM qui accueillera le panneau.

- Enregistrez `{ provide: SharedWorkspace, useExisting: Workspace }`. Dans le panneau, récupérez-le avec `workspace = inject.get(SharedWorkspace)`.
- Enregistrez `{ provide: Target, useValue: container }`. Dans `mount`, appelez `createRoot(inject.get(Target))`.

Si possible, partagez une seule copie du cœur, de chaque framework et de chaque adaptateur. Dans un même environnement JavaScript (realm), les copies compatibles de xmob partagent le suivi et le contexte d’injection synchrone courant grâce à des symboles versionnés. Chaque injecteur racine reste distinct. Entre fenêtres, workers ou versions incompatibles, échangez des messages ou des instantanés de données.

Le cœur utilise la version 4 du protocole du graphe de dépendances. Il stocke les métadonnées des champs sur chaque instance et réutilise les tables de dépendances entre lectures. Les anciens protocoles ont des files de réactions et des contextes d’injection distincts. Si les modules partagent des observables ou des injecteurs, [recompilez-les et déployez-les ensemble](migration.md#upgrading-independent-bundles).

Le [test d’intégration](../tests/microfrontends.test.ts) compile séparément [l’application React](../tests/fixtures/host.tsx) et [le panneau Solid](../tests/fixtures/remote.tsx). Incrémentez le compteur partagé d’un côté ou de l’autre, puis reconnectez le panneau. Le compteur commun garde sa valeur et celui du panneau repart de zéro.
