# Rendu côté serveur et hydratation {#server-rendering-and-hydration}

Pendant l’hydratation, React ou Solid rattache le composant au HTML rendu par le serveur. Utilisez les mêmes données initiales sur le serveur et dans le navigateur pour obtenir le même rendu.

## Que peut-on exécuter sur le serveur ? {#choose-when-code-runs}

Le constructeur du modèle peut s’exécuter sur le serveur et dans le navigateur. Utilisez-le pour préparer les données. Attendez le montage pour accéder au DOM et lancer les requêtes réservées au navigateur.

| Tâche                                                                                   | Où écrire le code                                                                                   |
| --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Initialiser l’état ou calculer une valeur dérivée                                       | Champ, constructeur ou getter utilisable sur le serveur                                             |
| Lancer une requête ou un minuteur au montage                                            | Avec `xmob()`, une instruction autonome `fetch`, `setTimeout` ou `setInterval` dans le constructeur |
| Ouvrir une connexion, écouter un événement DOM ou conserver l’identifiant d’un minuteur | Méthode [`onMount(signal)`](api/component.md#lifetime) du modèle                                    |
| Relancer une requête au changement d’une prop                                           | [`autorun` avec nettoyage](reactions.md#restart-work-when-inputs-change)                            |

## Démarrage différé des requêtes et des minuteries {#automatic-requests-and-timers}

Le composant `Badge` affiche d’abord `Ready · 0s`. Après le montage dans le navigateur, il demande le statut au serveur et commence à compter les secondes.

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

Si vous passez votre propre signal à `fetch`, xmob le combine avec celui de l’injecteur via `AbortSignal.any`. L’un ou l’autre peut interrompre la requête. Les gestionnaires `.catch()` et `.finally()` s’exécutent même en cas d’annulation. Ici, la vérification de `error.name` empêche de remplacer le statut par `Offline` en cas d’erreur `AbortError`.

Si vous attendez encore une opération après le chargement des données, conservez le signal de l’injecteur dans le constructeur avec [`const { signal } = inject.get(Injector)`](api/create-injector.md#lifetime). Vérifiez `signal.aborted` avant de modifier le modèle.

## Ouvrir une connexion dans onMount {#custom-startup-with-onmount}

Ce composant affiche le nombre d’utilisateurs en ligne. La méthode [`onMount(signal)`](api/component.md#lifetime) ouvre une connexion au serveur avec `EventSource` et écoute les messages. Elle ne s’exécute pas sur le serveur.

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

Au démontage, xmob émet d’abord le signal d’annulation. Comme nous avons passé `signal` à `addEventListener`, le navigateur retire l’écouteur de messages. Ensuite, xmob appelle la fonction renvoyée par `onMount` et `events.close()` ferme la connexion.

Une méthode `onMount` asynchrone peut aussi renvoyer une fonction de nettoyage. Si le composant a été démonté pendant l’attente, xmob l’exécute tout de suite. Vérifiez `signal.aborted` avant d’utiliser un résultat tardif.

Un changement de props conserve le modèle et laisse la connexion ouverte. Pour vous reconnecter quand l’URL change, lisez l’adresse dans [`autorun`](reactions.md#restart-work-when-inputs-change).

## Isoler les requêtes {#per-request-state}

Créez `root` dans `createPage` et transmettez-le comme injecteur parent lors de la définition de `Page`. Chaque requête aura sa propre valeur de `Project`. Une racine créée au niveau du module serait partagée entre les requêtes.

```tsx
// page.tsx
import { component, createInjector, inject } from '@xmob/core';

const Project = inject.token<string>('project');

export function createPage(project: string) {
  const root = createInjector([{ provide: Project, useValue: project }]);

  class Header {
    project = inject.get(Project);
  }

  const Page = component(Header, (model) => <h1>{model.project}</h1>, { injector: root });
  return { Page, destroy: () => root.destroy() };
}
```

### React côté serveur {#react-server}

Appelez `createPage` pour chaque requête. Le bloc `finally` libère l’injecteur une fois que `renderToString` a renvoyé le HTML ou levé une exception.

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

Passez à `attachPage` le conteneur du HTML reçu du serveur et la même valeur de `project` qu’à `renderPage`. Conservez la fonction renvoyée par `attachPage` et appelez-la quand vous retirez la page.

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

Si le serveur envoie le HTML progressivement, React peut répéter le rendu dans `Suspense`. Gardez l’injecteur jusqu’à la fin de la réponse et appelez `destroy()` quand le serveur termine l’envoi ou que le client annule la requête. Pour Solid, utilisez les [fonctions de rendu et d’hydratation de Solid](solid.md#hydrate-server-html).

## Et si le framework effectue deux rendus ? {#render-retries}

Deux lectures d’un [getter calculé](computed.md#when-the-cache-is-shared) pendant un même rendu synchrone de `component()` partagent le résultat. Un autre rendu serveur ou l’hydratation peut produire un nouvel objet. Construisez le HTML à partir de ses données pour que son identité ne change pas le balisage. Même avec `keepAlive`, le rendu serveur et la préparation du modèle ne laissent aucun abonnement actif.

Les constructeurs, getters et fabriques de fournisseurs peuvent s’exécuter à chaque tentative. Les deux adaptateurs retardent le démarrage des `autorun`, `reaction` et `when` créés pendant la préparation du modèle ou du service. Si le framework abandonne le rendu, ces abonnements ne démarrent jamais. Au montage d’un composant qui utilise un service partagé, ce service s’active une seule fois dans l’injecteur où il est enregistré.

Si le constructeur accède au DOM, spécifiez un [`fallback`](api/component.md#fallback). React et Solid affichent ce contenu provisoire sur le serveur. Avec `fallback: null`, l’emplacement reste vide jusqu’au montage dans le navigateur.
