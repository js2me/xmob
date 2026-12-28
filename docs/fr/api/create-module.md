# createModule

Utilisez `createModule(parent?)` de `@xmob/core/modules` pour charger un plugin à la demande, puis le fermer. Passez l’[injecteur](create-injector.md) de l’application comme `parent` pour partager des services. Ici, le panneau de revue affiche `Opened` dans la console au montage, puis `Closed` à la déconnexion.

```ts
import { createModule } from '@xmob/core/modules';

const host = createModule();
const panel = host.connect('review', () => ({
  mount() {
    console.log('Opened');
    return () => console.log('Closed');
  },
}));

console.log(await panel.ready); // true
host.disconnect('review'); // Closed
host.destroy();
```

## Connecter et déconnecter des modules {#host-methods}

- `connect(id, load, providers?)` renvoie immédiatement une `ModuleConnection`. Un nouvel appel avec la même chaîne d’identification renvoie la même connexion tant qu’elle est active.
- `disconnect(id)` ferme la connexion associée à cet identifiant si elle est ouverte.
- `destroy()` arrête l’hôte et ferme toutes les connexions.

## ModuleLoader et Module {#moduleloader-and-module}

La fonction `load(signal)` doit renvoyer un `Module` ou une promesse de ce module. xmob enregistre les éventuels `providers` du module après ceux passés à `connect`, puis exécute `mount(context)` dans l’injecteur de la connexion. Renvoyez depuis `mount` une fonction de nettoyage, directement ou via une promesse.

Dans `ModuleContext`, utilisez `injector` pour rechercher des services, `signal` pour annuler le travail asynchrone et `onDestroy(fn)` pour enregistrer le nettoyage.

## ModuleConnection

La connexion contient le contexte, `disconnect()` et `ready: Promise<boolean>`. Attendez `ready` pour savoir si le démarrage est allé à son terme.

- `true` indique que le module est monté.
- `false` indique une déconnexion avant la fin du démarrage.
- Si le démarrage échoue, xmob ferme la connexion et la promesse `ready` est rejetée avec l’erreur.

Si `mount` renvoie une fonction de nettoyage après la fermeture de la connexion, xmob l’exécute immédiatement.

Pour un exemple d’import dynamique, consultez [Charger une fonctionnalité à la demande](/fr/modules.md#load-a-feature-on-demand).
