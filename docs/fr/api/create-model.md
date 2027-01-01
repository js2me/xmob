# createModel

La fonction `createModel(Model, initialProps, options?)` de `@xmob/core/model` crée un modèle sans JSX pour un test ou pour votre propre moteur de rendu. Elle renvoie un objet `ModelScope`.

Pour vérifier ce que verra un abonné si les props changent avant le montage, indiquez `deferred: true`.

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

À la première exécution, `autorun` affiche `Review`, car le modèle a reçu un nouveau titre avant l’appel à `activate()`. La mise à jour suivante affiche `Published` dans la console.

## Paramètres {#parameters}

Passez la même classe de modèle qu’à [`component`](component.md#parameters-and-result), puis les props initiales. Le troisième argument, de type `ModelOptions`, permet de configurer les dépendances et de choisir quand démarrer les abonnements.

- `injector` définit l’injecteur parent.
- `providers` enregistre les dépendances locales avant l’initialisation des champs et l’appel du constructeur du modèle. Utilisez cette option pour remplacer un service dans un test.
- `deferred: true` reporte le démarrage des abonnements et l’appel à [`onMount`](component.md#lifetime) jusqu’à `scope.injector.activate()`. Par défaut, ils démarrent immédiatement. Le constructeur s’exécute toujours à la création du modèle.

## ModelScope

| Propriété ou méthode | Rôle                                                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `model`              | Instance du modèle. Elle reste la même quand les props changent.                                                       |
| `injector`           | [Injecteur](create-injector.md) propre au modèle.                                                                      |
| `update(props)`      | Met à jour toutes les props en une seule action et supprime les clés absentes du nouvel objet.                         |
| `destroy()`          | Émet le signal d’annulation, arrête les abonnements et libère les services. Vous pouvez répéter cet appel sans risque. |

Avec [`component`](component.md), xmob ferme l’injecteur du modèle au démontage. Ici, nous avons créé le modèle directement, d’où l’appel à `scope.destroy()` à la fin de l’exemple. Cet appel est aussi nécessaire dans le [test d’un rendu annulé](/fr/testing.md#test-preparation-and-activation), même si le modèle n’a jamais été activé.
