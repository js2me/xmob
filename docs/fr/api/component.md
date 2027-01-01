# component

`component(Model, view, options?)` renvoie un composant React ou Solid. À chaque montage, xmob crée un modèle et un [injecteur](create-injector.md) propres au composant. Au démontage, xmob [arrête automatiquement les abonnements et libère les services locaux](/fr/di.md#release-services).

Activez [`xmob()` dans Vite](/fr/vite.md) et déclarez le composant une seule fois au niveau du module.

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

Chaque bouton `Button` a son propre compteur. Si `label` change, le texte du bouton s’actualise et `count` conserve sa valeur. Au prochain montage, le compteur repart de zéro.

## Comment le modèle et le composant reçoivent les données {#parameters-and-result}

- `Model` est une classe de type `ModelType<P, M>`. Son constructeur reçoit un objet de props de type `P`. Quand le parent transmet de nouvelles props, xmob met à jour les champs de ce même objet.
- `view(model)` reçoit l’instance du modèle de type `M` et renvoie le contenu du composant. Le composant accepte les mêmes props `P` que le constructeur.
- Dans le troisième argument de type `ComponentOptions<P>`, [définissez l’injecteur parent et les fournisseurs locaux](/fr/models.md#component-options) avec `injector` et `providers`. Utilisez `fallback` pour indiquer quoi afficher avant le montage.

Lisez les props dans le JSX ou dans un [getter calculé](computed.md). xmob suit le remplacement de chaque prop. Pour suivre les changements à l’intérieur d’un objet passé en prop, rendez cet objet observable.

Un composant enfant peut [récupérer le modèle du parent à partir de sa classe](/fr/models.md#inject-a-parent-model).

## Contenu affiché avant le montage dans le navigateur {#fallback}

Par défaut, xmob crée aussi le modèle sur le serveur. Si le modèle a besoin de `window`, passez `{ fallback: Loader }`. React et Solid affichent `Loader` sur le serveur et pendant l’hydratation, puis créent le modèle après le montage dans le navigateur.

<<< ../../../examples/models/viewport.tsx

Dans `<Viewport id={42} />`, `Loader` reçoit le même `id` et affiche `#42…`. Après le montage, `Viewport` affiche à sa place le numéro et la largeur de la fenêtre en pixels. TypeScript déduit le type des props du constructeur de `ViewportModel`.

Les deux frameworks acceptent une chaîne ou une fonction dans `fallback`, par exemple `fallback: () => <Loader id={0} />`. Pour ne rien afficher, indiquez `fallback: null`. React accepte également du JSX tel que `fallback: <Loader id={0} />`.

## Méthode onMount du modèle {#lifetime}

Ajoutez une méthode `onMount` au modèle pour lancer un minuteur, ouvrir une connexion ou écouter un événement du navigateur. xmob l’appelle une seule fois, au montage du composant. Les changements de props ne la relancent pas. xmob ne l’appelle ni sur le serveur ni en cas d’annulation du rendu.

Dans cet exemple, `onMount` lance un minuteur qui incrémente le compteur chaque seconde. Au démontage, xmob appelle la fonction renvoyée par `onMount` pour arrêter le minuteur.

```tsx
import { component, observable, type OnMount } from '@xmob/core';

class Timer implements OnMount {
  ticks = observable.box(0);

  onMount() {
    const id = setInterval(() => this.ticks.set(this.ticks.get() + 1), 1000);
    return () => clearInterval(id);
  }
}

export const TickCount = component(Timer, (timer) => <output>{timer.ticks.get()}</output>);
```

L’interface `OnMount` de `@xmob/core` permet à TypeScript de vérifier la signature de la méthode. La déclaration `implements OnMount` est facultative.

```ts
interface OnMount {
  onMount(signal: AbortSignal): void | (() => void) | Promise<void | (() => void)>;
}
```

- **Argument.** xmob transmet à la méthode le signal d’annulation de l’injecteur du modèle. Au démontage, xmob émet ce signal avant d’appeler la fonction de nettoyage. Passez `signal` à `fetch` ou à [`addEventListener`](/fr/ssr.md#custom-startup-with-onmount). Si vous n’en avez pas besoin, déclarez `onMount()` comme dans l’exemple du minuteur.
- **Valeur de retour.** Renvoyez une fonction de nettoyage ou ne renvoyez rien. Une méthode asynchrone peut renvoyer une promesse qui produit le même résultat. Si le composant est déjà démonté, xmob appelle la fonction dès qu’il la reçoit.
- **Dépendances.** Récupérez les services avec [`inject.get`](inject.md#injection-context) avant le premier `await`. Après `await`, vérifiez `signal.aborted` avant de modifier le modèle.

Pour un modèle créé sans composant avec [`createModel`](create-model.md#parameters), xmob appelle `onMount` immédiatement par défaut. L’option `deferred: true` reporte cet appel jusqu’à [l’activation du modèle](/fr/testing.md#test-preparation-and-activation).

## Autres façons de lancer un modèle ou un composant {#related-apis}

Si le plugin Vite n’a pas traité l’import, `component` déclenche l’erreur [xmob 1](/fr/errors/1.md). Pour lancer un modèle sans JSX, utilisez [`createModel`](create-model.md). Pour suivre les changements dans un composant React existant, enveloppez-le dans [`observer`](observer.md).
