# configure

En développement, xmob peut afficher l’avertissement `Use action` quand vous modifiez directement une valeur observable. En production, xmob omet ce contrôle.

```ts
import { configure, observable, runInAction } from '@xmob/core';

const count = observable.box(0);
configure({ enforceActions: 'always' });
try {
  count.set(1);
  console.log(count.get()); // 1

  runInAction(() => count.set(2));
  console.log(count.get()); // 2
} finally {
  configure({ enforceActions: 'never' });
}
```

Après `count.set(1)`, la console affiche l’avertissement `Use action` et `count.get()` renvoie `1`. Avec [`runInAction`](run-in-action.md), le compteur passe à `2` sans avertissement.

Si vous remplacez `runInAction` par [`transaction`](transaction.md), xmob signale aussi la seconde modification. Une transaction reporte l’exécution des réactions, mais xmob vérifie toujours chaque modification du compteur.

## enforceActions

La fonction `configure(options): void` accepte un objet avec une propriété facultative `enforceActions`.

| Mode         | Quand xmob signale une modification directe |
| ------------ | ------------------------------------------- |
| `'never'`    | Jamais. C’est le mode par défaut.           |
| `'observed'` | Uniquement si la valeur a des abonnés.      |
| `'always'`   | À chaque modification, même sans abonnés.   |

Pour une modification ponctuelle, utilisez `runInAction`. Pour incrémenter le compteur à chaque clic, créez un gestionnaire avec [`action`](action.md).

Ce réglage s’applique à tous les stores qui partagent la même instance de xmob. L’appel `configure({})` conserve le réglage en cours.

Si vous changez de mode dans un test, restaurez la valeur précédente dans un bloc `finally`. Utilisez `'never'` comme dans l’exemple uniquement si les avertissements étaient désactivés avant le test.
