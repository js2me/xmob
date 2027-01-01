# Valeurs calculées {#computed-values}

Une [valeur calculée](api/computed.md) suit les champs observables qu’elle lit et se recalcule à la demande. Utilisez-la pour dériver une valeur de l’état existant.

## Quand les abonnés reçoivent une notification {#derive-a-value}

```ts
import { autorun, computed, observable } from '@xmob/core';

const files = observable.array(['one.ts', 'two.ts']);
const empty = computed(() => files.length === 0);
const stop = autorun(() => console.log(empty.get()));

files.pop(); // still false
files.pop(); // true
stop();
```

`autorun` affiche d’abord `false`. Le premier appel à `files.pop()` laisse un fichier dans la liste. La valeur calculée reste identique et la réaction ne se relance pas. Le second appel retire le dernier fichier et la console affiche `true`.

Si les entrées changent mais que le résultat reste identique, les abonnés ne reçoivent aucune notification. [`makeAutoObservable`](stores.md#give-a-class-behavior) applique ce comportement aux getters de classe.

## Quand plusieurs lectures partagent le résultat en cache {#when-the-cache-is-shared}

Dans une [action ou une transaction](actions.md#batch-writes), deux lectures d’une même valeur calculée peuvent renvoyer le même objet, même sans abonnés. Les actions imbriquées partagent ce cache. Si une entrée change, la lecture suivante revérifie le résultat.

```ts
import { computed, observable, runInAction } from '@xmob/core';

const compact = observable.box(false);
const images = computed(() => ({ size: compact.get() ? 64 : 128 }));

runInAction(() => {
  const first = images.get();
  console.log(images.get() === first); // true
  compact.set(true);
  console.log(images.get().size); // 64
  console.log(images.get() === first); // false
});
```

Tant que `compact` reste inchangé, `images.get()` renvoie le même objet. Après `compact.set(true)`, le prochain appel à `images.get()` renvoie un nouvel objet `{ size: 64 }`.

Cela vaut aussi pour `@computed` et les getters configurés par `makeAutoObservable`. Un getter qui en lit un autre deux fois pendant son calcul peut en réutiliser le résultat.

Tant qu’un composant ou une réaction reste abonné, le résultat reste en cache. À la fin de l’action ou de la transaction la plus externe, xmob libère les résultats et les dépendances inutilisés. Une simple lecture temporaire n’ouvre aucun abonnement à une source externe.

### Cache sans abonnés {#keep-a-result-between-independent-reads}

Hors d’un groupe de mises à jour, chaque lecture indépendante peut relancer le calcul en l’absence d’abonnés. Pour garder le résultat entre les appels, passez `{ keepAlive: true }` à `computed(fn, options)` ou au décorateur `@computed`.

```ts
import { computed, observable } from '@xmob/core';

class Avatar {
  @observable accessor compact = false;

  @computed({ keepAlive: true })
  get images() {
    return { size: this.compact ? 64 : 128 };
  }
}

const avatar = new Avatar();
const first = avatar.images;
console.log(avatar.images === first); // true
avatar.compact = true;
console.log(avatar.images.size); // 64
```

Avec `keepAlive`, le getter reste abonné à ses entrées après le départ du dernier composant. Pour un composant éphémère qui lit un store partagé ou une source externe, mieux vaut généralement garder le nettoyage automatique par défaut.

Le cache du [rendu côté serveur](ssr.md#render-retries) et de la préparation du modèle reste temporaire même avec `keepAlive`. React peut abandonner un rendu avant de s’abonner. Une nouvelle tentative ou le premier abonnement effectif peut donc relancer le getter.

## Comparer le contenu d’un tableau {#compare-results}

```ts
import { comparer, computed, observable } from '@xmob/core';

const files = observable.array(['one.ts', 'diagram.png']);
const sources = computed(() => files.filter((name) => name.endsWith('.ts')), {
  equals: comparer.shallow,
});
console.log(sources.get());
```

`filter` renvoie toujours un nouveau tableau. Avec `comparer.shallow`, les abonnés ignorent la mise à jour si les éléments et leur ordre restent identiques. Ajouter une image à `files` ne relance donc pas la réaction abonnée à `sources`. La liste des fichiers `.ts` reste la même et xmob conserve le tableau `['one.ts']`.

| Fonction de comparaison | Critère d’égalité                                         |
| ----------------------- | --------------------------------------------------------- |
| `comparer.default`      | `Object.is`                                               |
| `comparer.identity`     | L’opérateur `===` renvoie vrai                            |
| `comparer.shallow`      | Les éléments du premier niveau correspondent              |
| `comparer.structural`   | Toutes les valeurs imbriquées correspondent récursivement |

Vous pouvez importer les [fonctions de comparaison](api/comparer.md) séparément sous les noms `compareDefault`, `compareIdentity`, `compareShallow` et `compareStructural`. Pour un getter de classe, `computed.struct` active la comparaison structurelle. Sur un objet volumineux, vérifiez que le parcours des données coûte moins cher que la mise à jour évitée.

## Convertir les unités dans un setter {#write-through-a-computed-value}

```ts
import { computed, observable } from '@xmob/core';

const bytes = observable.box(1024);
const kib = computed(() => bytes.get() / 1024, {
  set: (next: number) => bytes.set(next * 1024),
});

kib.set(2);
console.log(bytes.get()); // 2048
```

Quand vous appelez `kib.set(2)`, xmob exécute le setter dans une action et attribue `2048` à `bytes`. Gardez le getter sans écriture et confiez les opérations comme l’enregistrement sur disque à une [réaction](reactions.md).

Un getter qui se lit lui-même provoque [xmob 3](errors/3.md). Un appel à `set` sans setter provoque [xmob 4](errors/4.md).
