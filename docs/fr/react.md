# React

Pour React 18 ou 19, [installez](getting-started.md#react) `@xmob/core` et `@xmob/react` dans l’application et ajoutez `@xmob/vite-plugin` à Vite. Dans votre code, importez depuis `@xmob/core`. Le plugin ajoute les imports de l’adaptateur React à la compilation du JSX.

## Suivre les lectures pendant le rendu {#read-a-store-during-render}

```tsx
import { observable } from '@xmob/core';

const review = observable({ files: ['index.ts', 'test.ts'] });

export function NextFile() {
  return (
    <button disabled={!review.files.length} onClick={() => review.files.shift()}>
      {review.files[0] ?? 'All done'}
    </button>
  );
}
```

Le bouton affiche d’abord `index.ts`. Cliquez dessus. `shift()` retire ce fichier de la liste et le libellé devient `test.ts`. Après le deuxième clic, le bouton affiche `All done` et se désactive.

Comme `NextFile` lit `review.files[0]` et `review.files.length` pendant le rendu, le composant se met à jour quand le tableau change, même si les props restent identiques. Une lecture dans un gestionnaire d’événement ne crée pas d’abonnement.

Dans le navigateur, toutes les instances de `NextFile` partagent le store défini au niveau du module. En SSR, [créez un store par requête](ssr.md#per-request-state).

## Durée de vie du modèle et clé du composant {#keep-local-state}

Un store créé dans le corps du composant est recréé à chaque rendu. Pour conserver l’état local, déclarez un [modèle de composant](models.md) avec `component` au niveau du module.

```tsx
import { component, observable } from '@xmob/core';

class Draft {
  text = observable.box('');
  constructor(readonly props: { file: string }) {}
}

const Editor = component(Draft, (draft) => (
  <label>
    {draft.props.file}
    <input value={draft.text.get()} onChange={(e) => draft.text.set(e.currentTarget.value)} />
  </label>
));

export function Review({ file }: { file: string }) {
  return <Editor key={file} file={file} />;
}
```

Tant que `key` reste identique, `Editor` conserve l’instance de `Draft` et le texte saisi quand les props changent. L’adaptateur xmob met à jour les champs du même objet `draft.props` avant le prochain affichage.

Ici, `key` est le nom du fichier. Si vous sélectionnez un autre fichier, React remonte `Editor` avec un brouillon vide. En développement, Fast Refresh peut aussi remplacer le modèle.

Un enfant peut obtenir l’instance de `Draft` la plus proche avec [`inject.get(Draft)`](models.md#inject-a-parent-model). La lecture de `draft.text.get()` dans le JSX abonne cet enfant aux changements.

## Quand envelopper une fonction dans observer {#explicit-tracking}

Le plugin Vite repère les composants grâce au JSX. Comme `FileCount` renvoie une chaîne, indiquez explicitement qu’il faut le suivre avec [`observer`](api/observer.md).

```tsx
import { observable, observer } from '@xmob/core';

const count = observable.box(0);
export const FileCount = observer(() => String(count.get()));
```

Quand `count` change, `FileCount` affiche la nouvelle valeur.

Le plugin reconnaît les composants JSX synchrones classiques, y compris ceux enveloppés dans `memo` ou `forwardRef`. Si un widget appelle votre fonction de rendu plus tard, placez la partie réactive dans son propre composant suivi.

## Strict Mode et rendu côté serveur {#strict-mode-and-server-rendering}

React peut commencer un rendu, l’abandonner et recommencer. Le constructeur du modèle peut s’exécuter à chaque tentative. Ses abonnements démarrent uniquement quand React valide le rendu. Pour les opérations propres au navigateur, utilisez [`onMount`](api/component.md#lifetime) ou les [appels du constructeur gérés par le plugin](ssr.md#automatic-requests-and-timers).

[Exemple interactif](examples.md) · [Point d’entrée React](../examples/react/main.tsx)

[Comparez MobX 7 et xmob sur 10 000 lignes modifiables](examples.md#react-table).
