# Où conserver l’état ? {#choosing-a-lifetime}

Déterminez **qui utilise les données** et **quand vous pouvez les réinitialiser**. Si plusieurs composants utilisent les mêmes données, cherchez leur parent commun le plus proche qui reste monté aussi longtemps que nécessaire.

| Objectif                                        | Où conserver les données             |
| ----------------------------------------------- | ------------------------------------ |
| Filtrer chaque liste de fichiers indépendamment | Dans le modèle de la liste           |
| Conserver les coches pendant le filtrage        | Dans un service de la liste          |
| Conserver les coches en changeant d’onglet      | Dans un service de la page du projet |

## L’état propre à un composant {#views-and-models}

Deux listes peuvent avoir des filtres différents. Gardez le filtre dans le modèle de la liste si vous souhaitez le réinitialiser à chaque montage.

Cochez `src/router.ts` et cliquez sur **À vérifier uniquement**. La ligne disparaît. Désactivez le filtre et elle revient, toujours cochée. Cliquez sur **Réinitialiser** et la case se décoche.

<script setup>
import Examples from '../components/Examples.vue'
</script>

<Examples review-only />

::: details Comment le bouton du filtre utilise le modèle de la liste

<<< ../../examples/file-list.tsx

:::

## Un service commun à la liste et à ses lignes {#dependency-injection}

Le filtre retire la ligne de l’arbre des composants. Quand vous désactivez le filtre, xmob crée un nouveau modèle `Row` pour cette ligne. Une coche conservée dans l’ancien modèle serait perdue.

Si les coches ne concernent qu’une liste, gardez-les dans son modèle. Si plusieurs listes peuvent en avoir besoin, placez-les dans un service distinct. Vous pourrez alors le déplacer vers un parent commun sans modifier les lignes.

::: details Code des modèles et du service

<<< ../../examples/review.ts

:::

## Quand conserver l’état au niveau de la page ? {#project-state}

Imaginons une page de projet avec deux onglets, Fichiers et Historique. Si le passage à l’historique démonte la liste, les coches disparaissent. Si l’application masque simplement la liste en CSS, les coches restent.

Pour garder les coches après le démontage de la liste, déplacez l’enregistrement de `ReviewedFiles` dans le modèle `Project` de la page du projet. Cette page reste montée quand vous changez d’onglet.

```diff
 class Project {
+  reviewed = inject.scoped(ReviewedFiles);
 }

 export class Review {
-  private reviewed = inject.scoped(ReviewedFiles);
+  private reviewed = inject.get(ReviewedFiles);
   pendingOnly = false;
```

Le code des lignes reste identique. Garder `scoped` dans la liste masquerait le service de la page pour toutes les lignes.

Au retour dans l’onglet Fichiers, les cases restent cochées et le filtre est réinitialisé.

<div id="subscriptions"></div>
<div id="server-rendering-and-client-work"></div>
<div id="microfrontends"></div>
<div id="application-modules"></div>
