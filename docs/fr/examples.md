# Exemples interactifs {#live-examples}

Cochez deux fichiers. Le compteur indique **3 à vérifier**. Cliquez sur **À vérifier uniquement** pour ne garder que ces trois fichiers à l’écran. Essayez aussi dans l’onglet Solid. Changer d’onglet ou cliquer sur **Réinitialiser** décoche toutes les cases.

<script setup>
import Examples from '../components/Examples.vue'
</script>

<Examples />

## JSX commun à React et Solid {#file-review}

Les versions React et Solid partagent le même [JSX](../examples/file-list.tsx) et les mêmes [modèles](../examples/review.ts). Seul le point d’entrée change.

Les instances de `Row` reçoivent [la même instance de `ReviewedFiles`](scopes.md#dependency-injection) du modèle parent `Review`. Le filtrage peut démonter `Row` sans réinitialiser le service.

::: code-group

<<< ../../examples/file-list.tsx [Vue commune]

<<< ../../examples/review.ts [Modèles]

<<< ../../examples/locale.ts [Langue]

<<< ../../examples/react/main.tsx [Entrée React]

<<< ../../examples/solid/main.tsx [Entrée Solid]

:::

Lancez `pnpm dev:react` ou `pnpm dev:solid` en local. Le guide des [modèles de composants](models.md) explique la mise à jour des props et l’accès au modèle parent.

<div id="connect-a-microfrontend"></div>

## État du module après reconnexion {#connect-a-module}

Dans l’onglet **Modules**, cliquez une fois sur **Vérifier le fichier suivant**, puis cochez **Connecter le panneau de suivi**.

Cliquez deux fois de plus sur **Vérifier le fichier suivant**, puis déconnectez et reconnectez le module. La valeur partagée reste à 3. La nouvelle instance de `Progress` repart de 0.

::: code-group

<<< ../../examples/modules/main.ts [Application]

<<< ../../examples/modules/progress.ts [Panneau]

<<< ../../examples/modules/contracts.ts [Jetons]

<<< ../../examples/locale.ts [Langue]

:::

Lancez `pnpm dev:modules` pour tester [l’application](../examples/modules/main.ts) et [le module](../examples/modules/progress.ts) en local. Consultez le [guide des modules](modules.md) pour l’annulation et le nettoyage.
