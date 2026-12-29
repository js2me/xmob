# Où conserver l’état ? {#choosing-a-lifetime}

Déterminez **qui utilise les données** et **quand vous pouvez les réinitialiser**. Si plusieurs composants utilisent les mêmes données, cherchez leur parent commun le plus proche qui reste monté aussi longtemps que nécessaire.

| Objectif                                        | Où conserver les données             |
| ----------------------------------------------- | ------------------------------------ |
| Filtrer chaque liste de fichiers indépendamment | Dans le modèle de la liste           |
| Conserver les coches pendant le filtrage        | Dans un service de la liste          |
| Conserver les coches en changeant d’onglet      | Dans un service de la page du projet |

## L’état propre à un composant {#views-and-models}

La liste de fichiers conserve le réglage du filtre dans le champ `pendingOnly` de son modèle `Review`. À chaque montage d’une liste, xmob crée une instance de `Review`. Deux listes sur la même page peuvent donc avoir des filtres différents.

Cochez `src/router.ts` et cliquez sur **À vérifier uniquement**. La ligne disparaît. Désactivez le filtre et elle revient, toujours cochée. Cliquez sur **Réinitialiser** et la case se décoche.

<script setup>
import Examples from '../components/Examples.vue'
</script>

<Examples review-only />

::: details Comment le bouton du filtre utilise le modèle de la liste

L’appel à `component(Review, view)` crée le composant `FileList`. xmob transmet le modèle de la liste à la fonction `view`. Quand vous cliquez sur le bouton, `review.toggleFilter` modifie `pendingOnly` et la liste affiche les fichiers de `review.visible`.

<<< ../../examples/file-list.tsx

:::

## Un service commun à la liste et à ses lignes {#dependency-injection}

Le filtre retire la ligne de l’arbre des composants. Quand vous désactivez le filtre, xmob crée un nouveau modèle `Row` pour cette ligne. Une coche conservée dans l’ancien modèle serait perdue.

La liste reste montée. Vous pourriez conserver les coches dans `Review` et récupérer le modèle de la liste dans chaque ligne avec `inject(Review)`. L’exemple utilise un service distinct, `ReviewedFiles`, pour pouvoir déplacer facilement les coches au niveau de la page.

Le modèle de la liste déclare `static providers = [ReviewedFiles]`. Chaque liste a donc son propre service. La liste et toutes ses lignes obtiennent la même instance en appelant `inject(ReviewedFiles)`.

Quand vous cochez un fichier, la ligne ajoute son chemin à `reviewed.paths`. Le filtre masque les fichiers de cet ensemble. Quand la ligne réapparaît, son getter `checked` retrouve le chemin dans le même ensemble et renvoie `true`.

Cliquer sur **Réinitialiser** ou passer de React à Solid et inversement relance l’exemple. La nouvelle liste reçoit un service dont l’ensemble de chemins est vide. Toutes les cases sont donc décochées.

::: details Code des modèles et du service

<<< ../../examples/review.ts

:::

## Quand conserver l’état au niveau de la page ? {#project-state}

Imaginons une page de projet avec deux onglets, Fichiers et Historique. Si le passage à l’historique démonte la liste, les coches disparaissent. Si l’application masque simplement la liste en CSS, les coches restent.

Pour garder les coches après le démontage de la liste, déplacez l’enregistrement de `ReviewedFiles` dans le modèle `Project` de la page du projet. Cette page reste montée quand vous changez d’onglet.

```diff
 class Project {
+  static providers = [ReviewedFiles];
 }

 export class Review {
-  static providers = [ReviewedFiles];

   private reviewed = inject(ReviewedFiles);
   pendingOnly = false;
```

Les appels à `inject(ReviewedFiles)` restent les mêmes. La recherche part du modèle courant et remonte l’arbre. Si vous laissez aussi un enregistrement dans `Review`, la liste trouvera son propre service avant d’atteindre `Project`.

Au retour dans l’onglet Fichiers, vous retrouvez les coches. Toutes les listes d’un même `Project` les partagent. Chaque liste conserve son propre champ `pendingOnly`, donc son filtre revient à sa valeur initiale à chaque montage.

<div id="subscriptions"></div>
<div id="server-rendering-and-client-work"></div>
<div id="microfrontends"></div>
<div id="application-modules"></div>
