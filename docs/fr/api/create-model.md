# createModel

La fonction `createModel(Model, initialProps, options?)` de `@xmob/core/model` permet d’exécuter un modèle dans un test ou d’utiliser votre propre moteur de rendu.

Ici, `deferred: true` retarde la première exécution de `autorun`. À l’activation du modèle, `Draft` est déjà passé à `Review`. La console affiche donc `Review`, puis `Published`.

```ts
import { autorun } from '@xmob/core';
import { createModel } from '@xmob/core/model';

class DocumentTitle {
  constructor(readonly props: { title: string }) {
    autorun(() => console.log(props.title));
  }
}

const scope = createModel(DocumentTitle, { title: 'Draft' }, { deferred: true });
scope.update({ title: 'Review' });
scope.injector.activate(); // Review
scope.update({ title: 'Published' }); // Published
scope.destroy();
```

## Paramètres {#parameters}

Passez la même classe de modèle qu’à [`component`](component.md#parameters-and-result), puis les props initiales. Dans le troisième argument, utilisez `providers` pour les services locaux et `injector` pour l’injecteur parent.

Par défaut, les abonnements et `onMount` démarrent à la création du modèle. Avec `deferred: true`, le constructeur s’exécute quand même immédiatement. Appelez `scope.injector.activate()` pour lancer les abonnements et `onMount`. Appelez toujours `destroy()` à la fin, même si vous n’avez pas activé le modèle.

## ModelScope

| Membre          | Comportement                                                                                                    |
| --------------- | --------------------------------------------------------------------------------------------------------------- |
| `model`         | La même instance à chaque mise à jour des props.                                                                |
| `injector`      | L’[injecteur](create-injector.md) propre au modèle.                                                             |
| `update(props)` | Met à jour toutes les props en une seule action et supprime les clés omises.                                    |
| `destroy()`     | Annule le signal, arrête les abonnements et libère les fournisseurs. Vous pouvez répéter cet appel sans risque. |

Consultez le [test d’un rendu abandonné](/fr/testing.md#test-preparation-and-activation) pour vérifier quelles fonctions de rappel s’exécutent avant et après l’activation.
