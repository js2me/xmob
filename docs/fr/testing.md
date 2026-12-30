# Tests et débogage {#testing-and-troubleshooting}

Vous pouvez tester la réaction d’un modèle aux nouvelles props ou l’arrêt d’un abonnement sans monter de composant. Pour vérifier l’affichage, exécutez la vue avec les mêmes plugins Vite que l’application. Vous testerez aussi le suivi du JSX, la transformation du constructeur et l’hydratation.

Si vous pouvez reproduire le problème dans le navigateur, ouvrez [xmob dans Chrome DevTools](devtools.md). Sélectionnez le modèle monté, épinglez le champ et répétez les étapes qui le modifient.

## Tester la mise à jour des props et le nettoyage sans rendu {#test-a-model-without-a-renderer}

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

`update` remplace toutes les props en une seule opération et conserve l’objet de props. Vérifiez que les clés omises disparaissent avant la prochaine exécution de l’effet et que `destroy()` met fin au dernier abonnement.

Si le modèle a besoin de services, passez `providers` ou un `injector` parent en troisième argument de `createModel`.

## Vérifier qu’un rendu abandonné ne lance aucune opération {#test-preparation-and-activation}

Avec `deferred: true`, testez le cas d’un rendu abandonné. Ni `onMount` ni sa fonction de nettoyage ne doivent s’exécuter pour un modèle abandonné. Pour un modèle monté, chacun doit s’exécuter une seule fois. Par défaut, `createModel` appelle `onMount` immédiatement.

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

Les durées incluent le travail synchrone des abonnés. La modification d’une clé de `Map` déclenche son abonné. Un lot de 20 écritures dans une même boîte ne le déclenche qu’une fois. Le test de filtrage modifie un `Set` observable et vérifie si chacune des 100 chaînes y figure.

Le test de parcours d’une Map met à jour une clé existante, puis un `computed` additionne les 100 valeurs. Pour `findIndex`, `findLast`, `findLastIndex`, `some` et `every`, le prédicat examine les 100 éléments. L’élément qui permet de conclure se trouve à la fin du parcours ou est absent.

Les mesures portent aussi sur les lectures directes de `computed` avec et sans `keepAlive`, les dépendances répétées ou réordonnées et les opérations sur les tableaux. Un getter additionne les valeurs de `price` de 100 objets après la modification d’un seul champ. Deux autres tests utilisent un seul `autorun` pour additionner 100 ou 1 000 boîtes indépendantes à chaque exécution.

Chaque réaction enregistre les sources qu’elle lit et leurs versions. Lire une même source plusieurs fois ne crée qu’un abonnement, même si la réaction lit d’autres sources entre-temps. Elle réutilise les abonnements quand elle lit les sources dans l’ordre inverse. Calculer la somme nécessite toujours de parcourir tous les éléments.

Le chronomètre exclut la préparation, le nettoyage et les assertions. Chaque cas vérifie le résultat et le nombre d’exécutions des abonnés. Une mise à jour manquante fait donc échouer le test.

Comparez les résultats d’une même exécution sur une machine au repos. Si les chiffres sont proches, recommencez. Ces tests mesurent le JavaScript synchrone d’un seul moteur. Mesurez séparément le rendu, les mises à jour du DOM, le démarrage et la mémoire. La CI vérifie à part le comportement et la taille des bundles.

### Résultats d’une exécution {#example-results}

Nous avons comparé la compilation locale de xmob (protocole de graphe 4), MobX 6.16.1 et MobX 7.1.11 sous Linux sur un Intel Core i9-10900. Node.js 24.15.0 et Chrome 158.0.8127.107 sans interface utilisent tous deux V8. Chaque cellule donne le temps médian en nanosecondes pour une opération, réactions synchrones comprises. D’autres tâches utilisaient le processeur pendant les mesures. Cette charge peut expliquer de petits écarts.

| Opération                                                       | Node xmob | Node MobX 6 | Node MobX 7 | Chrome xmob | Chrome MobX 6 | Chrome MobX 7 |
| --------------------------------------------------------------- | --------: | ----------: | ----------: | ----------: | ------------: | ------------: |
| Créer un store et lire un champ                                 |     1,624 |       1,834 |       1,739 |       1,102 |         1,307 |         1,189 |
| Incrémenter sans abonné                                         |       163 |         271 |         221 |         121 |           208 |           158 |
| Incrémenter avec un `autorun`                                   |       381 |         582 |         450 |         297 |           407 |           352 |
| Incrémenter avec `computed` et `autorun`                        |       608 |         975 |         682 |         459 |           642 |           536 |
| Incrémenter avec 100 abonnés                                    |    15,164 |      25,498 |      17,423 |      13,559 |        18,725 |        14,871 |
| Grouper 20 écritures dans une boîte                             |       289 |         903 |         448 |         284 |           814 |           322 |
| Modifier 1 clé de Map sur 100                                   |       301 |         501 |         390 |         283 |           395 |           323 |
| Recalculer la somme de 100 valeurs                              |     1,057 |       2,142 |       1,771 |         817 |         1,593 |         1,508 |
| Modifier un `Set` et filtrer 100 chaînes                        |     1,885 |       2,351 |       2,079 |       1,464 |         1,623 |         1,592 |
| Appliquer map à 100 éléments                                    |     1,209 |       2,103 |       1,743 |       1,025 |         1,560 |         1,456 |
| Filtrer 100 éléments                                            |     1,732 |       2,788 |       2,382 |       1,443 |         2,285 |         2,145 |
| Trouver le 100ᵉ élément avec `find`                             |     1,682 |       2,397 |       2,125 |       1,312 |         1,927 |         1,796 |
| Exécuter `forEach` sur 100 éléments                             |     1,647 |       2,524 |       2,131 |       1,374 |         2,031 |         1,884 |
| Modifier un champ et additionner `price` sur 100 objets         |     9,058 |      11,758 |      12,121 |       6,812 |         9,195 |         9,160 |
| Lire 100 boîtes dans un `autorun`                               |     1,903 |       3,009 |       3,223 |       1,759 |         2,737 |         2,926 |
| Lire 1 000 boîtes dans un `autorun`                             |    18,043 |      26,852 |      28,360 |      16,068 |        24,275 |        27,086 |
| Lire un `computed` sans abonné                                  |        24 |          83 |          62 |          15 |            72 |            58 |
| Lire la somme de 100 boîtes sans abonné                         |       464 |       3,176 |       2,303 |         427 |         3,081 |         2,227 |
| Lire un `computed` avec `keepAlive`                             |         6 |          15 |           7 |           6 |            12 |             9 |
| Inverser l’ordre de lecture de 100 boîtes                       |     1,971 |       3,303 |       3,361 |       1,849 |         2,843 |         3,059 |
| Relire la même boîte après chacune des 100 lectures             |     2,689 |       3,903 |       4,193 |       2,277 |         3,431 |         3,657 |
| Remplacer les 100 éléments d’un tableau                         |     1,014 |       3,951 |       2,036 |         731 |         3,285 |         1,756 |
| Exécuter `push` puis `shift` sur 100 éléments                   |       956 |       1,812 |       1,089 |         695 |         1,259 |           795 |
| Modifier un élément et lancer `findLastIndex` sur 100 éléments  |     2,071 |       2,492 |       2,077 |       1,693 |         1,909 |         1,795 |
| Modifier un élément et lancer `findIndex` sur 100 éléments      |     1,529 |       2,570 |       2,106 |       1,232 |         1,969 |         1,824 |
| Modifier un élément et lancer `findLast` sur 100 éléments       |     2,069 |       2,673 |       2,212 |       1,754 |         1,931 |         1,852 |
| Modifier un élément et lancer `some` sur 100 éléments           |     1,506 |       2,484 |       2,110 |       1,252 |         1,896 |         1,864 |
| Modifier un élément et lancer `every` sur 100 éléments          |     1,554 |       2,472 |       2,204 |       1,258 |         2,008 |         1,861 |
| Modifier une valeur et sommer les 100 valeurs de `Map.values()` |       744 |       9,610 |       9,776 |         673 |         8,262 |         8,675 |
| Comparer la structure de deux Map identiques de 100 entrées     |     3,499 |      21,224 |      20,638 |       3,579 |        19,884 |        19,439 |

Lors de ces mesures, le temps médian de xmob était inférieur à celui de MobX 7.1.11 pour chacune des 30 opérations dans les deux environnements. Le test de performance de `replace()` porte sur 100 éléments. Un test de compatibilité distinct vérifie que la méthode accepte 150 000 éléments et renvoie les valeurs précédentes.

## Vérifier vos modifications en local {#check-the-repository}

`pnpm check` compile les paquets, vérifie les types et le formatage, exécute les tests et contrôle les limites de taille gzip. `pnpm docs:build` vérifie les types des exemples et construit ce site avec les applications intégrées. Lancez `pnpm docs:serve` pour le prévisualiser sous `/xmob/`.
