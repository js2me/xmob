# createModule

Utilisez `createModule(parent?)` de `@xmob/core/modules` pour charger un plugin à la demande, puis le fermer. Passez l’[injecteur](create-injector.md) de l’application comme `parent` pour partager des services.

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

Dans cet exemple, `mount` affiche `Opened` et renvoie une fonction de nettoyage. L’appel à `host.disconnect('review')` exécute cette fonction et affiche `Closed`.

## Connecter et déconnecter des modules {#host-methods}

- `connect(id, load, providers?)` renvoie immédiatement une `ModuleConnection`. Tant que le module se charge ou reste actif, un nouvel appel avec la même chaîne `id` renvoie la même connexion.
- `disconnect(id)` ferme la connexion associée à cet identifiant si elle est ouverte.
- `destroy()` arrête l’hôte et ferme toutes les connexions.

## ModuleLoader et Module {#moduleloader-and-module}

La fonction `load(signal)` renvoie un `Module` ou une promesse de ce module. xmob enregistre d’abord les fournisseurs passés à `connect`, puis les `providers` du module une fois le chargement terminé.

Pour un même jeton, le module peut remplacer le fournisseur passé à `connect` uniquement avant sa première utilisation. Si `connection.injector.get(Token)` obtient sa valeur pendant le chargement, l’enregistrement du fournisseur du module déclenche [l’erreur xmob 9](/fr/errors/9.md) et `await connection.ready` lève une exception. Attendez que `await connection.ready` renvoie `true` avant de demander le service.

Une fois les fournisseurs enregistrés, xmob exécute `mount(context)` dans l’injecteur de la connexion. Vous pouvez renvoyer une fonction de nettoyage depuis `mount`, directement ou via une promesse.

Dans `ModuleContext`, utilisez `injector` pour rechercher des services, `signal` pour annuler le travail asynchrone et `onDestroy(fn)` pour enregistrer le nettoyage.

## ModuleConnection

La connexion contient le contexte, `disconnect()` et `ready: Promise<boolean>`. Utilisez `await connection.ready` pour attendre le résultat du démarrage.

- `true` indique que le module est monté.
- `false` indique une déconnexion avant la fin du démarrage.
- Si le démarrage échoue, xmob ferme la connexion et `await connection.ready` lève une exception.

Si `mount` renvoie une fonction de nettoyage après la fermeture de la connexion, xmob l’exécute immédiatement.

Pour un exemple d’import dynamique, consultez [Charger une fonctionnalité à la demande](/fr/modules.md#load-a-feature-on-demand).
