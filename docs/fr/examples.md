# Exemples interactifs {#live-examples}

<script setup>
import Examples from '../components/Examples.vue'
import ReactTables from '../components/ReactTables.vue'
</script>

## Pourquoi les cases restent-elles cochées après le filtrage ? {#file-review}

Cochez `src/router.ts`, puis cliquez sur **À vérifier uniquement**. La ligne disparaît, mais le nom du fichier reste dans le modèle. Désactivez le filtre pour retrouver la case cochée.

<Examples />

Les instances de `Row` reçoivent [la même instance de `ReviewedFiles`](scopes.md#dependency-injection) du modèle parent `Review`. Le filtrage peut démonter `Row` sans réinitialiser le service.

Les versions React et Solid partagent le même [JSX](../examples/file-list.tsx) et les mêmes [modèles](../examples/review.ts). Seul le point d’entrée change. Changer d’onglet ou cliquer sur **Réinitialiser** crée une nouvelle liste.

:::: details Code pour React et Solid

::: code-group

<<< ../../examples/file-list.tsx [Vue commune]

<<< ../../examples/review.ts [Modèles]

<<< ../../examples/locale.ts [Langue]

<<< ../../examples/react/main.tsx [Entrée React]

<<< ../../examples/solid/main.tsx [Entrée Solid]

:::

Lancez `pnpm dev:react` ou `pnpm dev:solid` en local. Le guide des [modèles de composants](models.md) explique la mise à jour des props et l’accès au modèle parent.

::::

<div id="connect-a-microfrontend"></div>

## Quel compteur repart de zéro à la reconnexion ? {#connect-a-module}

L’application compte tous les clics sur **+1**. Le module ne compte que les clics depuis sa connexion.

Cliquez sur **+1**, puis sur **Connecter le module** et de nouveau sur **+1**. L’application affiche `2` et le module `1`. Déconnectez le module, puis reconnectez-le.

<Examples modules />

L’application affiche toujours `2`. À chaque connexion, une nouvelle instance de `Progress` mémorise le compteur de l’application dans `startedAt`. En soustrayant cette valeur du total, le module repart de `0`.

:::: details Code de l’application et du module

::: code-group

<<< ../../examples/modules/main.ts [Application]

<<< ../../examples/modules/progress.ts [Module]

<<< ../../examples/modules/contracts.ts [Jetons]

<<< ../../examples/modules/index.html [HTML]

<<< ../../examples/locale.ts [Langue]

:::

Lancez `pnpm dev:modules` pour tester [l’application](../examples/modules/main.ts) et [le module](../examples/modules/progress.ts) en local. Consultez le [guide des modules](modules.md) pour l’annulation et le nettoyage.

::::

## React et 10 000 lignes — MobX 7 et xmob {#react-table}

Déplacez le curseur et passez de **MobX 7** à **xmob**. À chaque modification de `threshold`, le graphique parcourt 60 instances de `ObservableMap` de 10 000 entrées chacune, soit 600 000 lectures par mise à jour.

<ReactTables />

Choisissez **Table** et modifiez une cellule. Chaque `Row` a son propre `observer`. La table conserve 10 000 entrées en mémoire et affiche les lignes visibles et jusqu’à six lignes supplémentaires de chaque côté. Changer de bibliothèque réinitialise les données.

Ajoutez une ligne avec **Insert at start** ou **Insert at end**. Déplacez-la en faisant glisser ⠿ ou avec les boutons ↑ et ↓.

::: code-group

<<< ../../examples/react-table/mobx.tsx [MobX 7]

<<< ../../examples/react-table/xmob.tsx [xmob]

<<< ../../examples/react-table/stock.tsx [stock.tsx]

<<< ../../examples/react-table/table.tsx [table.tsx]

:::
