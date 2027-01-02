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

Pour [une exception non gérée dans `autorun`](errors/12.md), seule l’URL apparaît en production. En développement, la console affiche le nom de l’abonnement et l’exception d’origine. Passez `onError` pour recevoir cette exception dans les deux modes.

Les deux versions conservent les messages `WHEN_ABORTED`, `WHEN_CANCELLED`, `WHEN_TIMEOUT` et `FLOW_CANCELLED`.

## Comparer les mises à jour de xmob et MobX {#compare-reactivity-with-mobx}

Un `autorun` peut afficher le bon total même si le getter s’est exécuté deux fois. Les [tests de réactivité](../tests/reactivity/computed.test.ts) comptent les appels aux getters et enregistrent chaque `autorun` séparément pour repérer ce travail en trop. Les [tests du cache des mises à jour groupées](../tests/reactivity/computed-batch.test.ts) vérifient aussi l’identité des objets renvoyés avant et après une écriture ainsi que dans des actions imbriquées.

- Exécutez `pnpm build && pnpm exec vitest run tests/reactivity` pour tester xmob.
- La commande `pnpm test:mobx` compile le cœur et exécute les mêmes tests dans trois projets Vitest distincts pour xmob, MobX 6 et MobX 7. [L’adaptateur MobX 7](../scripts/mobx/mobx7.mjs) gère les exports renommés.

Cette commande compare aussi les valeurs, le nombre d’appels des getters et l’historique des exécutions de `autorun` sur 100 [graphes de dépendances générés](../scripts/mobx/graphs.mjs). La moitié des graphes ne lit que des boîtes. Les autres lisent aussi des champs d’objets, des éléments de tableaux et des valeurs de Map, et vérifient l’appartenance à un Set. Pour en tester davantage, exécutez `node scripts/mobx/graphs.mjs 5000` après la compilation. La commande `pnpm compare:mobx` affiche séparément les [différences connues](../scripts/mobx/differences.mjs) entre les bibliothèques.

La CI exécute `pnpm check` et `pnpm test:mobx`. Placez les tests qui nécessitent des fonctions propres à xmob hors de `tests/reactivity`.

### Différences connues {#known-differences}

Ce tableau présente les résultats des dix exemples de `pnpm compare:mobx` avec MobX 6.16.1 et 7.1.11. Les nombres d’appels et les suites de valeurs se rapportent à ces exemples.

| Comportement                                                                                    | xmob                       | MobX 6 / 7                 |
| ----------------------------------------------------------------------------------------------- | -------------------------- | -------------------------- |
| Nouvelle valeur transmise à `equals` lors d’une écriture dans une boîte profonde                | Objet initial              | Copie observable           |
| Appels du getter quand une branche de `computed` change l’ordre des dépendances                 | 2                          | 1                          |
| Appels du setter de `computed` qui s’appelle lui-même une fois                                  | 2                          | 1                          |
| Comparaison structurelle de deux `Map` dont les clés sont des objets distincts de même contenu  | `false`                    | `true`                     |
| Références stables de `push` et `shift` sur un même tableau                                     | `false`                    | `true`                     |
| États lus par `autorun` pendant `[1, 2].fill(3)`                                                | `[1, 2] → [3, 3]`          | `[1, 2] → [3, 2] → [3, 3]` |
| Appel de `sort()` et `reverse()` dans un getter `computed` observé                              | Autorisé                   | Erreur                     |
| Exécutions, lecture initiale comprise, quand `splice` et `sort` laissent les valeurs inchangées | 1                          | 3                          |
| `Number(box)` et `String(total)` pour une boîte contenant `2` et un calcul du triple            | `NaN`, `"[object Object]"` | `2`, `"6"`                 |
| `toJS` copie les propriétés énumérables à clé de type symbole                                   | `false`                    | `true`                     |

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

Pour une réaction qui avait `d` dépendances et effectue `r` lectures, la mise à jour des abonnements prend en moyenne un temps `O(d + r)`. Chaque lecture marque un lien. À la fin de l’exécution, xmob supprime les liens inutilisés en un seul passage. Cette estimation exclut le travail des getters et des fonctions de rappel.

Lors d’une écriture isolée en dehors d’une `action` ou d’une `transaction`, xmob peut vérifier immédiatement la version d’un `computed` partagé. Ce `computed` doit être le seul à lire directement la source, et son lecteur en cache doit être une réaction active. Un seul abonné suffit. Si le résultat reste identique, xmob évite de parcourir les abonnés. L’évaluation reste différée pour les écritures groupées. Si un getter ou un hook planifie une autre réaction pendant cette vérification, xmob place d’abord les abonnés existants dans la file.

Les 45 scénarios couvrent 38 opérations du cœur de la bibliothèque et sept tâches applicatives. Dans le test de sélection, chacune des 1 000 lignes possède un indicateur de sélection calculé. Seuls les abonnés de l’ancienne et de la nouvelle ligne sélectionnée doivent réagir. Le test de défilement décale une fenêtre de 20 lignes d’une ligne et additionne les identifiants visibles, sans calcul de mise en page ni rendu.

Comparer un identifiant partagé à celui de chaque ligne peut encore appeler les 1 000 getters. Pour limiter le calcul aux deux lignes concernées, stockez la clé de la ligne sélectionnée dans une `observable.map` et vérifiez sa présence avec `has(id)`.

```ts
import { autorun, computed, observable } from '@xmob/core';

const selected = observable.map([[0, true]]);
let checks = 0;
const stops = Array.from({ length: 1_000 }, (_, id) => {
  const active = computed(() => {
    checks++;
    return selected.has(id);
  });
  return autorun(() => active.get());
});

checks = 0;
selected.replace([[73, true]]);
console.log(checks); // 2
stops.forEach((stop) => stop());
```

Si plusieurs fonctions ont besoin de la même valeur, une seule `reaction` peut la lire une fois par mise à jour et la transmettre à tout le groupe. Seule la première fonction suit les dépendances. Utilisez des réactions distinctes pour gérer séparément les dépendances, le nettoyage ou les erreurs. Une exception interrompt la boucle.

```ts
import { observable, reaction } from '@xmob/core';

const price = observable.box(10);
const labels = new Array<number>(1_000);
const listeners = new Set(
  Array.from({ length: labels.length }, (_, id) => (value: number) => {
    labels[id] = value;
  }),
);

const stop = reaction(
  () => price.get(),
  (value) => {
    for (const listener of listeners) listener(value);
  },
  { fireImmediately: true },
);

price.set(12);
console.log(labels[999]); // 12
stop();
```

Le script chronomètre l’opération indiquée sur chaque ligne du tableau. Par exemple, le démarrage et l’arrêt d’un `autorun` comprennent la première lecture de dix boîtes et la désinscription. Le script prépare les données à l’avance, puis vérifie le résultat et le nombre d’exécutions des abonnés après chaque série. Dans le test de `reaction`, l’expression est évaluée à chaque écriture et l’effet s’exécute une fois toutes les dix écritures.

Comparez les résultats d’une même exécution sur une machine au repos. Si les chiffres sont proches, recommencez. Ces tests mesurent le JavaScript synchrone d’un seul moteur. Mesurez séparément le rendu, les mises à jour du DOM, le démarrage et la mémoire. La CI vérifie à part le comportement et la taille des bundles.

### Résultats d’une exécution {#example-results}

Nous avons comparé la compilation locale de xmob (protocole de graphe 5), MobX 6.16.1 et MobX 7.1.11 sous Linux sur un Intel Core i9-10900. Node.js 24.15.0 et Chrome 158.0.8127.107 sans interface utilisent tous deux V8. Chaque cellule donne le temps médian en nanosecondes pour une opération, réactions synchrones comprises. D’autres tâches utilisaient le processeur pendant les mesures. Cette charge peut expliquer de petits écarts.

| Opération                                                       | Node xmob | Node MobX 6 | Node MobX 7 | Chrome xmob | Chrome MobX 6 | Chrome MobX 7 |
| --------------------------------------------------------------- | --------: | ----------: | ----------: | ----------: | ------------: | ------------: |
| Créer un store et lire un champ                                 |     1 653 |       1 963 |       1 735 |       1 065 |         1 332 |         1 234 |
| Incrémenter sans abonné                                         |       180 |         281 |         215 |         121 |           217 |           152 |
| Incrémenter avec un `autorun`                                   |       298 |         584 |         444 |         217 |           414 |           337 |
| Incrémenter avec `computed` et `autorun`                        |       490 |       1 000 |         709 |         361 |           665 |           540 |
| Incrémenter avec 100 abonnés                                    |    13 583 |      27 440 |      18 095 |       9 749 |        19 401 |        14 377 |
| Grouper 20 écritures dans une boîte                             |       223 |         952 |         471 |         178 |           862 |           311 |
| Modifier 1 clé de Map sur 100                                   |       244 |         505 |         382 |         209 |           419 |           323 |
| Recalculer la somme de 100 valeurs                              |     1 002 |       2 163 |       1 870 |         731 |         1 606 |         1 528 |
| Modifier un `Set` et filtrer 100 chaînes                        |     1 873 |       2 469 |       2 127 |       1 378 |         1 630 |         1 613 |
| Appliquer map à 100 éléments                                    |     1 167 |       2 112 |       1 738 |       1 034 |         1 586 |         1 498 |
| Filtrer 100 éléments                                            |     1 757 |       2 801 |       2 429 |       1 350 |         2 243 |         2 071 |
| Trouver le 100ᵉ élément avec `find`                             |     1 541 |       2 445 |       2 114 |       1 142 |         1 924 |         1 844 |
| Exécuter `forEach` sur 100 éléments                             |     1 539 |       2 528 |       2 207 |       1 275 |         2 054 |         1 943 |
| Modifier un champ et additionner `price` sur 100 objets         |     6 678 |      11 464 |      12 003 |       5 712 |         8 939 |         9 137 |
| Lire 100 boîtes dans un `autorun`                               |     1 080 |       3 073 |       3 127 |       1 008 |         2 810 |         3 000 |
| Lire 1 000 boîtes dans un `autorun`                             |    12 481 |      27 075 |      28 509 |      10 421 |        24 487 |        27 060 |
| Lire un `computed` sans abonné                                  |        23 |          82 |          60 |          16 |            70 |            59 |
| Lire la somme de 100 boîtes sans abonné                         |       389 |       2 849 |       2 269 |         331 |         3 108 |         2 158 |
| Lire un `computed` avec `keepAlive`                             |         6 |          14 |           8 |           6 |            12 |             9 |
| Inverser l’ordre de lecture de 100 boîtes                       |     1 254 |       3 264 |       3 249 |       1 148 |         2 827 |         3 047 |
| Relire la même boîte après chacune des 100 lectures             |     1 667 |       3 945 |       4 167 |       1 671 |         3 454 |         3 513 |
| Remplacer les 100 éléments d’un tableau                         |     1 463 |       3 845 |       2 118 |         762 |         3 325 |         1 778 |
| Exécuter `push` puis `shift` sur 100 éléments                   |       834 |       1 762 |       1 074 |         596 |         1 217 |           813 |
| Modifier un élément et lancer `findLastIndex` sur 100 éléments  |     1 687 |       2 587 |       2 157 |       1 286 |         1 974 |         1 788 |
| Modifier un élément et lancer `findIndex` sur 100 éléments      |     1 513 |       2 619 |       2 118 |       1 148 |         1 975 |         1 845 |
| Modifier un élément et lancer `findLast` sur 100 éléments       |     1 666 |       2 617 |       2 159 |       1 319 |         1 951 |         1 857 |
| Modifier un élément et lancer `some` sur 100 éléments           |     1 468 |       2 536 |       2 110 |       1 150 |         1 953 |         1 789 |
| Modifier un élément et lancer `every` sur 100 éléments          |     1 544 |       2 532 |       2 145 |       1 207 |         1 963 |         1 943 |
| Modifier une valeur et sommer les 100 valeurs de `Map.values()` |       648 |      10 182 |      10 177 |         538 |         8 389 |         8 493 |
| Comparer la structure de deux Map identiques de 100 entrées     |     3 527 |      21 451 |      22 062 |       3 473 |        19 850 |        19 505 |
| Mettre à jour une chaîne de 20 valeurs `computed`               |     2 875 |       6 587 |       4 545 |       2 474 |         4 800 |         4 098 |
| Actualiser 32 branches `computed` et additionner leurs valeurs  |     5 042 |       9 552 |       7 265 |       4 347 |         7 478 |         6 412 |
| Alterner entre deux groupes de 100 boîtes                       |     9 372 |      13 780 |      14 263 |       7 948 |        12 114 |        12 878 |
| Déclencher l’effet de `reaction` toutes les dix écritures       |       121 |         408 |         306 |         106 |           328 |           254 |
| Démarrer et arrêter un `autorun` qui lit 10 boîtes              |     1 180 |       1 781 |       1 791 |       1 096 |         1 528 |         1 563 |
| Ajouter ou supprimer une clé observée de `Map`                  |       614 |       1 124 |         958 |         482 |           823 |           724 |
| Convertir en profondeur un tableau de 100 objets                |   147 983 |     251 258 |     196 744 |      97 790 |       194 399 |       129 029 |
| Convertir un tableau de 100 objets avec `deep: false`           |     1 354 |       2 340 |       2 122 |       1 241 |         2 050 |         1 875 |
| Recalculer le total et la remise d’un panier de 100 articles    |    13 192 |      23 817 |      23 435 |      11 448 |        17 536 |        17 673 |
| Modifier la recherche et filtrer 1 000 produits                 |   115 611 |     141 340 |     147 128 |      83 908 |       119 675 |       122 328 |
| Changer la ligne sélectionnée parmi 1 000 lignes                |   173 214 |     281 516 |     236 077 |     124 630 |       230 107 |       199 500 |
| Décaler une fenêtre de 20 lignes sur 1 000                      |     2 007 |       3 602 |       3 249 |       1 593 |         2 622 |         2 550 |
| Modifier un champ et valider un formulaire de 20 champs         |     2 705 |       5 757 |       4 107 |       2 313 |         4 017 |         3 490 |
| Mettre à jour 20 cours sur 1 000 en une action                  |     5 573 |       9 862 |       6 630 |       4 702 |         8 173 |         5 801 |
| Copier 100 enregistrements imbriqués avec `toJS`                |   201 762 |     236 149 |     247 283 |     140 345 |       187 034 |       199 038 |

Lors de cette exécution, le temps médian de xmob était inférieur à celui des deux versions de MobX (6.16.1 et 7.1.11) dans les 45 scénarios, aussi bien avec Node.js qu’avec Chrome.

Lors d’une seconde exécution avec la même compilation, xmob a de nouveau obtenu le meilleur temps dans les 45 scénarios sur les deux environnements. Pour chaque scénario, nous avons divisé le temps le plus court des deux versions de MobX par celui de xmob. La moyenne géométrique de ces rapports atteint 1,73× dans Node.js et 1,81× dans Chrome pour le tableau ci-dessus, puis respectivement 1,78× et 1,82× lors de la seconde exécution.

Le test de performance de `replace()` porte sur 100 éléments. Un test de compatibilité distinct vérifie que la méthode accepte 150 000 éléments et renvoie les valeurs précédentes.

## Mesurer la taille du cœur {#bundle-size}

Les 65 exports de `@xmob/core`, injection de dépendances comprise, occupent **8 000 octets** après compression gzip. La limite est de **8 ko (8 000 octets)**. Cette mesure exclut les adaptateurs pour les frameworks.

À la racine du dépôt, lancez `pnpm build`, puis `pnpm size`. Le [script de vérification](../scripts/size.mjs) utilise esbuild pour regrouper et minifier le code au format ESM pour ES2022, puis le compresse avec gzip au niveau 9.

## Vérifier vos modifications en local {#check-the-repository}

`pnpm check` compile les paquets, vérifie les types et le formatage, exécute les tests et contrôle les limites de taille gzip. `pnpm docs:build` vérifie les types des exemples et construit ce site avec les applications intégrées. La commande compare aussi les pages, les sections, les liens et les exemples dans toutes les langues. Lancez `pnpm docs:serve` pour le prévisualiser sous `/xmob/fr/`.
