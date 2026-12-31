# component

`component(Model, view)` définit un composant React ou Solid. Appelez la fonction une fois au niveau du module. Chaque instance montée reçoit son propre modèle et son propre [injecteur](create-injector.md).

```tsx
import { component, observable } from '@xmob/core';

class Counter {
  count = observable.box(0);

  constructor(readonly props: { label: string }) {}
}

export const Button = component(Counter, ({ props, count }) => (
  <button onClick={() => count.set(count.get() + 1)}>
    {props.label} {count.get()}
  </button>
));
```

Activez [`xmob()` dans Vite](/fr/vite.md). Modifier les props conserve l’instance du modèle. Un nouveau montage crée une nouvelle instance.

## Comment le modèle et la vue reçoivent les données {#parameters-and-result}

- `Model: ModelType<P, M>` est une classe. Son constructeur reçoit un objet de props que xmob met à jour sur place. Lisez une prop dans le JSX ou dans un [getter calculé](computed.md) pour suivre les modifications de cette propriété de premier niveau.
- `view(model)` reçoit l’instance de `M`. Le composant accepte les mêmes props `P` que le constructeur et affiche ce que renvoie `view`.
- Le troisième argument facultatif, `ComponentOptions<P>`, accepte `injector` (injecteur parent), `providers` (fournisseurs locaux enregistrés avant l’initialisation du modèle) et `fallback` (contenu temporaire avant le montage). Voir la [configuration de la portée du modèle](/fr/models.md#component-options).

## Contenu provisoire avant le montage dans le navigateur {#fallback}

Par défaut, le constructeur du modèle s’exécute aussi sur le serveur. S’il accède à `window`, passez `{ fallback: Loader }`. React et Solid affichent `Loader` sur le serveur et pendant l’hydratation, puis créent le modèle après le montage dans le navigateur.

<<< ../../../examples/models/viewport.tsx

Avec `<Viewport id={42} />`, `Loader` reçoit `id={42}`. TypeScript déduit les props du constructeur de `ViewportModel`. Le framework démonte le contenu provisoire quand la vue le remplace.

Les deux frameworks acceptent `fallback: () => <Loader id={0} />`, une chaîne de caractères ou `null` pour un affichage vide. React accepte aussi un élément JSX tel que `fallback: <Loader id={0} />`.

## Montage et démontage {#lifetime}

Un enfant peut [demander le modèle parent par sa classe](/fr/models.md#inject-a-parent-model). Après le montage, xmob appelle le hook facultatif `onMount(signal)` (`OnMount`). Renvoyez une fonction de nettoyage ou une promesse qui fournit cette fonction. Au démontage, xmob annule le signal et détruit l’injecteur du modèle. Voir [quand le code s’exécute en SSR](/fr/ssr.md#choose-when-code-runs).

## API associées {#related-apis}

Sans la transformation Vite, `component` déclenche l’erreur [xmob 1](/fr/errors/1.md). Pour exécuter un modèle sans JSX, appelez [`createModel`](create-model.md). Pour suivre les lectures dans un composant React existant, utilisez [`observer`](observer.md).
