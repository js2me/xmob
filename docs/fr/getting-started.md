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

Monter deux fois `CounterButton` crée deux instances indépendantes de `Counter`. Chacune conserve son état au prochain rendu.

Pour partager une instance entre plusieurs composants, [récupérez le modèle d’un parent commun](models.md#inject-a-parent-model). Pour les stores MobX existants, consultez le [guide de migration](migration.md).

<div id="run-the-repository-examples"></div>

## Pour continuer {#choose-the-next-step}

- Les [exemples interactifs](examples.md) permettent d’essayer les deux frameworks sans rien installer.
- Les [stores](stores.md) conservent les données communes à plusieurs composants. Ils fonctionnent aussi en TypeScript sans framework.
- Les [modèles de composants](models.md) conservent l’état local d’un composant et donnent à ses enfants accès à cet état.
- Les [requêtes et mutations](queries.md) mettent les réponses en cache et actualisent les données après un enregistrement.
- Les [modules](modules.md) se chargent à la demande et libèrent leurs services et abonnements locaux à la déconnexion.
- Le guide du [routage](routing.md) explique comment lire et écrire des paramètres d’URL typés.
- Le chapitre sur le [rendu côté serveur](ssr.md) détaille la première réponse HTML et le code exécuté au montage du composant dans le navigateur.
- La [référence de l’API](api.md) répertorie les signatures des fonctions, leurs options et leurs types de retour.
