# Plugin Vite {#vite-plugin}

Le plugin `@xmob/vite-plugin` charge l’adaptateur du framework et ajoute le suivi des modifications dans les composants. Il fonctionne avec Vite 6, 7 et 8.

Installez le plugin comme dépendance de développement. Ajoutez `xmob()` à la [configuration Vite de React, Solid ou Vue](getting-started.md#add-xmob-to-an-existing-app). Si le SSR ou Vitest utilise une configuration distincte, ajoutez-y également le plugin. Sinon, l’import d’un composant peut déclencher l’erreur [`xmob() needs Vite`](errors/1.md).

## Options du plugin {#options}

| Option             | Par défaut  | Fonctionnement                                                                                                                                   |
| ------------------ | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `framework`        | Automatique | Détecte Solid ou Vue selon les plugins Vite activés et utilise React par défaut. Pour préciser le choix, passez `'react'`, `'solid'` ou `'vue'`. |
| `framework: false` | —           | Applique uniquement les alias d’import. Désactive le suivi du JSX, la liaison des modèles et la transformation des constructeurs.                |
| `compat`           | `false`     | Passez la liste des paquets dont les imports doivent être redirigés, ou `true` pour activer les trois alias ci-dessous.                          |

Une bibliothèque TypeScript sans JSX peut par exemple rediriger uniquement `mobx`.

```ts
import { defineConfig } from 'vite';
import xmob from '@xmob/vite-plugin';

export default defineConfig({
  plugins: [xmob({ framework: false, compat: ['mobx'] })],
});
```

## Quels imports de MobX sont redirigés ? {#mobx-compatibility}

Pendant la [migration](migration.md#mobx-imports), gardez le plugin React ou Solid. Utilisez `xmob({ compat: ['mobx', 'mobx-react-lite'] })` pour React et `xmob({ compat: ['mobx', 'mobx-solid'] })` pour Solid. L’exemple précédent choisit `framework: false` car seuls les alias sont nécessaires.

| Import actuel     | Module chargé par Vite | Import direct après migration |
| ----------------- | ---------------------- | ----------------------------- |
| `mobx`            | `@xmob/core/mobx`      | `@xmob/core`                  |
| `mobx-solid`      | `@xmob/solid`          | `@xmob/solid`                 |
| `mobx-react-lite` | `@xmob/react`          | `@xmob/react`                 |

Le nom doit correspondre exactement. Activer `mobx` laisse intacts `mobx-view-model` et les imports de sous-dossiers. L’alias `mobx` expose l’API des stores et les points d’intégration. Les recherches dynamiques dans cet espace de noms excluent ainsi l’injection de dépendances. Importez les fonctions d’injection directement depuis `@xmob/core`.

Vite redirige les imports en développement, en production et dans les workers. Pour le SSR et Vitest, le plugin vérifie les dépendances de `package.json`, y compris `peerDependencies` et `optionalDependencies`. Il configure Vite pour traiter les paquets qui utilisent MobX et ceux qui en dépendent. Au besoin, Vite optimise aussi les points d’entrée CommonJS.

Si MobX se charge toujours, vérifiez le code lancé directement dans Node.js, les dépendances marquées `external` et les bibliothèques qui embarquent MobX. Vite ne peut réécrire que les imports qu’il voit. TypeScript lit les déclarations des paquets installés jusqu’à ce que vous [modifiiez les imports du code source](migration.md#finish-the-migration).

## Suivi des lectures dans le JSX {#tracking-jsx}

**React.** Dans les fichiers `.tsx` et `.jsx`, le plugin reconnaît les composants synchrones en PascalCase, les exports par défaut, `memo`, `forwardRef`, les formes courantes de retour JSX et les fonctions locales utilisées comme balises. Il ignore les composants de classe, les générateurs et les fonctions asynchrones. Si une fonction renvoie seulement du texte, [enveloppez-la dans `observer`](react.md#explicit-tracking).

Le plugin ignore les fonctions utilitaires comme `Heading(text: string)`. Il reconnaît les appels directs, les alias locaux déclarés avec `const` et les fonctions passées à `map`, `flatMap`, `Array.from` ou `React.Children.map`. L’emploi comme balise JSX ou dans `createElement`, `memo` ou `forwardRef` reste prioritaire. Laissez React effectuer le rendu des composants, y compris dans les tests.

Le plugin analyse un fichier à la fois. Une fonction utilitaire qui reçoit un objet et que seuls d’autres fichiers appellent peut ressembler à un composant. Pour éviter l’ajout de hooks, donnez-lui un nom comme `renderHeading` ou placez `/** @xmob-helper */` juste au-dessus de sa déclaration. Si un composant renvoie uniquement le résultat d’une fonction importée, enveloppez-le dans `observer` pour suivre les données lues par cette fonction.

**Solid.** Le plugin enregistre xmob comme source externe auprès de Solid. Lisez les champs dans des [expressions réactives](solid.md#keep-reads-inside-reactive-expressions) pour que Solid sache quelles parties de la page en dépendent.

Si l’adaptateur Solid a besoin de polyfills, placez les imports à effet de bord comme `import './polyfills'` au début du fichier d’entrée JSX, avant les imports de valeurs. Le plugin charge l’adaptateur après ces imports d’initialisation. Vous pouvez intercaler des imports de types.

Un import statique de `component` ou `observer` depuis `@xmob/core` utilise le moteur de rendu choisi pour cette compilation. Vous pouvez renommer les imports, importer un espace de noms avec `import * as` ou réexporter les fonctions. Les imports de types restent intacts. Une application React et une application Solid compilées séparément peuvent partager leur état sur une page.

### Appeler inject depuis le JSX {#injection-in-jsx-functions}

Dans un composant synchrone `.tsx` ou `.jsx`, [`const model = inject.get(Model)`](models.md#inject-a-parent-model) commence la recherche au `component` parent le plus proche. Importez `inject` depuis `@xmob/core` ou `@xmob/core/di`. Vous pouvez renommer l’import ou utiliser un espace de noms. Le plugin traite les appels directs dans les fonctions JSX ordinaires et les vues de `observer` et `component`. Il lit le contexte du framework une fois par rendu. Une recherche conditionnelle conserve donc l’ordre des hooks React.

Chaque appel à `inject(Class, ...args)` crée une instance. Dans le JSX, elle vit jusqu’à ce que React remplace ce rendu ou que Solid nettoie l’expression. Pour conserver son état entre les rendus, créez-la dans un champ du modèle. Pour créer un modèle au clic, conservez `inject.factory(Class)` ou [`inject.lazy`](api/inject.md#lazy) dans le corps de la vue et appelez la fabrique dans le gestionnaire.

Récupérez le service dans le corps du composant et passez-le au gestionnaire d’événement. Un appel à `inject` dans une fonction auxiliaire, un gestionnaire d’événement ou un rappel asynchrone suit les [règles habituelles d’injection](di.md#resolve-dependencies).

## Quels appels du constructeur attendent le montage ? {#constructor-calls}

Lors de la préparation d’un modèle ou d’un service, le plugin peut reporter un appel isolé à `fetch`, `setTimeout` ou `setInterval` jusqu’au montage. Comparez les deux appels de minuteur ci-dessous. Leur exécution dépend de l’utilisation de la valeur de retour.

| Code dans le constructeur                                          | Moment de l’exécution                                                     |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| `fetch(url).then(read).catch(report)`                              | Au montage, y compris les arguments et la chaîne de promesses             |
| `void window.fetch(url)`                                           | Au montage                                                                |
| `setTimeout(show, 500)` ou `globalThis.setInterval(refresh, 1000)` | Au montage                                                                |
| `this.timer = setTimeout(show, 500)`                               | Immédiatement, car le constructeur a besoin de l’identifiant du minuteur. |
| `const response = fetch(url)`                                      | Immédiatement, car le constructeur conserve la promesse.                  |
| `api.fetch()` ou une fonction locale nommée `fetch`                | Au moment prévu par votre code                                            |
| Initialiseur de champ, méthode auxiliaire ou rappel imbriqué       | Au moment prévu par votre code                                            |

Le constructeur évalue la condition `if` immédiatement. Si vous appelez `new Store()` sans injecteur, les appels s’exécutent immédiatement. Le plugin laisse les fonctions globales du navigateur intactes.

Si vous utilisez un client personnalisé ou avez besoin du résultat de l’appel, placez le code dans [`onMount(signal)`](api/component.md#lifetime) et renvoyez une fonction de nettoyage.

## Quels fichiers le plugin traite-t-il ? {#files-and-bundling}

En mode React ou Solid, le plugin traite les fichiers JavaScript et TypeScript de l’application, y compris les décorateurs standard. En mode Vue, il relie `@xmob/vue` aux modèles compilés des fichiers `.vue` et traite les imports statiques de `computed`, `watch` et `watchEffect` depuis `vue` uniquement dans la compilation client.

Le plugin ignore `node_modules`, les modules virtuels, les fichiers de déclaration et les imports avec `?raw`, `?url`, `?worker` ou `?sharedworker`. La redirection des imports via `compat` fonctionne indépendamment de ces transformations. Si votre bibliothèque appelle `component`, activez le plugin lors de sa compilation.

Vite utilise une seule copie du cœur, de l’adaptateur choisi et du framework d’interface. En développement, il prépare ensemble les dépendances du module virtuel d’exécution. En production, les fonctions JSX qui lisent uniquement un store peuvent se passer du code des modèles et de l’injection dans le bundle.
