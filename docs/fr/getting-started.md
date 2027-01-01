# Premiers pas {#getting-started}

xmob repère les champs que votre code lit. Quand vous modifiez un champ, xmob sait quels composants mettre à jour.

Pour un projet TypeScript sans framework d’interface, [`@xmob/core`](https://www.npmjs.com/package/@xmob/core) suffit. Après l’installation, essayez le [premier exemple de store](stores.md). Pour une application avec interface, passez directement aux instructions pour [React](#react), [Solid](#solid) ou [Vue](#vue).

```sh
npm install @xmob/core
```

Une fois minifié et compressé avec gzip, `@xmob/core` pèse [moins de 8 ko](testing.md#bundle-size). Ce chiffre inclut l’injection de dépendances et exclut les adaptateurs pour les frameworks.

## Configurer React, Solid ou Vue avec Vite {#add-xmob-to-an-existing-app}

Installez les paquets de votre framework et ajoutez `xmob()` dans `vite.config.ts` comme dans les exemples ci-dessous. xmob détecte le plugin du framework et charge l’adaptateur correspondant.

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

### Vue

```sh
npm install @xmob/core @xmob/vue
npm install -D @xmob/vite-plugin
```

```ts
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import xmob from '@xmob/vite-plugin';

export default defineConfig({ plugins: [xmob(), vue()] });
```

Le [guide Vue](vue.md) montre comment filtrer une liste de fichiers dans un composant.

## Un modèle par instance de composant {#create-a-counter}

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

Ajoutez deux boutons `<CounterButton />` à la page. Cliquez deux fois sur le premier. Son compteur affiche `2` et le second reste à `0`. Chaque bouton a sa propre instance de `Counter`. L’appel à `makeAutoObservable(this)` permet à xmob de suivre le champ `count`.

Pour partager une instance entre plusieurs composants, [récupérez le modèle d’un parent commun](models.md#inject-a-parent-model). Pour les stores MobX existants, consultez le [guide de migration](migration.md).

<div id="run-the-repository-examples"></div>

## Pour continuer {#choose-the-next-step}

- Les [exemples interactifs](examples.md) permettent d’essayer React et Solid sans rien installer.
- Les [stores](stores.md) conservent les données communes à plusieurs composants. Ils fonctionnent aussi en TypeScript sans framework.
- Les [modèles de composants](models.md) conservent l’état local d’un composant et donnent à ses enfants accès à cet état.
- Les [requêtes et mutations](queries.md) mettent les réponses en cache et actualisent les données après un enregistrement.
- Les [modules](modules.md) se chargent à la demande et libèrent leurs services et abonnements locaux à la déconnexion.
- Le guide du [routage](routing.md) explique comment lire et écrire des paramètres d’URL typés.
- Le chapitre sur le [rendu côté serveur](ssr.md) détaille la première réponse HTML et le code exécuté au montage du composant dans le navigateur.
- L’[API](api.md) présente les signatures des fonctions, leurs options et leurs types de retour.
