# React

Pour React 18 ou 19, [installez](getting-started.md#react) `@xmob/core` et `@xmob/react` dans l’application et ajoutez `@xmob/vite-plugin` à Vite. Dans votre code, importez depuis `@xmob/core`. Le plugin ajoute les imports de l’adaptateur React à la compilation du JSX.

## Un bouton qui affiche le fichier suivant {#read-a-store-during-render}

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

Au rendu, `NextFile` lit la longueur de la liste et son premier élément. Le plugin suit ces deux lectures. Cliquez pour retirer `index.ts`. Le bouton affiche alors `test.ts`. Un deuxième clic le désactive et affiche **All done**.

Le store est défini au niveau du module. Dans le navigateur, deux boutons partagent donc la même liste. Sur le serveur, [créez un store par requête](ssr.md#per-request-state) pour les données propres à chaque utilisateur.

## Quand effacer le brouillon ? {#keep-local-state}

Un store créé directement dans la fonction React repart de zéro à chaque rendu. Pour conserver le brouillon entre les rendus de l’éditeur, définissez un [modèle de composant](models.md) en dehors de la fonction.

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

Avec `key={file}`, ouvrir un autre fichier monte un nouvel éditeur avec un brouillon vide. Retirez `key` pour garder le texte quand `file` change. React met à jour l’objet de props existant du modèle avant l’affichage dans le navigateur. Un remontage ou Fast Refresh peut toutefois remplacer le modèle.

Un enfant comme un compteur de caractères peut récupérer l’éditeur courant avec [`inject(Draft)`](models.md#inject-a-parent-model). Lisez `draft.text.get()` dans son JSX et React actualisera le compteur pendant la saisie.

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

[Essayez la liste de fichiers](examples.md) ou consultez son [point d’entrée React](../examples/react/main.tsx).

[Comparez MobX 7 et xmob sur 10 000 lignes modifiables](examples.md#react-table).
