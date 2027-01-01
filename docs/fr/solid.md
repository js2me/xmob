# Solid

Pour Solid 1.9, [installez](getting-started.md#solid) `@xmob/core`, `@xmob/solid` et `@xmob/vite-plugin`. Gardez `vite-plugin-solid` dans la configuration Vite. Le plugin xmob active le suivi avant l’exécution des modules JSX.

## Lire des valeurs observables dans le JSX {#keep-reads-inside-reactive-expressions}

```tsx
import { observable } from '@xmob/core';

export function FileCount() {
  const files = observable.array(['index.ts']);
  return <button onClick={() => files.push('test.ts')}>{files.length} files</button>;
}
```

Chaque instance de `FileCount` possède son propre tableau `files`. Au premier clic, le bouton ajoute `test.ts` et le compteur passe de 1 à 2. Solid actualise les expressions JSX qui lisent le tableau.

Solid exécute le corps du composant une fois au montage. Si vous y écrivez `const total = files.length`, `total` garde sa valeur initiale. Lisez `files.length` directement dans le JSX ou déclarez `const total = () => files.length` et appelez `total()` dans le JSX.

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

Saisissez `model` dans le champ de recherche. La liste est vide. Cliquez sur **Add model** pour ajouter `model.ts`. Le calcul `matches` dépend du signal `query` et du tableau `files`. Il affiche donc le nouveau fichier sans que vous ayez à modifier le filtre.

Faites les calculs qui lisent des signaux Solid dans un contexte réactif de Solid. Une réaction xmob seule ne s’abonne pas à ces signaux.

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

Appelez `renderPage(project)` sur le serveur. Dans le navigateur, passez à `attachPage(container, project)` le conteneur du HTML reçu et le même nom de projet. Les [abonnements du modèle](ssr.md) démarrent après le montage dans le navigateur. Gardez la fonction renvoyée par `attachPage` et appelez-la quand vous retirez la racine.

[Exemple interactif](examples.md) · [Point d’entrée Solid](../examples/solid/main.tsx)
