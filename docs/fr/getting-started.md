# Premiers pas {#getting-started}

xmob repère les champs que votre code lit. Quand vous modifiez un champ, xmob sait quels composants mettre à jour.

Pour un projet TypeScript sans framework d’interface, [`@xmob/core`](https://www.npmjs.com/package/@xmob/core) suffit. Après l’installation, essayez le [premier exemple de store](stores.md). Si vous utilisez React ou Solid, passez directement aux instructions de votre framework ci-dessous.

```sh
npm install @xmob/core
```

## Configurer React ou Solid avec Vite {#add-xmob-to-an-existing-app}

Installez les paquets de votre framework. Dans `vite.config.ts`, placez `xmob()` avant le plugin React ou Solid déjà présent. xmob repère ce plugin pour choisir l’adaptateur à charger.

### React

```sh
npm install @xmob/core @xmob/react
npm install -D @xmob/vite-plugin
```

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import xmob from '@xmob/vite-plugin';

export default defineConfig({ plugins: [xmob(), react()] });
```

### Solid

```sh
npm install @xmob/core @xmob/solid
npm install -D @xmob/vite-plugin
```

```ts
import { defineConfig } from 'vite';
import solid from 'vite-plugin-solid';
import xmob from '@xmob/vite-plugin';

export default defineConfig({ plugins: [xmob(), solid()] });
```

## Essayer deux compteurs {#create-a-counter}

Enregistrez ce code dans `CounterButton.tsx`. Le fichier fonctionne aussi bien avec React qu’avec Solid.

```tsx
import { component, makeAutoObservable } from '@xmob/core';

class Counter {
  count = 0;

  constructor() {
    makeAutoObservable(this);
  }
}

export const CounterButton = component(Counter, (counter) => (
  <button onClick={() => counter.count++}>{counter.count}</button>
));
```

Importez `CounterButton` et affichez deux `<CounterButton />` côte à côte. Cliquez plusieurs fois sur l’un des boutons. Son compteur augmente, l’autre reste à zéro.

Chaque bouton a sa propre instance de `Counter`. L’appel à `makeAutoObservable(this)` permet à xmob de suivre `count`. Le bouton lit ce champ dans le JSX et le modifie dans le gestionnaire de clic.

Pour afficher le même nombre sur les deux boutons, placez le compteur dans un parent commun et [injectez le modèle du parent](models.md#inject-a-parent-model). Vous avez déjà un store MobX ? Consultez [Migrer depuis MobX](migration.md).

## Lancer l’exemple de revue des fichiers en local {#run-the-repository-examples}

Le dépôt contient une petite application pour cocher les fichiers déjà vérifiés. Avec Node.js 24 et Corepack installés, exécutez ces commandes à la racine du dépôt pour lancer la version React.

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm dev:react
```

Cochez un fichier. Le nombre de fichiers restants baisse d’une unité. Cliquez sur **Pending only** pour masquer le fichier coché. Lancez `pnpm dev:solid` pour essayer les mêmes [modèles](../examples/review.ts) et le même [JSX](../examples/file-list.tsx) avec Solid.

## Pour continuer {#choose-the-next-step}

- Les [exemples interactifs](examples.md) permettent d’essayer les deux frameworks sans rien installer.
- Les [stores](stores.md) conservent les données communes à plusieurs composants. Ils fonctionnent aussi en TypeScript sans framework.
- Les [modèles de composants](models.md) conservent l’état local d’un composant et donnent à ses enfants accès à cet état.
- Les [requêtes et mutations](queries.md) mettent les réponses en cache et actualisent les données après un enregistrement.
- Les [modules](modules.md) permettent de charger un plugin ou un panneau à la demande puis de le déconnecter.
- Le guide du [routage](routing.md) montre comment placer des filtres dans l’URL et les relire sous forme de valeurs typées.
- Le chapitre sur le [rendu côté serveur](ssr.md) détaille la première réponse HTML et le code exécuté au montage du composant dans le navigateur.
- La [référence de l’API](api.md) répertorie les signatures des fonctions, leurs options et leurs types de retour.
