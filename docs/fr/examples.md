# Exemples interactifs {#live-examples}

Cochez deux fichiers. Le compteur indique **3 à vérifier**. Cliquez sur **À vérifier uniquement** pour ne garder que ces trois fichiers à l’écran. Essayez aussi dans l’onglet Solid. Changer d’onglet ou cliquer sur **Réinitialiser** décoche toutes les cases.

<script setup>
import Examples from '../components/Examples.vue'
</script>

<Examples />

## Fonctionnement de la liste de fichiers {#file-review}

Les versions React et Solid partagent le même [JSX](../examples/file-list.tsx) et les mêmes [modèles](../examples/review.ts). Seul le point d’entrée change.

Quand vous cochez une ligne, elle ajoute le chemin du fichier à `ReviewedFiles.paths`. Si vous la décochez, elle l’en retire. Le getter `pending` de la liste renvoie les fichiers dont le chemin manque dans cet ensemble. Selon la valeur de `pendingOnly`, la liste affiche ces fichiers ou tous les fichiers.

Comment le compteur tient-il compte des cases cochées ? `Review` déclare `static providers = [ReviewedFiles]`. La liste et ses lignes partagent donc la même instance du service. `Remaining` appelle `inject(Review)` pour lire le nombre de fichiers restants dans la liste parente la plus proche. Une deuxième liste aurait son propre ensemble de chemins.

::: code-group

<<< ../../examples/file-list.tsx [Vue commune]

<<< ../../examples/review.ts [Modèles]

<<< ../../examples/locale.ts [Langue]

<<< ../../examples/react/main.tsx [Entrée React]

<<< ../../examples/solid/main.tsx [Entrée Solid]

:::

Pour modifier l’exemple, lancez `pnpm dev:react` ou `pnpm dev:solid`. La section [Modèles de composants](models.md) explique comment une ligne reçoit ses nouvelles props et retrouve son parent.

<div id="connect-a-microfrontend"></div>

## Un panneau avec son propre compteur {#connect-a-module}

Dans l’onglet **Modules**, cliquez une fois sur **Vérifier le fichier suivant**, puis cochez **Connecter le panneau de suivi**. L’application a déjà compté un fichier. Le panneau démarre à zéro.

Vérifiez deux autres fichiers. L’application en affiche trois, le panneau deux. Déconnectez le panneau, puis reconnectez-le. L’application reste à trois et le panneau repart de zéro. Il compte seulement les fichiers vérifiés depuis sa connexion.

::: code-group

<<< ../../examples/modules/main.ts [Application]

<<< ../../examples/modules/progress.ts [Panneau]

<<< ../../examples/modules/contracts.ts [Jetons]

<<< ../../examples/locale.ts [Langue]

:::

Lancez `pnpm dev:modules` pour modifier [l’application](../examples/modules/main.ts) ou [le panneau](../examples/modules/progress.ts) en local. La section [Chargement et déchargement des modules](modules.md) montre comment annuler un chargement en cours et libérer les ressources à la fermeture du panneau.
