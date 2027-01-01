# Exemples interactifs {#live-examples}

<script setup>
import Examples from '../components/Examples.vue'
import ReactTables from '../components/ReactTables.vue'
</script>

## Pourquoi les cases restent-elles cochées après le filtrage ? {#file-review}

La pull request contient cinq fichiers. Cochez `src/router.ts`, puis activez **À vérifier uniquement**. La ligne disparaît, mais le nom du fichier reste visible dans **Fichiers cochés dans le modèle**.

<Examples />

Désactivez le filtre. La ligne réapparaît avec sa case cochée.

Quand vous cochez un fichier, le [service partagé de la liste](scopes.md#dependency-injection) ajoute son chemin à `ReviewedFiles.paths`. xmob suit les modifications de cet ensemble et met à jour le compteur. Le chemin reste dans l’ensemble même quand le filtre masque la ligne. À la création de la nouvelle ligne, son modèle `Row` retrouve le chemin et rétablit la coche.

Les versions React et Solid partagent le même [JSX](../examples/file-list.tsx) et les mêmes [modèles](../examples/review.ts). Seul le point d’entrée change. Changer d’onglet ou cliquer sur **Réinitialiser** crée une nouvelle liste.

:::: details Code pour React et Solid

::: code-group

<<< ../../examples/review.ts [Modèles]

<<< ../../examples/file-list.tsx [Liste de fichiers]

<<< ../../examples/react/main.tsx [Entrée React]

<<< ../../examples/solid/main.tsx [Entrée Solid]

<<< ../../examples/locale.ts [Traductions]

:::

Lancez `pnpm dev:react` ou `pnpm dev:solid` en local. Le guide des [modèles de composants](models.md) explique la mise à jour des props et l’accès au modèle parent.

::::

<div id="connect-a-microfrontend"></div>

## Quel compteur repart de zéro à la reconnexion ? {#connect-a-module}

L’application compte tous les clics sur **+1**. Le module ne compte que les clics depuis sa connexion.

Cliquez sur **+1**, puis sur **Connecter le module** et de nouveau sur **+1**. L’application affiche `2` et le module `1`.

<Examples modules />

Déconnectez le module, puis reconnectez-le. Le compteur de l’application reste à `2` et celui du module repart de `0`.

À chaque connexion, xmob crée une nouvelle instance de `Progress` qui mémorise le compteur de l’application dans `startedAt`. Pour compter les clics sur **+1** depuis la connexion, le module soustrait `startedAt` du total.

:::: details Code de l’application et du module

::: code-group

<<< ../../examples/modules/progress.ts [Module]

<<< ../../examples/modules/main.ts [Application]

<<< ../../examples/modules/contracts.ts [Jetons]

<<< ../../examples/modules/index.html [HTML]

<<< ../../examples/locale.ts [Traductions]

:::

Lancez `pnpm dev:modules` pour tester [l’application](../examples/modules/main.ts) et [le module](../examples/modules/progress.ts) en local. Consultez le [guide des modules](modules.md) pour l’annulation et le nettoyage.

::::

## React et 10 000 lignes — MobX 7 et xmob {#react-table}

Déplacez le curseur **Stock threshold** pour modifier le seuil de stock. Chaque barre indique combien de produits avaient un stock inférieur à ce seuil ce jour-là. Passez de **MobX 7** à **xmob** et comparez la vitesse de mise à jour du graphique.

À chaque modification de `threshold`, l’application vérifie le stock de 10 000 produits sur 60 jours. Elle lit 600 000 valeurs dans 60 instances de `ObservableMap`.

<ReactTables />

Choisissez **Table** et modifiez une cellule. Chaque `Row` a son propre `observer`. La table conserve 10 000 entrées en mémoire et affiche les lignes visibles et jusqu’à six lignes supplémentaires de chaque côté. Changer de bibliothèque réinitialise les données.

Ajoutez une ligne avec **Insert at start** ou **Insert at end**. Déplacez-la en faisant glisser ⠿ ou avec les boutons ↑ et ↓.

::: code-group

<<< ../../examples/react-table/mobx.tsx [MobX 7]

<<< ../../examples/react-table/xmob.tsx [xmob]

<<< ../../examples/react-table/stock.tsx [stock.tsx]

<<< ../../examples/react-table/table.tsx [table.tsx]

:::
