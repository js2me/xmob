# transaction

`transaction<T>(fn: () => T, context?): T` regroupe les écritures tout en suivant les lectures. La fonction appelle `fn` immédiatement avec `context` comme `this` et renvoie le résultat.

```ts
import { autorun, observable, transaction } from '@xmob/core';

const point = observable({ x: 0, y: 0 });
const stop = autorun(() => {
  const sum = transaction(() => point.x + point.y);
  console.log(sum); // 0, then 5
});

transaction(() => {
  point.x = 2;
  point.y = 3;
});
stop();
```

## Suivi des lectures et exécution des réactions {#tracking-and-timing}

[`autorun`](autorun.md) s’abonne à `point.x` et `point.y`, même si la lecture a lieu dans `transaction`. Avec `runInAction`, le calcul de la somme ne créerait pas ces abonnements.

Dans la seconde transaction, `point.x` prend sa nouvelle valeur immédiatement. La réaction attend toutefois que les deux coordonnées changent. La console affiche donc `5` sans passer par `2`.

Les transactions imbriquées forment un seul groupe. Les réactions démarrent à la fin de la transaction la plus externe. Dans ce groupe, les [valeurs calculées](computed.md#cache-lifetime) peuvent réutiliser les résultats précédents.

Une écriture est visible immédiatement et persiste en cas d’exception. Le groupe se termine au retour de `fn`, même si le résultat est une promesse.

Les [avertissements d’écriture hors action](configure.md) s’appliquent aussi dans une transaction. Pour exécuter la mise à jour en tant qu’action sans suivre ses lectures, appelez [`runInAction`](run-in-action.md). Avec `enforceActions: 'always'`, xmob affiche l’avertissement `Use action` pour chaque modification directe en développement.
