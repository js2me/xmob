# Tests et débogage {#testing-and-troubleshooting}

Vous pouvez tester la réaction d’un modèle aux nouvelles props ou l’arrêt d’un abonnement sans monter de composant. Pour vérifier l’affichage, exécutez la vue avec les mêmes plugins Vite que l’application. Vous testerez aussi le suivi du JSX, la transformation du constructeur et l’hydratation.

Si vous pouvez reproduire le problème dans le navigateur, ouvrez [xmob dans Chrome DevTools](devtools.md). Sélectionnez le modèle monté, épinglez le champ et répétez les étapes qui le modifient.

## Vérifier qu’une ligne ferme le fichier précédent {#test-a-model-without-a-renderer}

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

`row.update({ file: 'b.ts' })` remplace toutes les props en une opération. Il conserve l’objet de props et supprime `prefix`, absent de l’appel. Le journal affiche donc `open b.ts` et jamais `open src/b.ts`. La dernière ligne `close b.ts` confirme que `destroy()` a arrêté l’abonnement.

Si le modèle a besoin de services, passez `providers` ou un `injector` parent en troisième argument de `createModel`.

## Vérifier qu’un rendu abandonné ne lance aucune opération {#test-preparation-and-activation}

Par défaut, `createModel` appelle `onMount` immédiatement. Avec `{ deferred: true }`, testez les deux chemins d’un moteur de rendu personnalisé. S’il abandonne le modèle, il appelle `destroy()` avant l’activation. S’il valide la vue, il appelle `injector.activate()` puis `destroy()` au démontage. Seul le second modèle doit appeler `start` et `stop`.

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

| Symptôme                                                                 | Points à vérifier                                                                                                                                                                                            |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`xmob() needs Vite`](errors/1.md)                                       | Vérifiez que le [plugin](vite.md) traite le fichier qui importe `component` ou `observer` dans l’application, les tests et la compilation serveur.                                                           |
| L’interface ne se met pas à jour                                         | Lisez le champ dans le JSX. Une valeur primitive copiée à l’initialisation reste figée. Vérifiez que vous écrivez sur l’objet renvoyé par `observable`.                                                      |
| Un composant React garde l’ancien texte                                  | Si la fonction renvoie directement une valeur primitive, activez le [suivi explicite](react.md#explicit-tracking).                                                                                           |
| Un modèle utilise une ancienne prop                                      | Lisez `this.props.id` dans un getter ou dans `autorun`. Le constructeur n’a tourné qu’une fois. Un champ initialisé à partir de `id` garde donc sa première valeur.                                          |
| Le serveur envoie une requête prévue pour le navigateur                  | Vérifiez les appels à `fetch` dans les initialiseurs de champs, les appels dont le résultat est stocké et les clients personnalisés. Lancez la requête dans [`onMount`](ssr.md#custom-startup-with-onmount). |
| [`No context`](errors/8.md)                                              | Appelez `inject` à la construction ou dans `injector.run`, avant le premier `await`.                                                                                                                         |
| [`No provider …`](errors/11.md)                                          | Enregistrez le fournisseur ici ou dans un parent. Vérifiez que les deux côtés utilisent le même objet jeton ou un [jeton partagé](modules.md#independent-bundles).                                           |
| [`Already destroyed`](errors/7.md) ou `Injector destroyed`               | Annulez les rappels en attente. Vérifiez le signal d’annulation du propriétaire avant de lui demander un autre service.                                                                                      |
| [`Circular computed`](errors/3.md) ou [`Circular reaction`](errors/2.md) | Suivez les lectures. Un getter finit-il par se lire lui-même ? Une réaction modifie-t-elle sans cesse l’une de ses entrées ?                                                                                 |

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

Les durées incluent le travail synchrone déclenché par la mise à jour. Modifier une clé de Map exécute son abonné. Le test groupé écrit 20 fois dans une boîte et exécute son abonné une seule fois. Le test des fichiers ajoute ou retire un chemin d’un Set observable et filtre 100 noms de fichiers.

Le test de parcours d’une Map met à jour une clé existante, puis un `computed` additionne les 100 valeurs. Pour `findIndex`, `findLast`, `findLastIndex`, `some` et `every`, le prédicat examine les 100 éléments. L’élément qui permet de conclure se trouve à la fin du parcours ou est absent.

Les mesures couvrent aussi la lecture directe de `computed` avec et sans `keepAlive`, la lecture répétée des dépendances, leur changement d’ordre et les opérations sur les tableaux. Dans le test des prix, un getter additionne les 100 prix après chaque changement. Dans deux autres tests, un seul `autorun` additionne 100 ou 1 000 boîtes indépendantes à chaque exécution.

Pourquoi l’ordre de lecture compte-t-il ? Chaque réaction garde une liste de sources et de versions. Si elle les relit dans le même ordre, xmob réutilise les abonnements et met à jour seulement les versions qui ont changé. La somme parcourt toujours chaque élément. La liste consomme de la mémoire pour chaque dépendance et un autre ordre de lecture peut réduire le gain de temps.

Le chronomètre exclut la préparation, le nettoyage et les assertions. Chaque cas vérifie le résultat et le nombre d’exécutions des abonnés. Une mise à jour manquante fait donc échouer le test.

Comparez les résultats d’une même exécution sur une machine au repos. Si les chiffres sont proches, recommencez. Ces tests mesurent le JavaScript synchrone d’un seul moteur. Mesurez séparément le rendu, les mises à jour du DOM, le démarrage et la mémoire. La CI vérifie à part le comportement et la taille des bundles.

### Résultats d’une exécution {#example-results}

Nous avons comparé la compilation locale de xmob (protocole de graphe 4), MobX 6.16.1 et MobX 7.1.7 sous Linux sur un Intel Core i9-10900. Node.js 24.15.0 et Chrome 158.0.8127.107 sans interface utilisent tous deux V8. Chaque cellule donne le temps médian en nanosecondes pour une opération, réactions synchrones comprises. D’autres tâches utilisaient le processeur pendant les mesures. Cette charge peut expliquer de petits écarts.

| Opération                                                       | Node xmob | Node MobX 6 | Node MobX 7 | Chrome xmob | Chrome MobX 6 | Chrome MobX 7 |
| --------------------------------------------------------------- | --------: | ----------: | ----------: | ----------: | ------------: | ------------: |
| Créer un store et lire un champ                                 |     1,767 |       1,851 |       1,659 |       1,207 |         1,358 |         1,193 |
| Incrémenter sans abonné                                         |       166 |         259 |         211 |         112 |           213 |           156 |
| Incrémenter avec un `autorun`                                   |       290 |         577 |         453 |         213 |           437 |           331 |
| Incrémenter avec `computed` et `autorun`                        |       478 |         981 |         699 |         400 |           666 |           564 |
| Incrémenter avec 100 abonnés                                    |    12,275 |      25,806 |      17,470 |       9,984 |        19,580 |        15,798 |
| Grouper 20 écritures dans une boîte                             |       213 |         920 |         455 |         189 |           885 |           326 |
| Modifier 1 clé de Map sur 100                                   |       209 |         509 |         365 |         195 |           422 |           325 |
| Recalculer la somme de 100 valeurs                              |       853 |       2,261 |       1,753 |         656 |         1,653 |         1,487 |
| Basculer un chemin et filtrer 100 fichiers                      |     1,594 |       2,363 |       2,076 |       1,216 |         1,654 |         1,564 |
| Appliquer map à 100 éléments                                    |     1,073 |       2,123 |       1,701 |         925 |         1,646 |         1,452 |
| Filtrer 100 éléments                                            |     1,582 |       2,779 |       2,311 |       1,379 |         2,194 |         2,091 |
| Trouver le 100ᵉ élément avec `find`                             |     1,407 |       2,439 |       2,028 |       1,125 |         1,932 |         1,816 |
| Exécuter `forEach` sur 100 éléments                             |     1,468 |       2,415 |       2,089 |       1,241 |         2,010 |         1,903 |
| Modifier un prix et sommer 100 prix                             |     8,439 |      11,569 |      10,830 |       6,427 |         9,439 |         8,962 |
| Lire 100 boîtes dans un `autorun`                               |     1,550 |       3,126 |       2,917 |       1,513 |         2,730 |         2,585 |
| Lire 1 000 boîtes dans un `autorun`                             |    18,658 |      27,630 |      26,838 |      15,279 |        24,257 |        23,555 |
| Lire un `computed` sans abonné                                  |        22 |          81 |          53 |          20 |            74 |            47 |
| Lire la somme de 100 boîtes sans abonné                         |       530 |       2,934 |       1,785 |         497 |         3,101 |         1,536 |
| Lire un `computed` avec `keepAlive`                             |         6 |          14 |           8 |           7 |            12 |             9 |
| Inverser l’ordre de lecture de 100 boîtes                       |     4,361 |       3,168 |       2,989 |       4,490 |         2,853 |         2,728 |
| Relire la même boîte après chacune des 100 lectures             |     9,330 |       3,794 |       3,741 |       8,392 |         3,449 |         3,213 |
| Remplacer les 100 éléments d’un tableau                         |    33,071 |       3,835 |       2,008 |      23,355 |         3,491 |         1,768 |
| Exécuter `push` puis `shift` sur 100 éléments                   |     1,524 |       1,741 |       1,081 |       1,006 |         1,225 |           841 |
| Modifier un élément et lancer `findLastIndex` sur 100 éléments  |     1,965 |       2,559 |       2,076 |       1,653 |         1,979 |         1,806 |
| Modifier un élément et lancer `findIndex` sur 100 éléments      |     1,488 |       2,457 |       2,106 |       1,177 |         2,004 |         1,858 |
| Modifier un élément et lancer `findLast` sur 100 éléments       |     2,009 |       2,498 |       2,143 |       1,709 |         1,970 |         1,853 |
| Modifier un élément et lancer `some` sur 100 éléments           |     1,433 |       2,533 |       2,174 |       1,151 |         2,001 |         1,848 |
| Modifier un élément et lancer `every` sur 100 éléments          |     1,455 |       2,522 |       2,175 |       1,167 |         2,022 |         1,876 |
| Modifier une valeur et sommer les 100 valeurs de `Map.values()` |       629 |       9,776 |       9,373 |         581 |         8,500 |         8,483 |
| Comparer la structure de deux Map identiques de 100 entrées     |     2,421 |      22,583 |      21,397 |       2,478 |        19,974 |        19,834 |

Dans les deux environnements, xmob a mis moins de temps que les deux versions de MobX pour modifier une Map et additionner ses valeurs. MobX a été plus rapide pour remplacer les 100 éléments d’un tableau et pour relire la même boîte entre deux autres lectures. Sur les tableaux extensibles ordinaires, xmob déplace les éléments en un seul appel à la méthode native `shift()`.

## Vérifier vos modifications en local {#check-the-repository}

`pnpm check` compile les paquets, vérifie les types et le formatage, exécute les tests et contrôle les limites de taille gzip. `pnpm docs:build` vérifie les types des exemples et construit ce site avec les applications intégrées. Lancez `pnpm docs:serve` pour le prévisualiser sous `/xmob/`.
