# Plugin Vite {#vite-plugin}

Avec Vite 6, 7 ou 8, installez `@xmob/vite-plugin` comme dépendance de développement. Partez de la [configuration React ou Solid](getting-started.md#add-xmob-to-an-existing-app). Ajoutez `xmob()` à chaque compilation qui exécute vos composants, y compris le SSR et les tests dans le navigateur. Si l’application fonctionne mais qu’un test affiche [`xmob() needs Vite`](errors/1.md), vérifiez quelle configuration le test charge.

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

Vite redirige les imports en développement, en production et dans les workers. Pour le SSR et Vitest, le plugin suit les dépendances déclarées, y compris les dépendances homologues et facultatives. Il garde dans la compilation Vite les paquets qui utilisent MobX et ceux qui en dépendent, puis optimise les entrées CommonJS si nécessaire. Partagez cette configuration entre compilations et tests.

Si vous exécutez du code directement dans Node, externalisez une dépendance ou utilisez une bibliothèque qui embarque MobX, cherchez une éventuelle deuxième copie de MobX. Vite ne peut réécrire que les imports qu’il voit. TypeScript lit les déclarations des paquets installés jusqu’à ce que vous [modifiiez les imports du code source](migration.md#finish-the-migration).

## Suivi des lectures dans le JSX {#tracking-jsx}

**React.** Dans les fichiers `.tsx` et `.jsx`, le plugin reconnaît les composants synchrones en PascalCase, les exports par défaut, `memo`, `forwardRef`, les formes courantes de retour JSX et les fonctions locales utilisées comme balises. Il ignore les composants de classe, les générateurs et les fonctions asynchrones. Si une fonction renvoie seulement du texte, [enveloppez-la dans `observer`](react.md#explicit-tracking).

Le plugin ignore les fonctions utilitaires comme `Heading(text: string)`. Il reconnaît les appels directs, les alias locaux déclarés avec `const` et les fonctions passées à `map`, `flatMap`, `Array.from` ou `React.Children.map`. L’emploi comme balise JSX ou dans `createElement`, `memo` ou `forwardRef` reste prioritaire. Laissez React effectuer le rendu des composants, y compris dans les tests.

Le plugin analyse un fichier à la fois. Une fonction utilitaire qui reçoit un objet et que seuls d’autres fichiers appellent peut ressembler à un composant. Pour éviter l’ajout de hooks, donnez-lui un nom comme `renderHeading` ou placez `/** @xmob-helper */` juste au-dessus de sa déclaration. Si un composant renvoie uniquement le résultat d’une fonction importée, enveloppez-le dans `observer` pour suivre les données lues par cette fonction.

**Solid.** Le plugin enregistre xmob comme source externe auprès de Solid. Lisez les champs dans des [expressions réactives](solid.md#keep-reads-inside-reactive-expressions) pour que Solid sache quelles parties de la page en dépendent.

Si l’adaptateur Solid a besoin de polyfills, placez les imports à effet de bord comme `import './polyfills'` au début du fichier d’entrée JSX, avant les imports de valeurs. Le plugin charge l’adaptateur après ces imports d’initialisation. Vous pouvez intercaler des imports de types.

Un import statique de `component` ou `observer` depuis `@xmob/core` utilise le moteur de rendu choisi pour cette compilation. Vous pouvez renommer les imports, importer un espace de noms ou réexporter les fonctions. Les imports de types restent intacts. Une application React et une application Solid compilées séparément peuvent partager leur état sur une page.

### Appeler inject depuis le JSX {#injection-in-jsx-functions}

Dans un composant synchrone `.tsx` ou `.jsx`, [`const model = inject.get(Model)`](models.md#inject-a-parent-model) commence la recherche au `component` parent le plus proche. Importez `inject` depuis `@xmob/core` ou `@xmob/core/di`. Vous pouvez renommer l’import ou utiliser un espace de noms. Le plugin traite les appels directs dans les fonctions JSX ordinaires et les vues de `observer` et `component`. Il lit le contexte du framework une fois par rendu. Une recherche conditionnelle conserve donc l’ordre des hooks React.

Chaque appel à `inject(Class, ...args)` crée une instance. Dans le JSX, elle vit jusqu’à ce que React remplace ce rendu ou que Solid nettoie l’expression. Pour conserver son état entre les rendus, créez-la dans un champ du modèle. Pour créer un modèle au clic, conservez `inject.factory(Class)` ou [`inject.lazy`](api/inject.md#lazy) dans le corps de la vue et appelez la fabrique dans le gestionnaire.

Récupérez le service dans le corps du composant et passez-le au gestionnaire d’événement. Un appel à `inject` dans une fonction auxiliaire, un gestionnaire d’événement ou un rappel asynchrone suit les [règles habituelles d’injection](di.md#resolve-dependencies).

## Quels appels du constructeur attendent le montage ? {#constructor-calls}

Lors de la préparation d’un modèle ou de ses services, le plugin peut différer un appel isolé du constructeur. Tout dépend de l’utilisation de sa valeur de retour. Comparez les deux appels de minuteur ci-dessous.

| Code dans le constructeur                                          | Moment de l’exécution                                                     |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| `fetch(url).then(read).catch(report)`                              | Au montage, y compris les arguments et la chaîne de promesses             |
| `void window.fetch(url)`                                           | Au montage                                                                |
| `setTimeout(show, 500)` ou `globalThis.setInterval(refresh, 1000)` | Au montage                                                                |
| `this.timer = setTimeout(show, 500)`                               | Immédiatement, car le constructeur a besoin de l’identifiant du minuteur. |
| `const response = fetch(url)`                                      | Immédiatement, car le constructeur conserve la promesse.                  |
| `api.fetch()` ou une fonction locale nommée `fetch`                | Au moment prévu par votre code                                            |
| Initialiseur de champ, méthode auxiliaire ou rappel imbriqué       | Au moment prévu par votre code                                            |

Le `if` qui entoure l’appel s’exécute toujours dans le constructeur. Si vous appelez `new Store()` hors de la préparation d’un modèle ou d’un service, les appels ont lieu comme écrits. Les variables globales du navigateur restent intactes. Pour un client personnalisé ou des opérations qui partagent une ressource, démarrez-les dans [`onMount(signal)`](ssr.md#custom-startup-with-onmount) et renvoyez une fonction de nettoyage.

## Quels fichiers le plugin traite-t-il ? {#files-and-bundling}

Le plugin transforme le JavaScript et le TypeScript de l’application, décorateurs standard compris. Il ignore `node_modules`, les modules virtuels, les fichiers de déclaration et les demandes de contenu brut, d’URL ou de workers. Les alias fonctionnent séparément. Si vous publiez une bibliothèque qui appelle `component`, exécutez le plugin à sa compilation.

Vite utilise une seule copie du cœur, de l’adaptateur choisi et du framework d’interface. En développement, il prépare ensemble les dépendances du module virtuel d’exécution. En production, les fonctions JSX qui lisent uniquement un store peuvent se passer du code des modèles et de l’injection dans le bundle.
