# reaction

`reaction(expression, effect, options?)` suit le résultat de `expression`. Quand il change, xmob exécute `effect` dans une action.

Ici, seul `doc.id` déclenche l’affichage. Modifier le titre seul ne produit aucune sortie. Passer au document `2` affiche les deux identifiants et le dernier titre.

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

## Où lire la valeur et où exécuter l’effet {#parameters-and-return-value}

- `expression(reader): T` lit ses dépendances de façon synchrone et renvoie la valeur à comparer. Sur l’argument de type `IReactionPublic`, appelez `reader.dispose()` pour arrêter le suivi.
- `effect(next, previous, context)` reçoit la nouvelle valeur et la précédente. Ses lectures ne créent aucun abonnement. L’argument `IReactionContext` fournit `dispose()` et [`onCleanup(fn)`](autorun.md#cleanup-example). Le nettoyage a lieu avant le prochain effet et à l’arrêt de la réaction. Si les valeurs sont égales, l’effet actuel reste actif.
- Appelez le `IReactionDisposer` renvoyé pour arrêter la réaction. Par défaut, la destruction de [l’injecteur](create-injector.md) qui l’a créée l’arrête aussi.

## Options

`IReactionOptions<T, Immediate>` inclut les [options de `autorun`](autorun.md#options) (`name`, `signal`, `delay`, `scheduler`, `onError` et `manualCleanup`) et deux réglages qui déterminent quand lancer l’effet.

- `fireImmediately` vaut `false` par défaut. Passez `true` pour exécuter l’effet dès la première lecture. Lors de cet appel, `previous` vaut `undefined`. Les suivants reçoivent le résultat précédent.
- `equals(previous, next)` utilise `Object.is` par défaut. Renvoyez `true` pour éviter l’effet. Consultez [`comparer`](comparer.md) pour les autres comparaisons intégrées.

Une fois le propriétaire actif, la première lecture a lieu à la fin du groupe en cours. `delay` et `scheduler` concernent seulement les lectures suivantes.

## Suivre le nom même si l’objet utilisateur change {#select-individual-fields}

`() => state.user` suit le remplacement de l’objet utilisateur. Pour réagir aux modifications du nom, lisez `first` et `last`. Comme chaque lecture crée un nouveau tableau, `comparer.shallow` compare le prénom et le nom. Remplacer l’utilisateur par une autre Ada Lovelace n’affiche rien.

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
