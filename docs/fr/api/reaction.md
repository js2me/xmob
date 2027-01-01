# reaction

`reaction(expression, effect, options?)` suit le résultat de `expression`. Quand il change, xmob exécute `effect` dans une action.

```ts
import { observable, reaction } from '@xmob/core';

const doc = observable({ id: 1, title: 'Draft' });
const stop = reaction(
  () => doc.id,
  (id, previous) => console.log(previous, id, doc.title),
);

doc.title = 'Published'; // only the effect reads the title
doc.id = 2; // 1 2 Published
stop();
```

La réaction suit `doc.id`. Seul l’effet lit `doc.title`, donc changer le titre ne déclenche rien. Quand `doc.id` change, l’effet affiche les deux identifiants et le titre actuel.

## Où lire la valeur et où exécuter l’effet {#parameters-and-return-value}

- `expression(reader): T` lit ses dépendances de façon synchrone et renvoie la valeur à comparer. Sur l’argument de type `IReactionPublic`, appelez `reader.dispose()` pour arrêter le suivi.
- `effect(next, previous, context)` reçoit la nouvelle valeur et la précédente. Ses lectures ne créent aucun abonnement. L’argument `IReactionContext` fournit `dispose()` et [`onCleanup(fn)`](autorun.md#cleanup-example). Le nettoyage a lieu avant le prochain effet et à l’arrêt de la réaction. Si les valeurs sont égales, l’effet actuel reste actif.
- Appelez la fonction `IReactionDisposer` renvoyée par `reaction`, ici `stop()`, pour vous désabonner. Par défaut, la destruction de [l’injecteur](create-injector.md) arrête aussi la réaction.

## Options {#options}

`IReactionOptions<T, Immediate>` inclut les [options de `autorun`](autorun.md#options) (`name`, `signal`, `delay`, `scheduler`, `onError` et `manualCleanup`) et deux réglages qui déterminent quand lancer l’effet.

- `fireImmediately` vaut `false` par défaut. Passez `true` pour exécuter l’effet dès la première lecture. Lors de cet appel, `previous` vaut `undefined`. Les suivants reçoivent le résultat précédent.
- `equals(previous, next)` utilise `Object.is` par défaut. Renvoyez `true` pour éviter l’effet. Consultez [`comparer`](comparer.md) pour les autres comparaisons intégrées.

Après activation, la première lecture attend la fin de l’action ou de la transaction en cours (`runInAction` ou `transaction`). Même avec `fireImmediately: true`, `delay` et `scheduler` concernent seulement les lectures suivantes.

Sans `onError`, une exception synchrone dans `expression` ou `effect` arrête cette `reaction` et remonte à l’appelant.

## Suivre des propriétés individuelles {#select-individual-fields}

`() => state.user` suit le remplacement de l’objet. Pour suivre ses propriétés, lisez-les dans l’expression. Si vous renvoyez un tableau de valeurs, comparez ses éléments avec `comparer.shallow`.

```ts
import { comparer, observable, reaction } from '@xmob/core';

const state = observable({ user: { first: 'Ada', last: 'Lovelace' } });
const stop = reaction(
  () => [state.user.first, state.user.last],
  (names) => console.log(names.join(' ')),
  { equals: comparer.shallow, fireImmediately: true },
); // Ada Lovelace

state.user = { first: 'Ada', last: 'Lovelace' }; // no output
state.user.last = 'Byron'; // Ada Byron
stop();
```

Si un autre code doit lire le résultat, utilisez [`computed`](computed.md). Si l’effet modifie sans cesse sa propre entrée, consultez [xmob 2](/fr/errors/2.md). Pour un moteur de rendu qui planifie ses mises à jour, utilisez la [classe `Reaction`](reaction-class.md).
