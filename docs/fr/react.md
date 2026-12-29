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

Une valeur observable lue pendant le rendu peut déclencher un nouveau rendu même si les props restent identiques. Une lecture dans un gestionnaire d’événement ne crée pas d’abonnement.

Dans le navigateur, toutes les instances de `NextFile` partagent le store défini au niveau du module. En SSR, [créez un store par requête](ssr.md#per-request-state).

## Durée de vie du modèle et clé du composant {#keep-local-state}

Un store créé dans le corps du composant est recréé à chaque rendu. Définissez un [modèle de composant](models.md) au niveau du module pour conserver l’état local entre les rendus.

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

Une modification de `key` remonte `Editor` avec une nouvelle instance de `Draft`. Si seules les props changent, React met à jour l’objet de props existant avant l’affichage. Fast Refresh peut aussi remplacer le modèle.

Un enfant peut obtenir l’instance de `Draft` la plus proche avec [`inject.get(Draft)`](models.md#inject-a-parent-model). La lecture de `draft.text.get()` dans le JSX abonne cet enfant aux changements.

## Quand envelopper une fonction dans observer {#explicit-tracking}

Le plugin Vite repère les composants grâce au JSX. Comme `FileCount` renvoie une chaîne, indiquez explicitement qu’il faut le suivre avec [`observer`](api/observer.md).

```tsx
import { observable, observer } from '@xmob/core';

const count = observable.box(0);
export const FileCount = observer(() => String(count.get()));
```

Le plugin reconnaît les composants JSX synchrones classiques, y compris ceux enveloppés dans `memo` ou `forwardRef`. Si un widget appelle votre fonction de rendu plus tard, placez la partie réactive dans son propre composant suivi.

## Strict Mode et rendu côté serveur {#strict-mode-and-server-rendering}

React peut commencer un rendu, l’abandonner et recommencer. Le constructeur du modèle peut s’exécuter à chaque tentative. Ses abonnements démarrent seulement quand React valide le rendu. Réservez les opérations propres au navigateur à [`onMount` ou aux appels du constructeur gérés par le plugin](ssr.md#choose-when-code-runs).

[Exemple interactif](examples.md) · [Point d’entrée React](../examples/react/main.tsx)

[Comparez MobX 7 et xmob sur 10 000 lignes modifiables](examples.md#react-table).
