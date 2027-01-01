# makeAutoObservable

`makeAutoObservable(target, overrides?, options?)` active le suivi sur un objet existant et renvoie ce même objet. Appelez la fonction une fois les champs initialisés.

```ts
import { makeAutoObservable } from '@xmob/core';

class Cart {
  items: string[] = [];
  client = new AbortController();

  constructor() {
    makeAutoObservable(this, { client: false }, { autoBind: true });
  }

  get count() {
    return this.items.length;
  }

  add(name: string) {
    this.items.push(name);
  }
}

const cart = new Cart();
const add = cart.add;
add('Tea');
console.log(cart.count); // 1
```

L’option `client: false` exclut le champ `client` du suivi. Grâce à `autoBind: true`, `this` désigne toujours `cart` quand vous appelez `add('Tea')`.

## Traitement des membres de l’objet {#inference}

xmob examine les propriétés propres de l’objet, puis remonte la chaîne des prototypes.

| Membre                            | Traitement par xmob                                                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Champ de données                  | Rend le champ [observable](observable.md), y compris les données imbriquées par défaut.                                              |
| Getter                            | Crée une [valeur calculée](computed.md). Le setter associé, s’il existe, s’exécute comme une action.                                 |
| Méthode ou champ de type fonction | Continue de suivre les lectures si l’appel provient d’une fonction suivie. Sinon, exécute la fonction comme une [action](action.md). |
| Générateur synchrone              | L’enveloppe dans un [flow](flow.md) qui renvoie une promesse annulable.                                                              |

Si un getter calculé appelle une méthode détectée par xmob, il dépend aussi des champs que lit la méthode. Pour exclure ces lectures, annotez explicitement la méthode avec `action`.

Par défaut, xmob suit le remplacement des fonctions stockées dans des champs. Si vous remplacez `row.render`, un `autorun` qui appelle `row.render()` se relance et suit les champs que lit la nouvelle fonction. Avec `autoBind: true`, seule la fonction initiale est liée à l’instance.

## Modifier les réglages par défaut {#overrides-and-options}

- Dans `overrides`, indiquez seulement les exceptions sous forme de [`AnnotationsMap<T>`](make-observable.md#annotations). Utilisez `false` pour ignorer un membre ou `observable.ref` pour suivre les remplacements tout en conservant la référence d’origine.
- Dans `options` ([`CreateObservableOptions`](observable.md#options)), choisissez `autoBind: true` pour conserver `this` dans les fonctions de rappel. Avec `deep: false`, les champs détectés automatiquement gardent les valeurs affectées sans les convertir.

Appelez `makeAutoObservable` tant que l’objet est extensible, avant `Object.seal` ou `Object.freeze`. Pour choisir vous-même chaque annotation, utilisez [`makeObservable`](make-observable.md). Si vous comptez ajouter et supprimer des clés, commencez avec [`observable.object`](observable.md#observable-object).
