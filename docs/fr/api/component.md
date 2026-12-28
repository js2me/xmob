# component

`component(Model, view, options?)` définit un composant React ou Solid. Appelez la fonction une fois au niveau du module. Chaque instance montée reçoit son propre modèle et son propre [injecteur](create-injector.md).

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

Configurez [`xmob()` dans Vite](/fr/vite.md) et affichez `<Button label="Votes" />`. Cliquez deux fois, puis changez le libellé. Le compteur reste à deux. Montez un deuxième bouton et son compteur démarre à zéro.

## Comment le modèle et la vue reçoivent les données {#parameters-and-result}

- `Model: ModelType<P, M>` est une classe. Son constructeur reçoit un objet de props que xmob met à jour sur place. Lisez une prop dans le JSX ou dans un [getter calculé](computed.md) pour suivre les modifications de cette propriété de premier niveau.
- `view(model)` reçoit l’instance de `M`. Le composant accepte les mêmes props `P` que le constructeur et affiche ce que renvoie `view`.
- Utilisez `options: ComponentOptions` pour fournir des services ou modifier le montage du composant.

| Option      | Comportement                                                                                                                                    |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `providers` | Enregistre les fournisseurs locaux après `Model.providers`. Pour chaque jeton, le dernier enregistrement avant la première recherche l’emporte. |
| `injector`  | Utilise l’injecteur parent fourni. Vous décidez quand le détruire.                                                                              |
| `fallback`  | Dans React, affiche un contenu provisoire et attend le montage côté client pour construire le modèle.                                           |

## Montage et démontage {#lifetime}

Un enfant peut [demander le modèle parent par sa classe](/fr/models.md#inject-a-parent-model). Après le montage, xmob appelle le hook facultatif `onMount(signal)` (`OnMount`). Renvoyez une fonction de nettoyage ou une promesse qui fournit cette fonction. Au démontage, xmob annule le signal et détruit l’injecteur du modèle. Voir [quand le code s’exécute en SSR](/fr/ssr.md#choose-when-code-runs).

## API associées {#related-apis}

Sans la transformation Vite, `component` déclenche l’erreur [xmob 1](/fr/errors/1.md). Pour exécuter un modèle sans JSX, appelez [`createModel`](create-model.md). Pour suivre les lectures dans un composant React existant, utilisez [`observer`](observer.md).
