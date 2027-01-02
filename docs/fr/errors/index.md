# Codes d’erreur {#error-codes}

L’erreur `xmob #3` en production correspond au message `Circular computed` en développement. Cliquez sur un code pour voir un exemple qui reproduit l’erreur et une correction testée.

Chaque page propose deux prompts en anglais. Copiez **Diagnose** pour chercher la cause sans modifier les fichiers ou **Fix** pour demander un correctif avec des tests. Précisez comment reproduire l’erreur et retirez les données sensibles de la trace d’appels avant de la partager.

## Composants et état {#views-and-reactivity}

| Code                | Message en développement    | Points à vérifier                                                              |
| ------------------- | --------------------------- | ------------------------------------------------------------------------------ |
| [`xmob #1`](1.md)   | `xmob() needs Vite`         | Vérifiez que la configuration Vite qui charge le composant inclut `xmob()`.    |
| [`xmob #2`](2.md)   | `Circular reaction`         | Repérez l’écriture qui relance la même réaction.                               |
| [`xmob #3`](3.md)   | `Circular computed`         | Suivez les lectures du getter jusqu’à ce qu’elles reviennent à ce même getter. |
| [`xmob #4`](4.md)   | `No setter`                 | Cherchez une affectation à une propriété en lecture seule.                     |
| [`xmob #5`](5.md)   | `No observable`             | Vérifiez l’objet et le nom du champ transmis à l’écouteur.                     |
| [`xmob #6`](6.md)   | `Already observable`        | Cherchez un deuxième ajout du même champ.                                      |
| [`xmob #12`](12.md) | `Uncaught error in autorun` | Vérifiez les données lues par la fonction au moment de l’erreur.               |

## Injection de dépendances {#dependency-injection}

| Code                | Message en développement | Points à vérifier                                                                             |
| ------------------- | ------------------------ | --------------------------------------------------------------------------------------------- |
| [`xmob #7`](7.md)   | `Already destroyed`      | Repérez le rappel exécuté après `destroy()`.                                                  |
| [`xmob #8`](8.md)   | `No context`             | Cherchez un appel à `inject` après `await` ou dans une fonction de rappel exécutée plus tard. |
| [`xmob #9`](9.md)   | `Already resolved …`     | Repérez la première demande du jeton avant le remplacement du fournisseur.                    |
| [`xmob #10`](10.md) | `Circular …`             | Suivez la chaîne des fournisseurs qui dépendent les uns des autres.                           |
| [`xmob #11`](11.md) | `No provider …`          | Vérifiez l’identité du jeton et l’endroit où vous l’avez enregistré.                          |

Pour les codes 9 à 11, le message de production omet le nom du jeton. Reproduisez l’erreur en développement pour voir le nom ou la description du jeton. La section [Tests et débogage](/fr/testing.md#production-error-codes) explique comment le mode de compilation influe sur les erreurs, les avertissements et les messages d’annulation.
