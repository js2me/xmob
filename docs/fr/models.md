# Modèles de composants {#component-models}

Conservez l’état local dans le modèle du composant. Plusieurs composants peuvent [lire un store partagé directement dans le JSX](react.md). Le [plugin Vite](vite.md) charge l’adaptateur React ou Solid.

## Une instance par montage {#one-instance-per-mount}

Définissez `component(Model, view)` une seule fois au niveau du module. Le constructeur du modèle détermine les props acceptées par le composant. La fonction qui produit le JSX reçoit l’instance du modèle.

```tsx
import { component, makeAutoObservable } from '@xmob/core';

class Editor {
  draft = '';

  constructor(readonly props: { title: string }) {
    makeAutoObservable(this);
  }
}

export const Note = component(Editor, (editor) => (
  <label>
    {editor.props.title}
    <input
      value={editor.draft}
      onInput={(event) => {
        editor.draft = event.currentTarget.value;
      }}
    />
  </label>
));
```

Chaque `Note` monté a sa propre instance d’`Editor`. Une mise à jour des props conserve l’instance et les valeurs de ses champs.

- Pour voir les modifications ultérieures, lisez `editor.props.title` dans le JSX, un getter ou la fonction passée à `autorun`. Une chaîne copiée dans le constructeur garde sa valeur initiale.
- xmob suit les props au premier niveau. Il détecte le remplacement d’une prop. Pour qu’une modification à l’intérieur d’un objet imbriqué déclenche une mise à jour, cet objet doit lui-même être observable.

## Accéder au modèle parent avec inject.get {#inject-a-parent-model}

Avec [`xmob()` dans Vite](vite.md#tracking-jsx), `inject.get(Selection)` dans `Clear` renvoie le modèle du `Panel` le plus proche. Les composants intermédiaires n’ont pas besoin de props supplémentaires.

```tsx
import { component, inject, observable } from '@xmob/core';

class Selection {
  files = observable.set<string>();
}

function Clear() {
  const selection = inject.get(Selection);
  return (
    <button disabled={!selection.files.size} onClick={() => selection.files.clear()}>
      Clear selection
    </button>
  );
}

export const Panel = component(Selection, (selection) => (
  <section>
    <button onClick={() => selection.files.add('index.ts')}>Select index.ts</button>
    <output>{selection.files.size} selected</output>
    <Clear />
  </section>
));
```

Le démontage de `Clear` conserve l’instance de `Selection`. Récupérez le modèle pendant le rendu, car les gestionnaires d’événements s’exécutent hors du contexte d’injection.

Si un enfant a besoin de son propre état ou de ses propres abonnements, définissez-le avec `component`. Son modèle peut [résoudre ses dépendances à l’initialisation des champs](examples.md#file-review).

## Durée de vie d’une fabrique {#choose-a-factory-lifetime}

Une même fabrique peut recevoir des arguments différents à chaque appel. Créez des instances distinctes pour isoler les caches ou la configuration.

```ts
// images.ts
export class Images {
  constructor(
    private api: string,
    private size: number,
  ) {}

  avatar(id: string) {
    return `${this.api}/avatar/${encodeURIComponent(id)}?size=${this.size}`;
  }
}
```

### Une fabrique par composant {#one-factory-per-mount}

Chaque instance d’`Avatar` reçoit son propre `ImagesFactory`. À l’initialisation du champ, `inject.scoped` enregistre et résout la fabrique locale.

```tsx
import { component, computed, inject } from '@xmob/core';
import { Images } from './images';

class ImagesFactory {
  create(size: number) {
    return new Images('/api', size);
  }
}

type Props = { id: string; compact: boolean };

class Avatar {
  private factory = inject.scoped(ImagesFactory);

  constructor(readonly props: Props) {}

  @computed
  get images() {
    return this.factory.create(this.props.compact ? 64 : 128);
  }

  get url() {
    return this.images.avatar(this.props.id);
  }
}

export const Photo = component(Avatar, (avatar) => <img alt="Account" src={avatar.url} />);
```

Un enfant peut récupérer la fabrique avec `inject.get(ImagesFactory)` ou réutiliser le résultat du parent avec `inject.get(Avatar).images`.

Une modification de `props.id` n’invalide pas le [cache du getter](computed.md#when-the-cache-is-shared) `images`. Seule la prop `compact` intervient. [`keepAlive`](computed.md#keep-a-result-between-independent-reads) conserve le résultat et les abonnements entre deux lectures indépendantes.

React peut évaluer un getter plusieurs fois lors de l’hydratation. Évitez d’y créer des objets à libérer explicitement. Lancez les requêtes [là où vous pouvez les annuler](reactions.md#restart-work-when-inputs-change).

### Une fabrique partagée {#one-factory-per-root}

Une fabrique sans état peut servir toute l’application. Remplacez `inject.scoped(ImagesFactory)` par `inject.get(ImagesFactory)` dans `Avatar` pour que le fournisseur local ne masque pas le fournisseur partagé.

```ts
import { Injectable } from '@xmob/core';
import { Images } from './images';

@Injectable({ providedIn: 'root' })
class ImagesFactory {
  create(size: number) {
    return new Images('/api', size);
  }
}
```

Deux composants de premier niveau ont par défaut des injecteurs racines distincts. Pour partager une instance de `ImagesFactory`, passez `{ injector: root }` aux deux appels à `component` ou placez les composants sous un modèle commun.

## Injecteur parent et fournisseurs locaux {#component-options}

Dans [`component`](api/component.md#parameters-and-result), l’option explicite `injector` a priorité sur l’injecteur du composant parent. À chaque montage, xmob crée un injecteur enfant et y enregistre les `providers` locaux éventuellement fournis avant l’initialisation du modèle.

<<< ../../examples/models/app.tsx

Deux montages du même `App` ont chacun leur `Cart` et partagent une instance de `Session`. Démonter un `App` libère son `Cart`. Appelez `destroy()` à la fermeture de l’application pour libérer `root` et `Session`.

`createApp('/api')` et `createApp('/test')` créent deux injecteurs racines indépendants. Chacun a sa propre valeur de `API_URL` et sa propre instance de `Session`. Pour le [SSR](ssr.md#per-request-state), créez une racine par requête.

## Quand démarrer et arrêter les abonnements {#startup-and-cleanup}

React et Solid peuvent créer des modèles pendant le rendu. Prévoyez que le constructeur puisse s’exécuter plusieurs fois sans dommage. Les abonnements qu’il définit démarrent au montage du composant dans le navigateur. Pour les autres API du navigateur, implémentez `onMount(signal)` et renvoyez une fonction de nettoyage.

Changer une prop conserve le modèle. Si une ressource en dépend, utilisez [`autorun` avec nettoyage](reactions.md#restart-work-when-inputs-change) pour relancer seulement l’opération concernée.

Le [guide du rendu serveur](ssr.md) décrit les minuteurs et les appels à `fetch` gérés par xmob. Vous pouvez aussi [tester le modèle](testing.md) sans produire de JSX.
