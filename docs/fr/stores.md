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

`autorun` affiche d’abord `Ada 0 1`. Chacune des trois lignes suivantes modifie une donnée qu’il a lue. Il affiche donc `Ada 1 1`, puis `Lin 1 1` et enfin `Lin 1 2`. Après `stop()`, il n’affiche plus rien.

Utilisez l’objet renvoyé par `observable`. xmob ne voit pas les écritures effectuées sur l’objet d’origine. Par défaut, il rend aussi observables les objets simples, tableaux, Map et Set imbriqués.

Vous pouvez affecter une valeur directement à `review.done`. Pour un nombre isolé, créez une [boîte](api/observable-box.md) avec `const count = observable.box(0)`. Lisez sa valeur avec `count.get()` et modifiez-la avec `count.set(1)`.

Une boîte rend aussi les objets et les collections observables par défaut. Si seule l’arrivée d’une nouvelle réponse vous intéresse, `{ deep: false }` garde l’objet intact et suit ses remplacements.

```ts
import { observable } from '@xmob/core';

const response = { name: 'Ada' };
const user = observable.box(response, { deep: false });
console.log(user.get() === response); // true
user.set({ name: 'Lin' }); // replacing the reference notifies observers
```

## Un store avec des méthodes et des getters {#give-a-class-behavior}

Pour marquer les fichiers vérifiés et lister ceux qui restent, regroupez les données, la méthode `mark` et le getter `remaining` dans une classe. [`makeAutoObservable(this)`](api/make-auto-observable.md) active le suivi pour cette instance.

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

`files` et `reviewed` sont observables. `remaining` est une valeur calculée et `mark` une action automatique. Grâce à `autoBind`, vous pouvez appeler `mark('index.ts')` sans perdre `this`. Un champ défini par une fonction fléchée conserverait aussi `this`. Les méthodes génératrices synchrones deviennent des flows.

Initialisez les champs avant d’appeler `makeAutoObservable`. Faites cet appel avant `Object.preventExtensions`, `Object.seal` ou `Object.freeze`, car xmob ajoute une propriété non énumérable dont la clé est un symbole. Une instance imbriquée d’une autre classe reste intacte et peut configurer son propre suivi.

## Quels changements suivre ? {#choose-what-to-observe}

Pour cette file d’attente, on veut suivre les ajouts et retraits dans le tableau et le remplacement du contrôleur de requête. [`makeObservable`](api/make-observable.md) permet de nommer chaque champ et de préciser ce qu’il faut suivre. Si les réglages par défaut conviennent presque partout, passez seulement les exceptions à `makeAutoObservable`.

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

| Annotation                        | Ce que xmob suit                                                                                                |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `observable` ou `observable.deep` | Le remplacement du champ et les changements des valeurs imbriquées qui ont été lues                             |
| `observable.ref`                  | Le remplacement du champ. L’objet conserve son identité.                                                        |
| `observable.shallow`              | Le remplacement de la collection et les changements de son contenu. Les éléments ordinaires restent tels quels. |
| `observable.struct`               | L’affectation d’un instantané dont le contenu diffère. Gardez le précédent intact.                              |
| `false`                           | Aucun suivi pour ce membre                                                                                      |

La conversion en profondeur suppose des données sans cycle. Utilisez `observable.ref` pour un client fourni par une autre bibliothèque ou pour des données contenant des références circulaires.

Si les utilisateurs fournissent les clés, essayez [un objet ou une Map observable](collections.md). Pour ajouter un champ connu à une instance existante, appelez [`extendObservable(target, { enabled: true })`](api/extend-observable.md). La fonction renvoie `target`. Une clé déjà observable provoque l’erreur [xmob 6](errors/6.md).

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
