# Solid

Pour Solid 1.9, [installez](getting-started.md#solid) `@xmob/core`, `@xmob/solid` et `@xmob/vite-plugin`. Gardez `vite-plugin-solid` dans la configuration Vite. Le plugin xmob active le suivi avant l’exécution des modules JSX.

## Où lire le nombre de fichiers {#keep-reads-inside-reactive-expressions}

```tsx
import { observable } from '@xmob/core';

export function FileCount() {
  const files = observable.array(['index.ts']);
  return <button onClick={() => files.push('test.ts')}>{files.length} files</button>;
}
```

Solid exécute le corps de `FileCount` une fois par instance du composant. Chaque bouton a son propre tableau. À l’ajout d’un fichier, l’expression JSX `files.length` est réévaluée.

Si vous déplacez la lecture dans `const total = files.length` avant le return, le bouton continuera d’afficher 1. Définissez plutôt `const total = () => files.length` et appelez `total()` dans le JSX pour lire la longueur actuelle.

La fonction `obs` est obsolète. Elle reste disponible pour assurer la compatibilité avec `mobx-solid`. Avec `xmob()`, lisez les champs observables directement dans le JSX ou utilisez [`createMemo`](#combine-solid-signals-with-xmob) pour mettre un résultat en cache. Sans le plugin, appelez `enableObservableTracking()` depuis `@xmob/solid` avant de créer les calculs réactifs.

## Filtrer un tableau xmob avec un signal Solid {#combine-solid-signals-with-xmob}

```tsx
import { observable } from '@xmob/core';
import { createMemo, createSignal } from 'solid-js';

export function FileSearch() {
  const files = observable.array(['index.ts', 'test.ts']);
  const [query, setQuery] = createSignal('');
  const matches = createMemo(() => files.filter((file) => file.includes(query())));

  return (
    <section>
      <input aria-label="Filter" onInput={(event) => setQuery(event.currentTarget.value)} />
      <button onClick={() => files.push('model.ts')}>Add model</button>
      <output>{matches().join(', ')}</output>
    </section>
  );
}
```

Saisissez `model` dans le filtre et cliquez sur **Add model**. Le fichier apparaît car `createMemo` suit à la fois `query()` et le tableau xmob. Faites les calculs qui lisent des signaux Solid dans un contexte réactif de Solid. Une réaction xmob seule ne s’abonne pas à ces signaux.

## Conserver ou recréer un modèle {#component-lifetime}

Un [modèle de composant](models.md) existe aussi longtemps que son propriétaire Solid. Modifier les props conserve l’instance. Pour repartir de zéro quand un identifiant change, entourez le composant de `<Show keyed when={id()}>` et passez une fonction comme enfant.

Une fonction imbriquée peut exécuter [`const model = inject.get(Model)`](models.md#inject-a-parent-model) une fois et lire les champs du modèle dans le JSX.

## Rattacher Solid au HTML produit sur le serveur {#hydrate-server-html}

Compilez l’entrée serveur avec Solid SSR et activez l’hydratation côté client. Fournissez les mêmes props initiales des deux côtés. Si le framework gère déjà l’hydratation, utilisez son code de démarrage habituel.

```tsx
import { component } from '@xmob/core';
import { hydrate, renderToString } from 'solid-js/web';

class Header {
  constructor(readonly props: { project: string }) {}
}

const Page = component(Header, (header) => <h1>{header.props.project}</h1>);

export function renderPage(project: string) {
  return renderToString(() => <Page project={project} />);
}

export function attachPage(container: HTMLElement, project: string) {
  return hydrate(() => <Page project={project} />, container);
}
```

Appelez `renderPage` sur le serveur. Dans le navigateur, appelez `attachPage` sur le conteneur de ce HTML. Gardez la fonction renvoyée et appelez-la quand vous retirez la racine. Les [abonnements du modèle](ssr.md) démarrent après le montage du composant côté client.

[Essayez la liste de fichiers](examples.md) ou ouvrez son [point d’entrée Solid](../examples/solid/main.tsx).
