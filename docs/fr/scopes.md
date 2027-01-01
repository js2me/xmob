# Où conserver l’état ? {#choosing-a-lifetime}

Déterminez **qui utilise les données** et **quand vous pouvez les réinitialiser**. Si plusieurs composants utilisent les mêmes données, cherchez leur parent commun le plus proche qui reste monté aussi longtemps que nécessaire.

| Objectif                                      | Où conserver les données                          |
| --------------------------------------------- | ------------------------------------------------- |
| Isoler l’état de chaque instance du composant | Un champ de son modèle                            |
| Partager l’état avec les descendants          | Un service enregistré dans le modèle du composant |
| Conserver l’état entre deux montages          | Un service sur un parent commun qui reste monté   |

## L’état propre à un composant {#views-and-models}

Le champ `pendingOnly` du modèle `Review` détermine si la liste affiche uniquement les fichiers à vérifier. Chaque liste a son propre filtre. Au prochain montage, `pendingOnly` reprend sa valeur initiale `false`.

Cochez `src/router.ts` et cliquez sur **À vérifier uniquement**. La ligne disparaît. Désactivez le filtre et elle revient, toujours cochée. Cliquez sur **Réinitialiser** et la case se décoche.

<script setup>
import Examples from '../components/Examples.vue'
</script>

<Examples />

::: details JSX de `FileList`

<<< ../../examples/file-list.tsx

:::

## Un service partagé avec les descendants {#dependency-injection}

Le filtrage démonte certains composants `FileRow`. Au montage suivant, xmob crée de nouveaux modèles. Les valeurs des champs des anciennes instances sont perdues.

Enregistrez `ReviewedFiles` dans `Review` pour que les nouvelles instances de `Row` retrouvent le même service. Chaque `Review` dispose de sa propre instance de `ReviewedFiles`.

::: details Modèles `Review` et `Row` et service `ReviewedFiles`

<<< ../../examples/review.ts

:::

## Enregistrer un service sur un parent commun {#project-state}

Le démontage de `Review` libère aussi son instance locale de `ReviewedFiles`. Masquer le composant avec CSS conserve les deux instances.

Pour conserver `ReviewedFiles` entre deux montages de `Review`, enregistrez le service dans le modèle parent `Project` qui reste monté.

```diff
 class Project {
+  reviewed = inject.scoped(ReviewedFiles);
 }

 export class Review {
-  private reviewed = inject.scoped(ReviewedFiles);
+  private reviewed = inject.get(ReviewedFiles);
   pendingOnly = false;
```

Garder `inject.scoped` dans `Review` masquerait le service parent pour `Row`. Avec `inject.get`, les deux modèles utilisent l’instance de `Project`.

<div id="subscriptions"></div>
<div id="server-rendering-and-client-work"></div>
<div id="microfrontends"></div>
<div id="application-modules"></div>
