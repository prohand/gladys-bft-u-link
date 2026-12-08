# BFT U-Link

Pilotez vos portails et automatismes BFT équipés de U-Link (carte B-EBA U-Link, application BFT U-Control) depuis Gladys : ouverture, fermeture, arrêt, état et pourcentage d'ouverture, dans vos tableaux de bord et vos scènes.

## Avant de commencer

- Le portail doit déjà fonctionner dans l'**application mobile BFT** (U-Control / U-Link) : il y est installé et répond aux commandes.
- Notez l'**e-mail** et le **mot de passe** de ce compte BFT.
- L'intégration passe par le **cloud BFT** : BFT ne propose pas d'accès local à ses automatismes. Gladys et le portail ont donc besoin d'Internet.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **BFT U-Link** et cliquez sur **Installer**.
3. Attendez que le conteneur démarre : l'intégration apparaît dans la liste.

## Configuration

Dans l'onglet **Configuration** de l'intégration :

| Champ                          | Rôle                                                                                        |
| ------------------------------ | ------------------------------------------------------------------------------------------- |
| E-mail                         | L'e-mail de votre compte BFT.                                                               |
| Mot de passe                   | Le mot de passe de ce compte (conservé dans Gladys, jamais affiché ni écrit dans les logs). |
| Intervalle de rafraîchissement | Fréquence de lecture d'un portail au repos, en secondes (30 par défaut, 10 au minimum).     |

Enregistrez, puis cliquez sur **Tester la connexion** : le bouton affiche le nombre de portails trouvés sur le compte. En cas d'erreur, l'état de la connexion indique la cause (mot de passe refusé, cloud BFT injoignable).

## Ajouter les portails

Ouvrez l'onglet **Découverte** : chaque automatisme du compte BFT y apparaît. Cliquez sur **Ajouter**. Chaque portail devient un appareil de type « volet » avec :

- **Portail** : les boutons ouvrir, arrêter et fermer, et l'état connu (ouvert, fermé, arrêté) ;
- **Ouverture** : le pourcentage d'ouverture lu sur le moteur (0 % fermé, 100 % ouvert). Pour un portail battant, c'est le vantail le plus ouvert.

Un portail au repos est lu à l'intervalle choisi ; après une commande ou pendant un mouvement, il est lu toutes les 10 secondes pour suivre la course jusqu'au bout. Si le portail perd sa connexion au cloud BFT (coupure de courant ou d'Internet), son badge passe à « injoignable ».

## Scènes et tableaux de bord

**Déclencheurs de scène**

- **État du portail changé** : le portail s'est ouvert, fermé, mis en mouvement ou arrêté à mi-course. Filtres : le portail, le nouvel état. Variables : `state` (nouvel état : `open`, `closed`, `moving`, `stopped`), `previous_state` et `position` (ouverture en %).
- **Connexion du portail changée** : le portail a perdu sa connexion au cloud BFT, ou l'a retrouvée. Filtres : le portail, `offline` ou `online`. Variable : `connection`.

**Actions de scène**

- **Commander un portail BFT** : ouvrir, fermer ou arrêter un portail. Résultats : `command` (la commande envoyée) et `sent` (acceptée par le cloud).
- **Lire un portail BFT** : lit tout de suite l'état du portail. Résultats : `state`, `position` et `online`, à utiliser dans une condition de la scène (par exemple « si le portail est encore ouvert à 23 h, le fermer et m'envoyer un message »).

Les commandes classiques des volets de Gladys (ouvrir, fermer, arrêter) fonctionnent aussi dans les scènes.

**Widget de tableau de bord « Portail BFT »**

Il affiche le nom du portail, son ouverture en direct, son état, sa connexion au cloud et les boutons **Ouvrir** (avec confirmation), **Fermer** et **Stop**. Choisissez un portail dans les réglages du widget ; laissé vide avec plusieurs portails, il affiche une ligne d'état par portail.

## Limites

- Pas de position cible : les automatismes BFT n'acceptent que ouvrir, fermer et arrêter.
- Tout passe par le cloud BFT : s'il est en panne, les commandes échouent jusqu'à son retour (l'état de la connexion le signale dans l'onglet Configuration).

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-bft-u-link/issues).
