# Tests et débogage {#testing-and-troubleshooting}

Vous pouvez tester la réaction d’un modèle aux nouvelles props ou l’arrêt d’un abonnement sans monter de composant. Pour vérifier l’affichage, exécutez la vue avec les mêmes plugins Vite que l’application. Vous testerez aussi le suivi du JSX, la transformation du constructeur et l’hydratation.

Si vous pouvez reproduire le problème dans le navigateur, ouvrez [xmob dans Chrome DevTools](devtools.md). Sélectionnez le modèle monté, épinglez le champ et répétez les étapes qui le modifient.

## Tester la mise à jour des props et le nettoyage sans rendu {#test-a-model-without-a-renderer}

Dans ce test, le modèle `Row` simule l’ouverture et la fermeture de fichiers. Après le changement des props, cherchez `close src/a.ts` puis `open b.ts` dans le journal. Le nouveau nom doit apparaître sans l’ancien préfixe `src/`.

```ts
import { createModel } from '@xmob/core/model';
import { autorun } from '@xmob/core';
import { expect, test } from 'vitest';

test('updates the same model and stops the subscription on destroy', () => {
  const log: string[] = [];

  class Row {
    constructor(readonly props: { file: string; prefix?: string }) {
      autorun(({ onCleanup }) => {
        const name = (props.prefix ?? '') + props.file;
        log.push('open ' + name);
        onCleanup(() => log.push('close ' + name));
      });
    }
  }

  const row = createModel(Row, { file: 'a.ts', prefix: 'src/' });
  const props = row.model.props;
  try {
    row.update({ file: 'b.ts' });
    expect(row.model.props).toBe(props);
    expect(props.prefix).toBeUndefined();
  } finally {
    row.destroy();
  }

  expect(log).toEqual(['open src/a.ts', 'close src/a.ts', 'open b.ts', 'close b.ts']);
});
```

`row.update` modifie les champs du même objet `props` en une seule action. La clé `prefix` a déjà disparu au prochain passage d’`autorun`. Lorsque `row.destroy()` arrête l’abonnement, la fonction de nettoyage ajoute `close b.ts` au journal.

Si le modèle a besoin de services, passez `providers` ou un `injector` parent en troisième argument de `createModel`.

## Vérifier qu’un rendu abandonné ne lance aucune opération {#test-preparation-and-activation}

Par défaut, [`createModel`](api/create-model.md#parameters) appelle [`onMount`](api/component.md#lifetime) immédiatement. Utilisez `deferred: true` pour différer le démarrage jusqu’à `injector.activate()` et tester deux scénarios.

- Si vous détruisez le modèle `discarded` avant son activation, xmob n’appelle ni `onMount` ni sa fonction de nettoyage.
- Si vous activez le modèle `committed` avant de le détruire, xmob appelle `start` puis `stop` une seule fois chacun.

```ts
import { createModel } from '@xmob/core/model';
import { expect, test, vi } from 'vitest';

test('a discarded model never starts', () => {
  const start = vi.fn();
  const stop = vi.fn();

  class Panel {
    onMount() {
      start();
      return stop;
    }
  }

  const discarded = createModel(Panel, {}, { deferred: true });
  discarded.destroy();
  expect(start).not.toHaveBeenCalled();

  const committed = createModel(Panel, {}, { deferred: true });
  committed.injector.activate();
  committed.destroy();
  expect(start).toHaveBeenCalledTimes(1);
  expect(stop).toHaveBeenCalledTimes(1);
});
```

## Exécuter Vitest avec les plugins Vite de l’application {#test-the-vite-integration}

Si vous avez un fichier `vitest.config.ts` distinct, fusionnez-y la configuration Vite de l’application ou déclarez les mêmes plugins dans les deux fichiers. Pour Solid, chargez les paquets du navigateur dans les tests DOM et ceux du serveur dans les tests SSR.

Les [tests des exemples](../tests/vite-runtime.test.ts) compilent le même JSX en mode production pour React et Solid et cliquent sur les boutons dans chaque version. Le [test à deux bundles](../tests/microfrontends.test.ts) vérifie que l’hôte React et le module Solid compilé à part voient le même état.

## Si un test ou l’interface réagit de façon inattendue {#diagnose-common-failures}

| Symptôme                                                | Points à vérifier                                                                                                                                                                                   |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`xmob() needs Vite`](errors/1.md)                      | Vérifiez que le [plugin](vite.md) traite le fichier qui importe `component` ou `observer` dans l’application, les tests et la compilation serveur.                                                  |
| L’interface ne se met pas à jour                        | Lisez le champ dans le JSX. Une valeur primitive copiée à l’initialisation reste figée. Vérifiez que vous écrivez sur l’objet renvoyé par `observable`.                                             |
| Un composant React garde l’ancien texte                 | Si la fonction renvoie directement une valeur primitive, activez le [suivi explicite](react.md#explicit-tracking).                                                                                  |
| Un modèle utilise une ancienne prop                     | Lisez `this.props.id` dans un getter ou dans `autorun`. Le constructeur n’a tourné qu’une fois. Un champ initialisé à partir de `id` garde donc sa première valeur.                                 |
| Le serveur envoie une requête prévue pour le navigateur | Vérifiez les appels à `fetch` dans les initialiseurs de champs, les appels dont le résultat est stocké et les clients personnalisés. Lancez la requête dans [`onMount`](api/component.md#lifetime). |
| [`No context`](errors/8.md)                             | Appelez `inject.get` dans le constructeur du modèle ou dans `injector.run` avant le premier `await`.                                                                                                |
| [`No provider …`](errors/11.md)                         | Enregistrez le fournisseur ici ou dans un parent. Vérifiez que les deux côtés utilisent le même objet jeton ou un [jeton partagé](modules.md#independent-bundles).                                  |
| [`Already destroyed`](errors/7.md)                      | Annulez les rappels en attente. Vérifiez que `injector.signal.aborted` vaut `false` avant de demander un autre service à l’injecteur.                                                               |
| [`Circular computed`](errors/3.md)                      | Vérifiez si un getter se lit lui-même, directement ou via un autre getter.                                                                                                                          |
| [`Circular reaction`](errors/2.md)                      | Vérifiez si une réaction modifie une de ses entrées ou si deux réactions se relancent mutuellement.                                                                                                 |

## Comprendre une erreur en production {#production-error-codes}

Si le journal indique [`xmob 3`](errors/3.md), un getter calculé a tenté de se lire lui-même. Suivez l’URL à la ligne suivante ou cherchez le numéro dans la [liste des erreurs](errors/index.md). Chaque fiche explique comment reproduire et corriger le problème. Deux prompts facultatifs permettent de demander à une IA un diagnostic ou un correctif.

En développement, le message complet accompagne la même URL. En production, seuls `xmob` et le numéro précèdent l’URL. Les [avertissements de `enforceActions`](actions.md#check-action-boundaries) sont désactivés. Vite et les autres bundlers pour navigateur choisissent le mode via `process.env.NODE_ENV`. Un import direct dans un navigateur sans variable globale `process` utilise le mode production.

Les deux versions conservent les erreurs de votre code et les messages `WHEN_ABORTED`, `WHEN_CANCELLED`, `WHEN_TIMEOUT` et `FLOW_CANCELLED`.

## Comparer les mises à jour de xmob et MobX {#compare-reactivity-with-mobx}

Un `autorun` peut afficher le bon total même si le getter s’est exécuté deux fois. Les [tests de réactivité](../tests/reactivity/computed.test.ts) comptent les appels aux getters et enregistrent chaque `autorun` séparément pour repérer ce travail en trop. Les [tests du cache des mises à jour groupées](../tests/reactivity/computed-batch.test.ts) vérifient aussi l’identité des objets renvoyés avant et après une écriture ainsi que dans des actions imbriquées.

- Exécutez `pnpm build && pnpm exec vitest run tests/reactivity` pour tester xmob.
- La commande `pnpm test:mobx` compile le cœur et exécute les mêmes tests dans trois projets Vitest distincts pour xmob, MobX 6 et MobX 7. [L’adaptateur MobX 7](../scripts/mobx/mobx7.mjs) gère les exports renommés.

Cette commande compare aussi les valeurs, le nombre d’appels des getters et l’historique des exécutions de `autorun` sur 100 [graphes de dépendances générés](../scripts/mobx/graphs.mjs). La moitié des graphes ne lit que des boîtes. Les autres lisent aussi des champs d’objets, des éléments de tableaux et des valeurs de Map, et vérifient l’appartenance à un Set. Pour en tester davantage, exécutez `node scripts/mobx/graphs.mjs 5000` après la compilation. La commande `pnpm compare:mobx` affiche séparément les [différences connues](../scripts/mobx/differences.mjs) entre les bibliothèques.

La CI exécute `pnpm check` et `pnpm test:mobx`. Placez les tests qui nécessitent des fonctions propres à xmob hors de `tests/reactivity`.

## Mesurer le coût d’une mise à jour {#compare-runtime-performance}

Depuis la racine du dépôt, lancez les [tests de performance](../scripts/mobx/cases.mjs) sur votre compilation locale de xmob et les deux versions fixées de MobX.

```sh
pnpm bench
CHROME_BIN=google-chrome pnpm bench
```

La première commande s’exécute dans Node.js. La seconde lance Chrome sans interface avec un profil temporaire. Donnez à `CHROME_BIN` le nom ou le chemin de l’exécutable Chrome.

Le [script de mesure](../scripts/mobx/bench.mjs) compile chaque bibliothèque avec esbuild en mode production. Pour comparer deux instances de `Map` de contenu identique, il utilise `comparer.structural` dans MobX 6 et `compareStructural` dans xmob et MobX 7. Il teste les six ordres possibles pour les trois bibliothèques dans un nouveau processus par mesure. Après au moins 120 ms de préchauffage par cas, il chronomètre sept séries et prend leur médiane. Le tableau donne la médiane de ces six médianes en nanosecondes par opération. Plus elle est basse, plus l’exécution est rapide.

Les durées incluent le travail synchrone des abonnés. La modification d’une clé de `Map` déclenche son abonné. Un lot de 20 écritures dans une même boîte ne le déclenche qu’une fois. Le test de filtrage modifie un `Set` observable et vérifie si chacune des 100 chaînes y figure.

Le test de parcours d’une Map met à jour une clé existante, puis un `computed` additionne les 100 valeurs. Pour `findIndex`, `findLast`, `findLastIndex`, `some` et `every`, le prédicat examine les 100 éléments. L’élément qui permet de conclure se trouve à la fin du parcours ou est absent.

Les mesures portent aussi sur les lectures directes de `computed` avec et sans `keepAlive`, les dépendances répétées ou réordonnées et les opérations sur les tableaux. Un getter additionne les valeurs de `price` de 100 objets après la modification d’un seul champ. Deux autres tests utilisent un seul `autorun` pour additionner 100 ou 1 000 boîtes indépendantes à chaque exécution.

Chaque réaction enregistre les sources qu’elle lit et leurs versions. Lire une même source plusieurs fois ne crée qu’un abonnement, même si la réaction lit d’autres sources entre-temps. Elle réutilise les abonnements quand elle lit les sources dans l’ordre inverse. Calculer la somme nécessite toujours de parcourir tous les éléments.

Les 45 scénarios couvrent 38 opérations du cœur de la bibliothèque et sept tâches applicatives. Dans le test de sélection, chacune des 1 000 lignes possède un indicateur de sélection calculé. Seuls les abonnés de l’ancienne et de la nouvelle ligne sélectionnée doivent réagir. Le test de défilement décale une fenêtre de 20 lignes d’une ligne et additionne les identifiants visibles, sans calcul de mise en page ni rendu.

Le script chronomètre l’opération indiquée sur chaque ligne du tableau. Par exemple, le démarrage et l’arrêt d’un `autorun` comprennent la première lecture de dix boîtes et la désinscription. Le script prépare les données à l’avance, puis vérifie le résultat et le nombre d’exécutions des abonnés après chaque série. Dans le test de `reaction`, l’expression est évaluée à chaque écriture et l’effet s’exécute une fois toutes les dix écritures.

Comparez les résultats d’une même exécution sur une machine au repos. Si les chiffres sont proches, recommencez. Ces tests mesurent le JavaScript synchrone d’un seul moteur. Mesurez séparément le rendu, les mises à jour du DOM, le démarrage et la mémoire. La CI vérifie à part le comportement et la taille des bundles.

### Résultats d’une exécution {#example-results}

Nous avons comparé la compilation locale de xmob (protocole de graphe 4), MobX 6.16.1 et MobX 7.1.11 sous Linux sur un Intel Core i9-10900. Node.js 24.15.0 et Chrome 158.0.8127.107 sans interface utilisent tous deux V8. Chaque cellule donne le temps médian en nanosecondes pour une opération, réactions synchrones comprises. D’autres tâches utilisaient le processeur pendant les mesures. Cette charge peut expliquer de petits écarts.

| Opération                                                       | Node xmob | Node MobX 6 | Node MobX 7 | Chrome xmob | Chrome MobX 6 | Chrome MobX 7 |
| --------------------------------------------------------------- | --------: | ----------: | ----------: | ----------: | ------------: | ------------: |
| Créer un store et lire un champ                                 |     1 746 |       1 881 |       2 170 |       1 288 |         1 403 |         1 333 |
| Incrémenter sans abonné                                         |       174 |         277 |         261 |         139 |           233 |           168 |
| Incrémenter avec un `autorun`                                   |       425 |         615 |         525 |         311 |           452 |           369 |
| Incrémenter avec `computed` et `autorun`                        |       666 |       1 012 |         832 |         501 |           689 |           598 |
| Incrémenter avec 100 abonnés                                    |    16 833 |      27 095 |      18 498 |      14 118 |        20 534 |        15 181 |
| Grouper 20 écritures dans une boîte                             |       310 |       1 050 |         487 |         297 |           884 |           345 |
| Modifier 1 clé de Map sur 100                                   |       299 |         561 |         384 |         305 |           429 |           350 |
| Recalculer la somme de 100 valeurs                              |     1 071 |       2 262 |       1 994 |         841 |         1 736 |         1 625 |
| Modifier un `Set` et filtrer 100 chaînes                        |     1 952 |       2 478 |       2 263 |       1 565 |         1 748 |         1 711 |
| Appliquer map à 100 éléments                                    |     1 264 |       2 174 |       1 877 |       1 119 |         1 723 |         1 580 |
| Filtrer 100 éléments                                            |     1 846 |       2 867 |       2 485 |       1 494 |         2 335 |         2 216 |
| Trouver le 100ᵉ élément avec `find`                             |     1 577 |       2 725 |       2 164 |       1 333 |         2 058 |         1 918 |
| Exécuter `forEach` sur 100 éléments                             |     1 632 |       2 647 |       2 262 |       1 401 |         2 153 |         2 112 |
| Modifier un champ et additionner `price` sur 100 objets         |     9 227 |      12 340 |      12 275 |       6 948 |         9 495 |        10 280 |
| Lire 100 boîtes dans un `autorun`                               |     1 982 |       3 301 |       3 327 |       1 820 |         2 852 |         3 176 |
| Lire 1 000 boîtes dans un `autorun`                             |    17 988 |      29 177 |      30 582 |      17 759 |        25 903 |        28 210 |
| Lire un `computed` sans abonné                                  |        26 |          91 |          67 |          16 |            73 |            64 |
| Lire la somme de 100 boîtes sans abonné                         |       531 |       3 146 |       2 440 |         470 |         3 371 |         2 343 |
| Lire un `computed` avec `keepAlive`                             |         6 |          14 |           8 |           7 |            13 |             9 |
| Inverser l’ordre de lecture de 100 boîtes                       |     2 040 |       3 509 |       3 490 |       2 057 |         2 982 |         3 302 |
| Relire la même boîte après chacune des 100 lectures             |     2 832 |       4 217 |       4 385 |       2 816 |         3 665 |         3 850 |
| Remplacer les 100 éléments d’un tableau                         |     1 078 |       3 925 |       2 143 |         863 |         3 563 |         1 918 |
| Exécuter `push` puis `shift` sur 100 éléments                   |       944 |       1 860 |       1 109 |         797 |         1 389 |           862 |
| Modifier un élément et lancer `findLastIndex` sur 100 éléments  |     2 144 |       2 575 |       2 186 |       1 907 |         2 339 |         1 899 |
| Modifier un élément et lancer `findIndex` sur 100 éléments      |     1 625 |       2 598 |       2 219 |       1 406 |         2 414 |         1 976 |
| Modifier un élément et lancer `findLast` sur 100 éléments       |     2 121 |       2 828 |       2 248 |       1 936 |         2 119 |         1 935 |
| Modifier un élément et lancer `some` sur 100 éléments           |     1 558 |       2 809 |       2 260 |       1 371 |         2 141 |         1 932 |
| Modifier un élément et lancer `every` sur 100 éléments          |     1 613 |       2 627 |       2 167 |       1 443 |         2 165 |         2 072 |
| Modifier une valeur et sommer les 100 valeurs de `Map.values()` |       778 |      10 895 |      10 632 |         774 |         9 194 |         9 227 |
| Comparer la structure de deux Map identiques de 100 entrées     |     3 552 |      25 144 |      22 842 |       3 886 |        21 977 |        20 544 |
| Mettre à jour une chaîne de 20 valeurs `computed`               |     3 625 |       6 402 |       4 789 |       3 680 |         5 349 |         4 451 |
| Actualiser 32 branches `computed` et additionner leurs valeurs  |     7 496 |      10 147 |       7 399 |       7 531 |         8 162 |         6 750 |
| Alterner entre deux groupes de 100 boîtes                       |    33 219 |      14 094 |      15 134 |      28 764 |        13 685 |        13 757 |
| Déclencher l’effet de `reaction` toutes les dix écritures       |       214 |         440 |         317 |         195 |           361 |           275 |
| Démarrer et arrêter un `autorun` qui lit 10 boîtes              |     4 308 |       1 863 |       1 890 |       3 050 |         1 600 |         1 641 |
| Ajouter ou supprimer une clé observée de `Map`                  |       640 |       1 199 |         936 |         521 |           991 |           752 |
| Convertir en profondeur un tableau de 100 objets                |   227 228 |     337 039 |     194 176 |     168 267 |       222 007 |       133 676 |
| Convertir un tableau de 100 objets avec `deep: false`           |     1 237 |       2 712 |       2 127 |       1 206 |         2 332 |         1 996 |
| Recalculer le total et la remise d’un panier de 100 articles    |    17 806 |      26 438 |      24 434 |      15 304 |        19 498 |        18 660 |
| Modifier la recherche et filtrer 1 000 produits                 |   124 749 |     149 915 |     152 524 |     104 616 |       132 371 |       129 506 |
| Changer la ligne sélectionnée parmi 1 000 lignes                |   223 034 |     335 436 |     234 954 |     172 564 |       244 188 |       209 278 |
| Décaler une fenêtre de 20 lignes sur 1 000                      |     8 363 |       3 901 |       3 342 |       6 521 |         2 959 |         2 691 |
| Modifier un champ et valider un formulaire de 20 champs         |     6 147 |       6 077 |       4 352 |       5 421 |         4 761 |         3 834 |
| Mettre à jour 20 cours sur 1 000 en une action                  |     6 558 |      12 181 |       6 798 |       5 377 |         9 027 |         6 311 |
| Copier 100 enregistrements imbriqués avec `toJS`                |   757 956 |     276 294 |     266 473 |     468 336 |       205 684 |       223 820 |

Lors de cette exécution, le temps médian de xmob était inférieur à celui de MobX 7.1.11 dans 38 scénarios sur 45 avec Node.js et dans 36 sur 45 avec Chrome.

Le test de performance de `replace()` porte sur 100 éléments. Un test de compatibilité distinct vérifie que la méthode accepte 150 000 éléments et renvoie les valeurs précédentes.

## Vérifier vos modifications en local {#check-the-repository}

`pnpm check` compile les paquets, vérifie les types et le formatage, exécute les tests et contrôle les limites de taille gzip. `pnpm docs:build` vérifie les types des exemples et construit ce site avec les applications intégrées. La commande compare aussi les pages, les sections, les liens et les exemples dans toutes les langues. Lancez `pnpm docs:serve` pour le prévisualiser sous `/xmob/fr/`.
