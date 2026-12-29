# Modèles de composants {#component-models}

Conservez l’état local dans le modèle du composant. Plusieurs composants peuvent [lire un store partagé directement dans le JSX](react.md). Le [plugin Vite](vite.md) charge l’adaptateur React ou Solid.

## Une instance par montage {#one-instance-per-mount}

Définissez `component(Model, view, options?)` une seule fois au niveau du module. Le constructeur du modèle détermine les props acceptées par le composant. La fonction qui produit le JSX reçoit l’instance du modèle.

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

Un fournisseur déclaré dans `Avatar.providers` rend l’instance locale d’`ImagesFactory` disponible avant l’initialisation des champs du modèle.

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
  static providers = [ImagesFactory];

  private factory = inject.get(ImagesFactory);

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

Une fabrique sans état peut servir toute l’application. Retirez `static providers` de `Avatar` pour que le fournisseur local ne masque pas le fournisseur partagé.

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

Les modèles qui ont le même injecteur racine partagent la fabrique. Deux composants de premier niveau ont généralement des racines distinctes. Pour en partager une, passez le même `injector` aux deux ou placez-les sous un modèle commun. Un fournisseur local est prioritaire dans sa branche. Sur le serveur, [créez une racine par requête](ssr.md#per-request-state).

## Options du composant {#component-options}

| Option      | Valeur à fournir                                                                                                                                                                   |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `providers` | Des [fournisseurs](di.md#register-providers) supplémentaires. À jeton égal, ils remplacent l’enregistrement statique du modèle.                                                    |
| `injector`  | Un injecteur parent existant, par exemple celui de la requête ou du module. Celui qui l’a créé reste responsable de sa destruction.                                                |
| `fallback`  | Dans React, le contenu à afficher en attendant de pouvoir créer côté client un modèle qui dépend du navigateur. Omettez cette option pour rendre tout le composant sur le serveur. |

## Quand démarrer et arrêter les abonnements {#startup-and-cleanup}

React et Solid peuvent créer des modèles pendant le rendu. Prévoyez que le constructeur puisse s’exécuter plusieurs fois sans dommage. Les abonnements qu’il définit démarrent au montage du composant dans le navigateur. Pour les autres API du navigateur, implémentez `onMount(signal)` et renvoyez une fonction de nettoyage.

Changer une prop conserve le modèle. Si une ressource en dépend, utilisez [`autorun` avec nettoyage](reactions.md#restart-work-when-inputs-change) pour relancer seulement l’opération concernée.

Le [guide du rendu serveur](ssr.md) décrit les minuteurs et les appels à `fetch` gérés par xmob. Vous pouvez aussi [tester le modèle](testing.md) sans produire de JSX.
