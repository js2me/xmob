# Où conserver l’état ? {#choosing-a-lifetime}

Si un seul composant utilise une valeur, gardez-la dans son [modèle](models.md). Pour partager des données, [enregistrez un service](di.md#register-providers) sur le parent commun le plus proche qui reste monté aussi longtemps que vous avez besoin de ces données.

## Chaque liste a son propre filtre {#views-and-models}

Dans [l’exemple de revue des fichiers](examples.md), le bouton **À vérifier uniquement** inverse le champ `pendingOnly` du modèle de liste `Review`. Placez deux listes sur la page. Chacune a sa propre instance de `Review`, donc vous pouvez filtrer la première et laisser tous les fichiers visibles dans la seconde.

## Pourquoi les cases restent cochées après filtrage {#dependency-injection}

Cochez `src/router.ts` et activez **À vérifier uniquement**. La ligne disparaît. Désactivez le filtre et elle revient, toujours cochée.

Le filtre démonte le composant de la ligne. Si la coche était stockée dans son modèle `Row`, la nouvelle ligne n’aurait aucun moyen de savoir que vous avez déjà vérifié le fichier.

L’exemple conserve les chemins des fichiers vérifiés dans le service `ReviewedFiles`. Le modèle de liste l’enregistre avec `static providers = [ReviewedFiles]`. La liste et ses lignes obtiennent toutes la même instance en appelant `inject(ReviewedFiles)`.

- Quand vous cochez un fichier, `row.toggle()` ajoute son chemin à `reviewed.paths`. Quand vous le décochez, la même méthode le retire.
- Le getter `row.checked` vérifie si le chemin figure dans cet ensemble. La nouvelle ligne sait ainsi si elle doit afficher la coche.
- Le getter `review.pending` renvoie les fichiers absents de cet ensemble. Le [compteur](../examples/file-list.tsx) récupère le modèle de liste avec `inject(Review)` et affiche `review.pending.length`.

::: details Code des modèles de liste et de ligne

<<< ../../examples/review.ts

:::

## Garder les coches en changeant d’onglet {#project-state}

Imaginons une page de projet avec deux onglets, Fichiers et Historique. Passer à l’historique démonte la liste et libère son service. De retour dans Fichiers, vous devez tout recocher.

Pour garder les coches, déplacez l’enregistrement de `ReviewedFiles` de `Review` vers le modèle de la page du projet. Cette page reste montée pendant le changement d’onglet.

```diff
 class Project {
+  static providers = [ReviewedFiles];
 }

 export class Review {
-  static providers = [ReviewedFiles];

   private reviewed = inject(ReviewedFiles);
   pendingOnly = false;
```

Quand la liste réapparaît, elle retrouve l’instance de `ReviewedFiles` conservée par la page. Les cases restent cochées. Le filtre revient à sa valeur initiale car `pendingOnly` appartient toujours à la liste.

**Autres exemples**

- <span id="subscriptions"></span>[Annuler une requête quand l’utilisateur choisit un autre fichier](reactions.md#restart-work-when-inputs-change)
- <span id="server-rendering-and-client-work"></span>[Créer un injecteur par requête HTTP](ssr.md#per-request-state)
- <span id="microfrontends"></span><span id="application-modules"></span>[Donner à un panneau son propre compteur](examples.md#connect-a-module)
