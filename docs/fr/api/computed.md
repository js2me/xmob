# computed

`computed(read, options?)` calcule une valeur à la demande et suit les champs lus pendant le calcul. Les abonnés sont avertis quand le résultat change.

Pour indiquer si un produit est épuisé, peu importe qu’il reste deux articles ou un seul. Ici, `autorun` affiche `false` une seule fois, puis attend que le stock tombe à zéro pour afficher `true`.

```ts
import { autorun, computed, observable } from '@xmob/core';

const stock = observable.box(2);
const soldOut = computed(() => stock.get() === 0);
const stop = autorun(() => console.log(soldOut.get())); // false

stock.set(1); // still false, no output
stock.set(0); // true
stop();
```

## Lecture, écriture et décoration d’un getter {#signatures-and-return-values}

- `computed(read, options?)` crée une valeur `IComputedValue<T>` en lecture seule. Appelez `get(): T` pour la lire.
- Ajoutez un setter avec `computed(read, { set, ...options })` pour obtenir une valeur `IWritableComputedValue<T>` qui expose `get(): T` et `set(value: T): void`.
- `computed(options)` fournit un décorateur ou une annotation pour un getter de classe.

Gardez `read: () => T` synchrone et sans effet de bord. xmob relève les dépendances à chaque exécution. Pour envoyer une requête ou mettre à jour un autre store en réponse à un changement, utilisez [`reaction`](reaction.md).

## Options

Pour un calcul autonome, passez `IComputedValueOptions<T>` après `read`.

| Option      | Comportement                                                                                                                                                                        |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `equals`    | Compare `previous` et `next` avec `Object.is` par défaut. Si la fonction renvoie `true`, xmob garde le résultat précédent sans avertir les abonnés. Voir [`comparer`](comparer.md). |
| `set`       | `set(value)` modifie les données du calcul dans une [action](action.md). Sans setter, le résultat est en lecture seule.                                                             |
| `context`   | Valeur de `this` pour le getter et le setter d’un calcul autonome. Les fonctions fléchées conservent leur `this` lexical.                                                           |
| `keepAlive` | Avec `true`, xmob conserve le résultat en cache et les abonnements aux données du calcul même après le départ du dernier abonné. La valeur par défaut est `false`.                  |
| `name`      | Nom facultatif du calcul.                                                                                                                                                           |

## Quand xmob réutilise le résultat {#cache-lifetime}

- Le premier appel à `get()` exécute `read`. Si une donnée change, le prochain appel à `get()` donne le nouveau résultat, même au milieu d’un lot de modifications.
- Tant qu’il y a des abonnés, xmob réutilise le résultat en cache à chaque lecture si les données n’ont pas changé. Le cache reste aussi disponible pendant toute la durée d’une [action](action.md) ou d’une [transaction](transaction.md).
- S’il n’y a plus d’abonnés à la fin du lot le plus externe, les lectures suivantes peuvent relancer le calcul. Utilisez `keepAlive` avec prudence, car un abonnement externe peut alors rester ouvert. [Le rendu serveur et les modèles en attente d’activation](/fr/computed.md#keep-a-result-between-independent-reads) utilisent un cache temporaire.

## Écrire avec un setter {#writable-values}

Le setter reconvertit les heures en minutes. Après `hours.set(1.5)`, la valeur enregistrée est `90`. La lecture de `hours` garde la même formule.

```ts
import { computed, observable } from '@xmob/core';

const minutes = observable.box(30);
const hours = computed(() => minutes.get() / 60, {
  set: (value: number) => minutes.set(value * 60),
});

hours.set(1.5);
console.log(minutes.get(), hours.get()); // 90 1.5
```

Un getter qui se lit lui-même déclenche l’erreur [xmob 3](/fr/errors/3.md). Écrire dans une valeur calculée sans setter déclenche [xmob 4](/fr/errors/4.md).

## computed.struct

Annotez le getter de la classe avec `computed` ou laissez [`makeAutoObservable`](make-auto-observable.md) le détecter. Lisez ensuite la propriété directement.

Si le getter crée un nouvel objet à chaque exécution, utilisez `computed.struct` (aussi exporté sous le nom `computedStruct`) pour comparer les valeurs imbriquées. Ici, `0` et `0.2` s’arrondissent tous deux à `0` pixel. Le deuxième objet ne déclenche donc aucune mise à jour.

```ts
import { autorun, computed, observable } from '@xmob/core';

class Cursor {
  @observable accessor x = 0;

  @computed.struct
  get pixel() {
    return { x: Math.round(this.x) };
  }
}

const cursor = new Cursor();
const stop = autorun(() => console.log(cursor.pixel.x)); // 0
cursor.x = 0.2; // another { x: 0 }, no output
cursor.x = 0.8; // 1
stop();
```

Les [décorateurs standard](/fr/stores.md#standard-decorators) acceptent les formes `@computed` et `@computed({ keepAlive: true })`. Pour comparer les structures, écrivez `{ pixel: computed.struct }` dans l’objet d’annotations ou passez `{ equals: comparer.structural }` pour un calcul autonome.
