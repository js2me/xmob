# Modèles de composants {#component-models}

Dans une application de notes, plusieurs éditeurs peuvent être ouverts en même temps. Chacun a son propre brouillon, mais tous peuvent lire le même profil. Gardez le brouillon dans un modèle de composant. Pour le profil commun, vous pouvez [lire un store directement dans le JSX](react.md). React et Solid utilisent le [plugin Vite](vite.md) pour charger leurs adaptateurs.

## Un brouillon par éditeur {#one-instance-per-mount}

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

Affichez deux fois `<Note title="Review" />`. Saisissez du texte dans le premier éditeur. Le second reste vide. Si le parent modifie le titre du premier éditeur, le libellé change et le brouillon reste intact.

- Pour voir les modifications ultérieures, lisez `editor.props.title` dans le JSX, un getter ou la fonction passée à `autorun`. Une chaîne copiée dans le constructeur garde sa valeur initiale.
- xmob suit les props au premier niveau. Il détecte le remplacement d’une prop. Pour qu’une modification à l’intérieur d’un objet imbriqué déclenche une mise à jour, cet objet doit lui-même être observable.
- Le parent fournit `title`. L’éditeur possède `draft`, donc la saisie met à jour un champ du modèle.

## Accéder au modèle parent avec inject.get {#inject-a-parent-model}

Si la page contient deux panneaux, quelle sélection le bouton **Clear selection** doit-il effacer ? Chaque `Panel` enregistre son modèle sous la classe `Selection`. Une fois [`xmob()` activé dans Vite](vite.md#tracking-jsx), la fonction imbriquée `Clear` peut appeler `inject.get(Selection)` pour récupérer le modèle du panneau le plus proche.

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

`Clear` utilise l’injecteur du panneau avec ses fournisseurs et ses jetons. Masquer le bouton conserve la sélection. Récupérez le modèle au rendu, lisez ses champs dans le JSX et réutilisez le même objet dans le gestionnaire de clic.

Si l’enfant a besoin de son propre état ou d’un nettoyage, définissez-le avec `component`. Dans son modèle, vous pouvez écrire `selection = inject.get(Selection)` directement à l’initialisation d’un champ. Dans [l’exemple de revue des fichiers](examples.md#file-review), le compteur lit le modèle parent et chaque ligne utilise le service de la liste.

## Faut-il partager la fabrique entre composants ? {#choose-a-factory-lifetime}

L’URL d’un avatar dépend de l’identifiant du compte et de la taille de l’image. La classe `Images` construit l’URL. Une fabrique `ImagesFactory` crée une instance de `Images` pour la taille demandée. Le modèle utilise toujours `inject.get(ImagesFactory)` pour obtenir la fabrique. Son lieu d’enregistrement détermine si deux avatars partagent la même instance.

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

### Une fabrique par avatar {#one-factory-per-mount}

Ajoutez `ImagesFactory` à `Avatar.providers`. Avant l’initialisation des champs du modèle, chaque `Photo` reçoit un injecteur avec cet enregistrement. Le premier appel à `inject.get(ImagesFactory)` crée la fabrique.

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

Un enfant peut utiliser `inject.get(ImagesFactory)` pour créer des images de toute taille. Pour réutiliser la taille actuelle de l’avatar, écrivez `const avatar = inject.get(Avatar)` et lisez `avatar.images` dans le JSX.

Modifier `id` change l’URL. Modifier `compact` crée une nouvelle instance de `Images` à la lecture suivante. Jusque-là, les lectures dans une action ou [tant que le getter a des abonnés](computed.md#when-the-cache-is-shared) réutilisent l’instance en cache. Pour la garder entre deux lectures indépendantes, [`@computed({ keepAlive: true })`](computed.md#keep-a-result-between-independent-reads) maintient aussi les abonnements aux entrées.

L’injecteur gère la fabrique. Elle peut survivre à plusieurs objets `Images`. React peut appeler `create()` pendant l’hydratation, puis à nouveau en s’abonnant au getter. Faites en sorte que `create()` renvoie des objets sans nettoyage explicite. Lancez les requêtes [là où vous pouvez les annuler](reactions.md#restart-work-when-inputs-change).

### Une fabrique partagée {#one-factory-per-root}

Retirez `static providers` de `Avatar` et ajoutez `@Injectable({ providedIn: 'root' })` à la fabrique. Gardez les champs, les getters et le JSX tels quels.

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
