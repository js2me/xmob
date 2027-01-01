# Stores observables {#observable-stores}

Un store contient les données de votre application. Rendez-le [observable](api/observable.md) pour que xmob repère les composants et les réactions qui dépendent de chaque champ. Tous les exemples de cette page fonctionnent en TypeScript sans framework.

## Suivre les modifications d’un objet {#start-with-a-plain-object}

```ts
import { autorun, observable } from '@xmob/core';

const review = observable({
  owner: { name: 'Ada' },
  files: ['index.ts'],
  done: 0,
});

const stop = autorun(() => {
  console.log(review.owner.name, review.done, review.files.length);
});

review.done++;
review.owner.name = 'Lin';
review.files.push('test.ts');
stop();
```

`autorun` affiche d’abord `Ada 0 1`. Chaque modification produit une nouvelle ligne, dans l’ordre `Ada 1 1`, `Lin 1 1` puis `Lin 1 2`. L’appel à `stop()` arrête la réaction.

Utilisez l’objet renvoyé par `observable`. xmob ne voit pas les écritures effectuées sur l’objet d’origine. Par défaut, il rend aussi observables les objets simples, tableaux, Map et Set imbriqués.

Pour une valeur isolée, utilisez [`observable.box`](api/observable-box.md). Après `const count = observable.box(0)`, la méthode `count.get()` renvoie `0`. Pour modifier la valeur, appelez `count.set(1)`.

Une boîte rend aussi les objets et les collections observables par défaut. Si seule l’arrivée d’une nouvelle réponse vous intéresse, `{ deep: false }` garde l’objet intact et suit ses remplacements.

```ts
import { observable } from '@xmob/core';

const response = { name: 'Ada' };
const user = observable.box(response, { deep: false });
console.log(user.get() === response); // true
user.set({ name: 'Lin' }); // replacing the reference notifies observers
```

## Un store avec des méthodes et des getters {#give-a-class-behavior}

[`makeAutoObservable`](api/make-auto-observable.md) transforme les getters en valeurs calculées. Le getter `remaining` renvoie les fichiers à vérifier. Vous évitez ainsi de maintenir une liste distincte.

```ts
import { makeAutoObservable } from '@xmob/core';

class Review {
  files = ['index.ts', 'test.ts'];
  reviewed = new Set<string>();

  constructor() {
    makeAutoObservable(this, {}, { autoBind: true });
  }

  get remaining() {
    return this.files.filter((file) => !this.reviewed.has(file));
  }

  mark(file: string) {
    this.reviewed.add(file);
  }
}

const review = new Review();
const mark = review.mark;
mark('index.ts');
console.log(review.remaining); // ['test.ts']
```

Avec `autoBind: true`, les appels à `mark('index.ts')` et à `review.mark('index.ts')` sont équivalents. Dans les deux cas, `this` désigne `review`. Une fonction fléchée dans un champ conserve aussi `this`. Consultez [le choix des annotations pour les méthodes, getters et générateurs](api/make-auto-observable.md#inference).

Initialisez les champs avant d’appeler `makeAutoObservable`. Faites cet appel avant `Object.preventExtensions`, `Object.seal` ou `Object.freeze`, car xmob ajoute une propriété non énumérable dont la clé est un symbole. Une instance imbriquée d’une autre classe reste intacte et peut configurer son propre suivi.

## Quels changements suivre ? {#choose-what-to-observe}

Avec [`makeObservable`](api/make-observable.md), précisez les champs à suivre et la profondeur du suivi. Si les réglages par défaut vous conviennent en général, passez seulement les exceptions à `makeAutoObservable`.

```ts
import { action, computed, makeObservable, observable } from '@xmob/core';

class Queue {
  items: string[] = [];
  client: AbortController | null = null;

  constructor() {
    makeObservable(this, {
      items: observable.shallow,
      client: observable.ref,
      empty: computed,
      enqueue: action.bound,
    });
  }

  get empty() {
    return this.items.length === 0;
  }

  enqueue(file: string) {
    this.items.push(file);
  }
}
```

Ici, xmob suit les modifications de la liste `items` et le remplacement de `client`. Le getter `empty` indique si la file est vide. Grâce à `action.bound`, la méthode `enqueue` conserve `this`.

| Annotation                        | Ce que xmob suit                                                                                                |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `observable` ou `observable.deep` | Le remplacement du champ et les changements des valeurs imbriquées qui ont été lues                             |
| `observable.ref`                  | Le remplacement du champ. L’objet conserve son identité.                                                        |
| `observable.shallow`              | Le remplacement de la collection et les changements de son contenu. Les éléments ordinaires restent tels quels. |
| `observable.struct`               | L’affectation d’un instantané dont le contenu diffère. Gardez le précédent intact.                              |
| `false`                           | Aucun suivi pour ce membre                                                                                      |

La conversion en profondeur suppose des données sans cycle. Utilisez `observable.ref` pour un client fourni par une autre bibliothèque ou pour des données contenant des références circulaires.

Pour les clés dynamiques, utilisez [un objet ou une Map observable](collections.md). [`extendObservable`](api/extend-observable.md) ajoute des champs à une instance existante et la renvoie. Une clé déjà observable provoque [xmob 6](errors/6.md).

## Décorateurs standard {#standard-decorators}

À partir de TypeScript 5.5, désactivez `experimentalDecorators` pour utiliser les décorateurs standard. Vous pouvez alors annoter chaque champ ou méthode là où vous le déclarez et omettre l’appel dans le constructeur.

```ts
import { actionBound, computed, observable } from '@xmob/core';

class Counter {
  @observable accessor count = 0;

  @computed get doubled() {
    return this.count * 2;
  }

  @actionBound increment() {
    this.count++;
  }
}
```

La table d’annotations accepte aussi `observableRef`, `observableShallow`, `observableDeep`, `observableStruct`, `computedStruct`, `actionBound` et `flowBound`. Le [plugin Vite](vite.md) traite les décorateurs standard avant que React ou Solid ne lise le fichier.
