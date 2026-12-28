# configure

`configure({ enforceActions? }): void` indique quand signaler les écritures hors [action](action.md) en développement. Tous les stores d’un même environnement d’exécution partagent ce réglage.

```ts
import { configure, observable, runInAction } from '@xmob/core';

const count = observable.box(0);
configure({ enforceActions: 'always' });
try {
  runInAction(() => count.set(1));
  console.log(count.get()); // 1
} finally {
  configure({ enforceActions: 'never' });
}
```

## enforceActions

| Valeur       | Quand xmob avertit                                                         |
| ------------ | -------------------------------------------------------------------------- |
| `'never'`    | Aucun avertissement. C’est le réglage par défaut.                          |
| `'observed'` | Une écriture hors action modifie une valeur qui a des abonnés.             |
| `'always'`   | Une écriture hors action modifie une valeur observable, même sans abonnés. |

L’écriture a lieu malgré l’avertissement. La version de production omet ces contrôles. Passer `{}` conserve le réglage actuel. Rétablissez donc l’ancienne valeur après un test. Ici, `finally` restaure la valeur par défaut.

Enveloppez une fonction réutilisable dans [`action`](action.md) ou faites une mise à jour ponctuelle avec [`runInAction`](run-in-action.md). Une simple [`transaction`](transaction.md) n’empêche pas les avertissements.
