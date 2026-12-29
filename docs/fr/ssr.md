# Rendu côté serveur et hydratation {#server-rendering-and-hydration}

Pendant l’hydratation, React ou Solid rattache le composant au HTML rendu par le serveur. Utilisez les mêmes données initiales sur le serveur et dans le navigateur pour obtenir le même rendu.

## Que peut-on exécuter sur le serveur ? {#choose-when-code-runs}

| Tâche                                                                                              | Où écrire le code                                                                                   |
| -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Initialiser l’état ou calculer une valeur dérivée                                                  | Champ, constructeur ou getter utilisable sur le serveur                                             |
| Lancer une requête ou un minuteur au montage                                                       | Avec `xmob()`, une instruction autonome `fetch`, `setTimeout` ou `setInterval` dans le constructeur |
| Démarrer un client personnalisé, écouter un événement DOM ou conserver l’identifiant d’un minuteur | Méthode `onMount(signal)` du modèle                                                                 |
| Relancer une requête au changement d’une prop                                                      | [`autorun` avec nettoyage](reactions.md#restart-work-when-inputs-change)                            |

## Démarrage différé des requêtes et des minuteries {#automatic-requests-and-timers}

```tsx
import { component, makeAutoObservable } from '@xmob/core';

class Status {
  label = 'Ready';
  seconds = 0;

  constructor() {
    makeAutoObservable(this);
    fetch('/api/status')
      .then((response) => {
        if (!response.ok) throw new Error('Status unavailable');
        return response.text();
      })
      .then((text) => {
        this.label = text;
      })
      .catch((error) => {
        if (error.name !== 'AbortError') this.label = 'Offline';
      });
    setInterval(() => this.seconds++, 1000);
  }
}

export const Badge = component(Status, (status) => (
  <output>
    {status.label} · {status.seconds}s
  </output>
));
```

Le constructeur s’exécute aussi sur le serveur. Le [plugin Vite](vite.md#constructor-calls) reporte toute la chaîne `fetch` et l’appel à `setInterval` au montage dans le navigateur. Le démontage arrête la minuterie et annule la requête encore en cours.

Si vous passez votre propre signal à `fetch`, xmob le combine avec celui de l’injecteur via `AbortSignal.any`. Chacun peut annuler la requête. Vos fonctions `.catch()` et `.finally()` s’exécutent quand même. Après toute autre opération asynchrone, vérifiez si la requête a été annulée avant de modifier l’état.

## Ouvrir une connexion dans onMount {#custom-startup-with-onmount}

Pour une API du navigateur comme `EventSource`, définissez `onMount()` ou `onMount(signal: AbortSignal)` sur le modèle. Une simple méthode suffit. L’interface facultative `OnMount` permet à TypeScript d’en vérifier la signature. Si vous avez besoin d’un service, appelez `inject.get(token)` avant le premier `await`.

```tsx
import { component, observable, type OnMount } from '@xmob/core';

class Presence implements OnMount {
  online = observable.box(0);

  onMount(signal: AbortSignal) {
    const events = new EventSource('/api/presence');
    events.addEventListener('message', (event) => this.online.set(Number(event.data)), {
      signal,
    });
    return () => events.close();
  }
}

export const PeopleOnline = component(Presence, (model) => (
  <output>{model.online.get()} online</output>
));
```

Au démontage, le signal est annulé avant le nettoyage. Passez-le à `addEventListener` pour que l’écouteur ne reçoive plus d’événements pendant la fermeture de la connexion.

Une méthode `onMount` asynchrone peut aussi renvoyer une fonction de nettoyage. Si le composant a été démonté pendant l’attente, xmob l’exécute tout de suite. Vérifiez `signal.aborted` avant d’utiliser un résultat tardif.

Définissez `onMount` sur le modèle du composant lui-même. La méthode peut utiliser les services des fournisseurs. Modifier une prop conserve le modèle et ne rappelle pas `onMount`. Pour rétablir la connexion à chaque changement d’URL, lisez celle-ci dans `autorun`.

## Isoler les requêtes {#per-request-state}

Créez l’injecteur et déclarez `Header` dans `createPage`. Chaque requête dispose ainsi de ses propres instances de services. Modifier `Header.injector` sur une classe partagée risque d’exposer les données d’une requête à une autre.

```tsx
// page.tsx
import { component, createInjector, inject } from '@xmob/core';

const Project = inject.token<string>('project');

export function createPage(project: string) {
  const root = createInjector([{ provide: Project, useValue: project }]);

  class Header {
    static injector = root;
    project = inject.get(Project);
  }

  const Page = component(Header, (model) => <h1>{model.project}</h1>);
  return { Page, destroy: () => root.destroy() };
}
```

### React côté serveur {#react-server}

```tsx
import { renderToString } from 'react-dom/server';
import { createPage } from './page';

export function renderPage(project: string) {
  const { Page, destroy } = createPage(project);
  try {
    return renderToString(<Page />);
  } finally {
    destroy();
  }
}
```

### React côté client {#react-client}

```tsx
import { hydrateRoot } from 'react-dom/client';
import { createPage } from './page';

export function attachPage(container: HTMLElement, project: string) {
  const { Page, destroy } = createPage(project);
  const root = hydrateRoot(container, <Page />);
  return () => {
    root.unmount();
    destroy();
  };
}
```

Passez les mêmes données initiales à `renderPage` et `attachPage`. En streaming, gardez l’injecteur jusqu’à la dernière tentative de Suspense. Appelez `destroy()` à la fin de la réponse ou en cas d’annulation. [Solid utilise d’autres fonctions de rendu et d’hydratation](solid.md#hydrate-server-html).

## Et si le framework effectue deux rendus ? {#render-retries}

Deux lectures d’un [getter calculé](computed.md#when-the-cache-is-shared) pendant un même rendu synchrone de `component()` partagent le résultat. Un autre rendu serveur ou l’hydratation peut produire un nouvel objet. Construisez le HTML à partir de ses données pour que son identité ne change pas le balisage. Même avec `keepAlive`, le rendu serveur et la préparation du modèle ne laissent aucun abonnement actif.

Les constructeurs, getters et fabriques de fournisseurs peuvent s’exécuter à chaque tentative. Les deux adaptateurs retardent le démarrage des `autorun`, `reaction` et `when` créés pendant la préparation du modèle ou du service. Si le framework abandonne le rendu, ces abonnements ne démarrent jamais. Au montage d’un composant qui utilise un service partagé, ce service s’active une seule fois dans l’injecteur où il est enregistré.

Si le constructeur accède au DOM, spécifiez un [`fallback`](api/component.md#fallback). React et Solid affichent ce contenu provisoire sur le serveur. Avec `fallback: null`, l’emplacement reste vide jusqu’au montage dans le navigateur.
