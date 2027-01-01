# Chrome DevTools

L’extension **xmob** pour Chrome affiche les actions, les modifications de champs et les démontages de composants. En développement, vous pouvez examiner les [modèles de composants](models.md), les stores et les [services injectés](di.md) même si vous ouvrez DevTools après le démarrage de l’application. Les composants React et Solid de la page apparaissent dans le même arbre.

![Inspection de Review et des champs qui réagissent à pendingOnly](/devtools.png)

## Installer l’extension et ouvrir la démo {#open-the-inspector}

1. Dans **Assets** de la [dernière version](https://github.com/js2me/xmob/releases?q=chrome-extension), téléchargez `xmob-chrome-extension-<version>.zip` et décompressez l’archive. Pour [compiler l’extension depuis les sources](../packages/chrome-extension/README.md), lancez `pnpm build:extension`.
2. Dans Chrome 116 ou une version ultérieure, ouvrez `chrome://extensions`. Activez **Developer mode**, cliquez sur **Load unpacked** et sélectionnez le dossier qui contient `manifest.json`. Pour une compilation locale, choisissez `packages/chrome-extension/dist`.
3. Ouvrez l’application. Sélectionnez l’onglet **xmob** de DevTools ou cliquez sur l’icône xmob épinglée dans Chrome pour ouvrir le panneau latéral. L’arbre des composants nécessite une version de développement.

Lancez `pnpm dev:react` ou `pnpm dev:solid` dans le dépôt xmob. Ouvrez [`FileList`](examples.md#file-review) à l’adresse indiquée dans le terminal et ajoutez `?lang=fr` pour utiliser l’interface en français. L’extension inspecte la page principale. Les exemples intégrés à ce site utilisent des versions de production dans des iframes.

Depuis la version 0.1.1, **Settings** affiche la version installée dans les deux panneaux. Cliquez sur **Release notes** pour ouvrir la page GitHub de cette version dans un nouvel onglet.

## Suivre la modification d’un champ {#follow-a-change}

Dans **Components**, sélectionnez **Review**. L’arbre regroupe les modèles par portée d’injection. Chaque **Row** affiche `props.file` et un numéro d’instance qui reste stable jusqu’au démontage. Appuyez sur **Ctrl+F** ou **Cmd+F** pour chercher par nom, numéro, prop, champ ou méthode.

1. Survolez `pendingOnly` ou placez-y le focus au clavier. Cliquez sur **Watch**, puis **Show reactive links**. Vous verrez la version du champ et les éléments qui le lisent. Pour les champs calculés, l’inspecteur utilise les atomes déjà suivis par xmob. **Visible dependencies** liste les entrées qu’il peut associer aux champs affichés.
2. Cochez un fichier dans l’application et cliquez sur **À vérifier uniquement**. La ligne cochée disparaît. Dans **Activity**, suivez l’appel à `toggleFilter`, la modification de `pendingOnly`, les réactions et le démontage de la ligne. Filtrez les événements par type ou par modèle. Cliquez sur le lien d’un modèle pour examiner une instance encore montée.
3. Dépliez `pendingOnly` dans **Watches** pour voir le passage de `false` à `true`. Le panneau garde jusqu’à 30 aperçus par champ épinglé, ignore les doublons consécutifs et conserve les épingles quand vous changez de modèle. Un champ supprimé apparaît comme indisponible.
4. Ouvrez **Runtime** pour voir le graphe de dépendances partagé, les réactions en attente, la profondeur des actions imbriquées et `enforceActions`. Les clés abrégées sont les noms internes de xmob. La plupart des actions synchrones se terminent entre deux actualisations. Consultez **Activity** pour examiner chaque événement d’un groupe.

## Comparer les appels dans Trace Explorer {#trace-explorer}

En développement avec une version à jour de `@xmob/core`, activez **Capture arguments** et **Capture changes** avant de reproduire le problème. Ces options sont désactivées par défaut. Dans la démo FileList, cliquez deux fois sur **À vérifier uniquement**. Recherchez `toggleFilter`, épinglez le premier appel avec **Pin operation**, sélectionnez le second et ouvrez **Compare**. Comparez les arguments, les champs modifiés et les sites d’appel dans **Stack**.

Dans **Overview**, sélectionnez une réaction et suivez les liens **From** vers les écritures, y compris celles qui passent par une valeur calculée. **notified** indique une notification et **effect** le début de l’effet. Aucun des deux ne confirme un rendu. **Unlinked** affiche les événements sans opération connue dans Activity. **Show all** retire le filtre.

Cliquez sur un champ ou sur **Observable #310** dans **Writes**, **Changes** ou **Activity** pour retrouver les écritures conservées et leurs appels. En développement, consultez les abonnés actuels et le modèle ou store identifié. Dépliez la valeur actuelle ou choisissez **Add to Watches**. En production ou si la référence a expiré, seul l’historique reste disponible.

## Lire une valeur, modifier un champ ou appeler une méthode {#inspect-values-and-methods}

- Dépliez **State** pour explorer les champs propres et hérités du modèle, y compris les clés de type symbole, les objets imbriqués, les tableaux, les Map et les Set. Le panneau charge les grandes branches par lots de 100 lignes. Pour aller plus en profondeur, ouvrez l’objet dans la console.
- Consultez **Props** pour les entrées actuelles et **Providers** pour les services enregistrés ici ou plus haut dans l’arbre. Examiner un fournisseur n’exécute pas sa fabrique.
- Cliquez sur **Read** pour évaluer un getter ou un champ calculé une fois, puis sur **Read again** pour relire sa valeur. L’actualisation automatique ignore les getters ordinaires et les appels de méthodes.
- Utilisez **Edit** pour saisir une valeur JSON dans un champ scalaire modifiable. Les props et les données globales du moteur d’exécution sont en lecture seule.
- Lancez une méthode avec **Call**. Saisissez les arguments JSON séparés par des virgules, par exemple `2, "USD"`, ou laissez le champ vide sans argument. L’extension utilise `runInAction` avec l’injecteur du modèle. Le panneau affiche les résultats des promesses et les exceptions.
- **Copy** crée un instantané de taille limitée sans appeler les getters ordinaires. Le bouton du terminal donne une référence directe dans la console de la page (`$xmob1`, `$xmob2`, etc.). L’objet reste en mémoire tant que vous n’exécutez pas `delete globalThis.$xmob1` pour cette référence ou ne rechargez pas la page.

**Ces commandes s’exécutent dans votre application.** Modifier un champ, lire un getter ou appeler une méthode peut envoyer une requête, enregistrer des données ou changer de page. L’extension ne peut pas annuler ces effets.

## Quels modèles et stores sont visibles ? {#what-the-inspector-can-see}

**Components** affiche les instances actives créées par `component()` ou `createModel()`. Une simple fonction JSX n’a pas de modèle à afficher. L’arbre ignore les rendus abandonnés et ceux du serveur. JavaScript empêche l’accès aux champs `#private` et aux variables locales des fermetures.

Cherchez dans **Runtime** les stores qui appellent `makeObservable` ou `makeAutoObservable` hors d’un contexte d’injection. Donnez un nom à chaque store pour distinguer plusieurs instances.

```ts
import { makeAutoObservable } from '@xmob/core';

class Preferences {
  theme = 'system';
  constructor() {
    makeAutoObservable(this, {}, { name: 'User preferences' });
  }
}

export const preferences = new Preferences();
```

Le registre de développement utilise des références faibles et retire le modèle dès la destruction de sa portée.

En production, **Runtime and Activity available** indique que l’extension peut observer le graphe `@xmob/5` ou `@xmob/4` sans recompiler l’application. **Activity** affiche le début des actions, les écritures sur les valeurs ayant des abonnés et la mise en file des réactions. Une réaction en attente peut ne pas s’exécuter. Les numéros des observables sont propres à la session. Les noms de champs et de méthodes, les événements flow et le cycle de vie des composants nécessitent une version de développement. **Runtime only** indique que le graphe est accessible en lecture sans enregistrement des événements.

## Accès aux onglets et données enregistrées {#access-and-retention}

Cliquer sur l’icône de la barre d’outils donne au panneau latéral un accès temporaire à l’onglet actif. Pour suivre automatiquement les changements d’onglet, autorisez les sites HTTP et HTTPS dans **Settings**. Vous pouvez aussi y révoquer cet accès. Chrome restreint l’accès aux pages internes. L’onglet DevTools lit directement la fenêtre inspectée.

L’extension ajoute l’inspecteur à la page quand vous ouvrez le panneau latéral ou sélectionnez l’onglet **xmob** dans DevTools. Les deux panneaux partagent un seul enregistreur. Dès que le dernier panneau disparaît, l’extension arrête l’enregistrement, rétablit le graphe et retire l’inspecteur. Si Chrome coupe la connexion, le nettoyage a lieu 1,1 seconde après la dernière interrogation.

Un panneau visible vérifie la page toutes les 500 ms. **Watches** peut donc manquer des valeurs intermédiaires. **Pause** suspend les vérifications et **Refresh** prend un échantillon. Pendant l’inspection, la page garde les 256 derniers événements et chaque panneau en affiche jusqu’à 300. Les deux panneaux partagent les arguments. Seul le panneau qui active la capture des modifications reçoit les aperçus des champs. **Clear events** efface la liste et l’appel épinglé du panneau actif.

L’extension exécute localement les scripts fournis, n’envoie aucune requête externe et enregistre seulement le thème choisi. Chaque panneau a sa sélection, son historique de suivi, ses valeurs et ses commandes. Charger un nouveau document les efface.

[Politique de confidentialité de xmob DevTools](../packages/chrome-extension/PRIVACY.md)
