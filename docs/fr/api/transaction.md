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

## Pourquoi la somme change une seule fois {#tracking-and-timing}

La première transaction lit `x` et `y` pour le [`autorun`](autorun.md) qui l’entoure. La seconde modifie les deux coordonnées. La somme passe directement de `0` à `5`.

Les transactions imbriquées forment un seul groupe. Les réactions démarrent à la fin de la transaction la plus externe. Dans ce groupe, les [valeurs calculées](computed.md#cache-lifetime) peuvent réutiliser les résultats précédents.

Une écriture est visible immédiatement et persiste en cas d’exception. Le groupe se termine au retour de `fn`, même si le résultat est une promesse.

Les [avertissements d’écriture hors action](configure.md) s’appliquent aussi dans une transaction. Pour exécuter la mise à jour en tant qu’action sans suivre ses lectures, appelez [`runInAction`](run-in-action.md).
