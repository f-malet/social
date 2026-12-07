# Social

[![CI](https://github.com/f-malet/social/actions/workflows/ci.yml/badge.svg)](https://github.com/f-malet/social/actions/workflows/ci.yml)

Réseau social type Twitter on-chain : contrats Solidity (Hardhat 3) dans `back/`, front Next.js (wagmi + Reown AppKit) dans `front/`.

**Démo en ligne** : https://social-rho-rose.vercel.app (Base Sepolia, contrats listés dans [deploiement.md](deploiement.md#déploiement-base-sepolia-2026-12-08)).

Six contrats :

- `Social` : profils, posts, réponses, hashtags, mentions, votes, retweets et modération ;
- `DM` : messagerie privée chiffrée de bout en bout ;
- `Follows` : abonnements entre comptes (100 au plus par compte) ;
- `Donations` : dons en SOC d'un auteur à un autre, une commission (5 % au départ, réglable par l'owner jusqu'à 50 %) brûlée au profit de la trésorerie ;
- `SocialToken` : le token SOC, acheté et revendu en USDC à prix fixe (1 SOC = 0,001 USDC) ;
- `Boosts` : met un tweet en avant contre des SOC brûlés (24 h pour 100 SOC au déploiement ; l'owner règle le prix entre 100 et 5 000 SOC et la durée entre 12 h et 7 jours).

`DM`, `Follows`, `Donations` et `Boosts` lisent `Social` pour vérifier que l'utilisateur est inscrit, et se déploient donc après lui. `SocialToken` a besoin de l'adresse d'un contrat USDC : un faux USDC (`MockUSDC`) en local, l'USDC de Circle sur Base Sepolia et Base.

## Le token SOC dans le front

- **Page Portefeuille** (`/wallet`, lien « Portefeuille · N SOC » dans le header) :
  - soldes USDC et SOC du compte connecté ;
  - **acheter** des SOC en USDC en une seule transaction : une signature *permit* (EIP-2612, sans gas) autorise SocialToken à prendre les USDC, puis `buyWithPermit`. Le domaine de signature (nom, version) est lu sur le contrat USDC, car MockUSDC et l'USDC de Circle ne l'exposent pas de la même façon ;
  - **revendre** des SOC contre des USDC (`redeem`), une seule transaction, sans autorisation puisque le contrat brûle les SOC de l'appelant. Le champ est limité à 3 décimales (0,001 SOC = la plus petite unité d'USDC), pour que rien ne soit perdu à l'arrondi ;
  - en local, un bouton « Obtenir 100 USDC de test » (`MockUSDC.mint`) ; ailleurs, un lien vers le faucet de Circle.
- **🚀 sous chaque tweet visible** : met le tweet en avant contre des SOC brûlés (signature *permit* sur les SOC, puis `boostWithPermit`). Un tweet déjà en avant est prolongé d'autant. Le prix et la durée sont lus dans le contrat. **3 tweets au plus en avant en même temps** : quand les places sont prises, le bouton refuse avant la signature et indique quand une place se libère.
- **Page `/admin`** (owner) : bloc « Mises en avant » pour changer le prix et la durée. Les mises en avant en cours ne changent pas.
- **Bloc « Dons » des profils** : sur le profil de quelqu'un d'autre, donner des SOC (signature *permit* puis `donateWithPermit`). Un aperçu indique ce que la personne reçoit après la commission brûlée ; le bloc liste les dons reçus (en vert, +net) et envoyés (en rouge, −brut), avec un filtre Tous / Reçus / Envoyés.
- **Section « Mis en avant »** en haut de l'accueil : `getActiveBoosts()`, celui qui finit le plus tard d'abord, sans les tweets masqués depuis. Rafraîchie toutes les minutes, une mise en avant expirée disparaît d'elle-même.
- **Carte « Trésorerie »** sur `/wallet`, visible seulement par l'owner de SocialToken : USDC détenus, réserve (due aux détenteurs de SOC, jamais retirable), excédent (revenu des SOC brûlés), et retrait de l'excédent vers une adresse choisie à chaque fois (`withdrawSurplus`). Masquer la carte n'est que du confort : le contrat refuse tout autre compte (`onlyOwner`).
- Limite : la signature *permit* (v, r, s) marche avec un compte classique (MetaMask, compte importé), pas avec un *smart wallet* (Coinbase Smart Wallet, Safe).

## Comment le déploiement est organisé

Les contrats se déploient avec Hardhat Ignition. Chaque contrat a son petit module dans `back/ignition/modules/`, et un module global par environnement les assemble pour tout déployer en une commande :

| Module | Rôle |
| --- | --- |
| `Social.ts`, `DM.ts`, `Follows.ts`, `Token.ts`, `Donations.ts` | Un module par brique. `Token.ts` déploie `SocialToken` et `Boosts` et reçoit l'adresse de l'USDC en paramètre (`usdc`) ; `Donations.ts` s'appuie sur `Token.ts`. |
| `Local.ts` | **Chaîne locale.** Déploie tout, `MockUSDC` compris, en une commande. |
| `Deploy.ts` | **Vrais réseaux** (Base Sepolia, Base). Même module pour tous : seul le fichier de paramètres change, avec l'adresse de l'USDC de Circle sur ce réseau. |

Pourquoi deux modules globaux et pas un seul :

- En local, l'USDC n'existe pas : il faut déployer `MockUSDC` dans la même exécution et donner directement ce contrat à `SocialToken`. Un paramètre Ignition ne peut contenir qu'une valeur connue d'avance, pas un contrat déployé dans la même exécution ; `Local.ts` déclare donc lui-même `SocialToken` et `Boosts`.
- Sur un vrai réseau, l'USDC existe déjà : `Deploy.ts` réutilise `Token.ts` tel quel, et l'adresse vient du fichier `ignition/parameters/<réseau>.json`.

Ce qu'Ignition fait pour nous :

- **L'ordre** : il déploie chaque contrat après ceux dont il dépend, et passe les adresses aux constructeurs. `Social` n'est déployé qu'une fois, même s'il est utilisé par plusieurs modules.
- **La reprise** : il note ce qu'il a déployé dans `ignition/deployments/chain-<chainId>/`. Relancer la même commande ne redéploie que ce qui manque (après un échec, ou après l'ajout d'un contrat au module).
- **Le piège** : un contrat est identifié par son module, par exemple `LocalModule#SocialToken`. Sur un même réseau, toujours déployer avec le même module global, sinon Ignition croit à un nouveau contrat et le redéploie.

## Lancer le projet en local

Prérequis : Node.js et MetaMask (ou un autre wallet) dans le navigateur.

### 0. Installer les dépendances (une seule fois)

```shell
cd back && npm install
cd ../front && npm install
```

### Raccourci : blockchain + déploiement en une commande

Dans un premier terminal, à laisser ouvert :

```shell
cd back
npm run chain        # nœud local + déploiement de tous les contrats (ignition/modules/Local.ts)
npm run chain:seed   # idem, puis données de démo (voir l'étape 2)
```

Le script démarre le nœud, déploie les six contrats, affiche leurs adresses et garde le nœud ouvert (Ctrl+C pour l'arrêter). On passe ensuite directement à l'étape 3.

Les étapes 1 et 2 ci-dessous font la même chose à la main.

### 1. Lancer la blockchain locale

Dans un premier terminal, à laisser ouvert :

```shell
cd back
npx hardhat node
```

Le nœud écoute sur `http://127.0.0.1:8545` (chain id `31337`) et affiche 20 comptes de test pré-crédités en ETH, avec leurs clés privées.

### 2. Compiler et déployer les contrats

Dans un second terminal :

```shell
cd back
npx hardhat compile
npx hardhat ignition deploy ignition/modules/Local.ts --network localhost --reset
```

- Répondre `y` quand Ignition demande de confirmer le déploiement.
- `--reset` efface l'ancien état de `ignition/deployments/chain-31337/` : indispensable après chaque redémarrage du nœud, sinon Ignition croit les contrats déjà déployés sur une chaîne qui a été remise à zéro.
- Les adresses sont affichées en fin de commande et enregistrées dans `ignition/deployments/chain-31337/deployed_addresses.json`.
- `Local.ts` impose l'ordre Social, DM, MockUSDC, SocialToken, Boosts, Donations (option `after`). Sur un nœud neuf, les adresses sont donc toujours les mêmes (tableau de l'étape 3).

Optionnel, pour peupler la chaîne :

```shell
npx hardhat run scripts/seed-local.ts
```

- Le script lit les adresses dans `deployed_addresses.json` : rien à lui passer.
- Il crée 3 profils (alice, bob, carol), 12 tweets, des votes, un tweet masqué et 4 retweets.
- Il donne 1 000 USDC de test à chacun ; alice achète 10 USDC de SOC, bob 5 USDC, puis bob met en avant le tweet n°0 (100 SOC brûlés) et alice donne 100 SOC à carol (5 brûlés, 95 reçus).
- Il affiche à la fin les soldes, la réserve et l'excédent de la trésorerie, les tweets en avant et le don :

```
alice  990.0 USDC, 9900.0 SOC
bob    995.0 USDC, 4900.0 SOC
carol  1000.0 USDC, 95.0 SOC
Treasury: reserve 14.895 USDC, surplus 0.105 USDC
Boosted tweets: #0
Donations: alice → carol 100.0 SOC (fee 5 % burned)
```

Il ne se lance qu'une fois par chaîne : la seconde fois, il échoue dès l'inscription d'alice (`AlreadyRegistered`). Pour recommencer, redémarrer le nœud et redéployer.

### 3. Configurer et lancer le front

Si un contrat a été modifié, resynchroniser les ABI dans le front (lit `back/artifacts`, donc après `npx hardhat compile`) :

```shell
cd front
npm run sync-abi
```

Créer ou vérifier `front/.env.local`. Le modèle complet, commenté, est dans `front/.env.example` (`cp .env.example .env.local`, puis renseigner l'id Reown) :

```shell
NEXT_PUBLIC_REOWN_PROJECT_ID=<id_projet_reown>
NEXT_PUBLIC_CHAIN_ID=31337                  # facultatif : 31337 (local) par défaut, 84532 pour Base Sepolia
NEXT_PUBLIC_RPC_URL=                        # facultatif en local : sur Base Sepolia, https://base-sepolia.g.alchemy.com/v2/<clé> (Alchemy payant)
NEXT_PUBLIC_SITE_URL=http://localhost:3000  # facultatif en local : l'URL Vercel une fois en ligne
NEXT_PUBLIC_LOGS_BLOCK_RANGE=               # facultatif : blocs lus par appel eth_getLogs (illimité en local, 50 000 par défaut, 1000000 avec Alchemy payant ou Tenderly)
```

Les adresses des contrats ne sont pas dans `.env.local` : le front les lit dans `front/src/config/deployments.ts`, un fichier commité, généré à partir des déploiements Ignition (adresse et bloc de déploiement de chaque contrat, pour chaque chaîne) :

```shell
cd front
npm run sync-deployments   # à relancer seulement si les adresses changent (modification de Local.ts, nouveau déploiement)
```

Sur un nœud fraîchement démarré, le déploiement depuis le compte #0 donne toujours les mêmes adresses, déjà présentes dans `deployments.ts` :

| Contrat | Adresse |
| --- | --- |
| `Social` | `0x5FbDB2315678afecb367f032d93F642f64180aa3` |
| `DM` | `0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512` |
| `MockUSDC` | `0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0` |
| `SocialToken` | `0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9` |
| `Boosts` | `0xDc64a140Aa3E981100a9becA4E685f962f0cF6C9` |
| `Donations` | `0x5FC8d32690cc91D4c39d9d3abcBD16989F875707` |

Puis lancer le serveur de dev :

```shell
npm run dev
```

Le front est disponible sur [http://localhost:3000](http://localhost:3000).

### 4. Configurer le wallet

Dans MetaMask :

1. Ajouter le réseau : RPC `http://127.0.0.1:8545`, chain id `31337`, symbole `ETH`.
2. Importer un compte de test à partir d'une clé privée affichée par `npx hardhat node`.
   Le seed utilise les comptes à partir du #1 : nommer les comptes MetaMask en conséquence.

   | Compte Hardhat | Adresse | Rôle |
   | --- | --- | --- |
   | #0 | `0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266` | déploiement, owner de la trésorerie (sans profil) |
   | #1 | `0x70997970C51812dc3A010C7d01b50e0d17dc79C8` | alice |
   | #2 | `0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC` | bob |
   | #3 | `0x90F79bf6EB2c4f870365E785982E1f101E93b906` | carol |
3. Après chaque redémarrage du nœud : Paramètres → Avancé → **Effacer les données d'activité**, sinon MetaMask garde des nonces périmés et les transactions échouent.

## Récapitulatif

| Terminal | Dossier | Commande |
| --- | --- | --- |
| 1 | `back/` | `npm run chain` (ou `npm run chain:seed`) |
| 2 | `front/` | `npm run sync-abi` (si un contrat a changé) puis `npm run dev` |

À la main, sans le raccourci :

| Terminal | Dossier | Commande |
| --- | --- | --- |
| 1 | `back/` | `npx hardhat node` |
| 2 | `back/` | `npx hardhat ignition deploy ignition/modules/Local.ts --network localhost --reset` |
| 2 | `back/` | `npx hardhat run scripts/seed-local.ts` (optionnel) |
| 2 | `front/` | `npm run sync-abi` (si un contrat a changé) puis `npm run dev` |

## Déployer sur un vrai réseau (Base Sepolia)

Le réseau `baseSepolia` (chain id `84532`) est déclaré dans `back/hardhat.config.ts`. Pour Base, il suffira d'ajouter un réseau `base` et un fichier `ignition/parameters/base.json` ; la procédure est la même.

### 1. Préparer un wallet de déploiement

- Créer un compte **dédié au déploiement** dans MetaMask (pas son compte personnel). Il devient l'owner de `SocialToken`, le seul à pouvoir retirer l'excédent de la trésorerie.
- L'alimenter en ETH Base Sepolia avec un faucet (Alchemy ou Coinbase) : c'est le gas des déploiements, quelques centimes de test suffisent.

### 2. Ranger les secrets dans le keystore Hardhat (une seule fois)

`hardhat.config.ts` ne contient aucun secret : il appelle `configVariable("NOM")`, que Hardhat résout au moment où le réseau est utilisé, en lisant le **keystore**, un fichier chiffré par un mot de passe et rangé hors du projet. Rien ne se retrouve donc dans Git ni en clair sur le disque.

```shell
cd back
npx hardhat keystore set BASE_SEPOLIA_RPC_URL       # https://base-sepolia.g.alchemy.com/v2/<clé_alchemy>
npx hardhat keystore set BASE_SEPOLIA_PRIVATE_KEY   # clé privée du wallet de déploiement
npx hardhat keystore set ETHERSCAN_API_KEY          # clé API etherscan.io, pour vérifier les contrats
```

- La première commande fait choisir le mot de passe du keystore ; Hardhat le redemandera à chaque déploiement.
- `npx hardhat keystore list` affiche les noms enregistrés (jamais les valeurs).
- Une seule clé Etherscan suffit : l'API V2 d'Etherscan couvre aussi Basescan.

### 3. Vérifier l'adresse de l'USDC

`ignition/parameters/base-sepolia.json` donne au module `Token.ts` l'adresse de l'USDC de test de Circle sur Base Sepolia :

```json
{ "TokenModule": { "usdc": "0x036CbD53842c5426634e7929541eC2318f3dCF7e" } }
```

La comparer avant de déployer avec la page « USDC Contract Addresses » de la documentation de Circle (developers.circle.com). `SocialToken` ne peut plus changer d'USDC une fois déployé.

### 4. Déployer et vérifier les contrats

```shell
cd back
npx hardhat ignition deploy ignition/modules/Deploy.ts --network baseSepolia --parameters ignition/parameters/base-sepolia.json --verify
```

- `--network baseSepolia` : le réseau de `hardhat.config.ts`, avec le RPC et la clé du keystore.
- `--parameters` : le fichier qui donne l'adresse de l'USDC.
- `--verify` : publie le code source sur Basescan, pour que tout le monde puisse lire les contrats sur sepolia.basescan.org.
- Les 5 adresses (Social, DM, Donations, SocialToken, Boosts) sont affichées et enregistrées dans `ignition/deployments/chain-84532/`. Ce dossier est à **commiter** : c'est la trace du déploiement, et Ignition en a besoin pour reprendre ou compléter.
- Puis, pour que le front connaisse ces adresses et leurs blocs de déploiement : `cd ../front && npm run sync-deployments`. La chaîne `84532` apparaît dans `src/config/deployments.ts` (l'adresse de l'USDC est reprise de l'argument du constructeur de SocialToken). Commiter ce fichier avec `chain-84532/`.
- **Jamais de `--reset` sur un vrai réseau** : les contrats déjà déployés y restent, Ignition les redéploierait à de nouvelles adresses.
- Si une transaction échoue en route (gas, RPC), relancer exactement la même commande : Ignition reprend là où il s'est arrêté.

### 5. Tester

- Récupérer des USDC de test sur faucet.circle.com (réseau Base Sepolia) pour acheter des SOC.
- Le front vise Base Sepolia avec :

  ```shell
  NEXT_PUBLIC_CHAIN_ID=84532
  NEXT_PUBLIC_RPC_URL=https://base-sepolia.g.alchemy.com/v2/<clé>
  NEXT_PUBLIC_LOGS_BLOCK_RANGE=1000000
  ```

  Le front lit les événements par tranches de `NEXT_PUBLIC_LOGS_BLOCK_RANGE` blocs, et la plupart des RPC gratuits refusent les grandes tranches (Alchemy gratuit : 10 blocs, dRPC : 100) ou limitent le débit (Tenderly public). Le site en ligne utilise Alchemy Pay As You Go, avec une clé restreinte au domaine du site et une limite de dépense de 5 $ par mois. Le choix du RPC, les mesures et la commande `curl` pour tester un fournisseur sont dans [deploiement.md](deploiement.md#lecture-des-événements--le-choix-du-rpc). Si une tranche est refusée, le site affiche un message qui nomme la plage et la variable à réduire.

## Design et thème

- Mise en page en 3 colonnes (`front/src/components/AppShell.tsx`) : menu à gauche, contenu au centre, tendances à droite à partir de 1 280 px ; menu d'icônes seul entre 768 et 1 279 px ; sur mobile, une barre en haut et une barre de navigation en bas.
- Icônes : [lucide-react](https://lucide.dev).
- **Aucune couleur dans les composants**, seulement des classes :
  - `front/src/styles/theme.css` : la palette (variables CSS), en clair et en sombre (selon le réglage du système). **C'est le seul fichier à modifier pour changer les couleurs.**
  - `front/src/app/globals.css` : transforme la palette en classes Tailwind (`bg-surface`, `text-muted`, `text-accent`, `text-soc`…) et définit les éléments communs (`panel`, `btn-primary`, `btn-secondary`, `input`, `tab`, `chip`, `stat`, `action-*`, `bubble-*`, `avatar-*`…).
- Autre thème : copier le bloc `:root` de `theme.css` sous `:root[data-theme="nom"]`, changer les valeurs, puis ajouter `data-theme="nom"` sur `<html>` dans `front/src/app/layout.tsx`. Un exemple, `ocean`, est déjà dans le fichier.
- Le favicon (`front/src/app/icon.svg`) est une image : ses deux couleurs sont à reporter à la main si l'accent change.

## Photos de profil

- Sur son propre profil, « Ajouter une photo » : le navigateur recadre et réduit l'image (256 × 256), le wallet signe un message, la route serveur `front/src/app/api/avatar/route.ts` dépose l'image sur IPFS via Pinata et renvoie son CID, puis une transaction l'enregistre dans Social (`setAvatar`).
- La clé Pinata reste sur le serveur : elle n'est jamais envoyée au navigateur. La route n'accepte que les comptes inscrits, avec une signature de moins de 5 minutes.
- À configurer dans `front/.env.local` (et dans Vercel) :
  - `PINATA_JWT` : clé d'API créée sur app.pinata.cloud (API Keys), avec le droit d'écrire des fichiers. Secrète, **sans** préfixe `NEXT_PUBLIC_`.
  - `RPC_URL_SERVER` (en ligne) : le RPC de la route serveur. La clé Alchemy du front est limitée aux domaines du site, et Alchemy refuse alors les appels d'un serveur (pas d'en-tête `Origin`). Créer une deuxième app dans le même compte Alchemy, filtrée sur les adresses des contrats (onglet Security), et mettre son URL ici. Secrète, **sans** `NEXT_PUBLIC_`. Inutile en local.
  - `NEXT_PUBLIC_IPFS_GATEWAY` : la passerelle dédiée affichée sur la page Gateways de Pinata (`https://<nom>.mypinata.cloud`). Vide, les photos passent par `https://ipfs.io`, plus lente.
- Sans `PINATA_JWT`, tout le reste fonctionne ; seul l'envoi de photo répond qu'il n'est pas configuré.

## Hashtags

Un post peut contenir jusqu'à 5 hashtags (`#web3`, lettres sans accent, chiffres et `_`, au moins une lettre, 32 caractères au plus, casse ignorée).

- C'est le contrat `Social` qui les extrait du texte dans `createPost` et les range dans un index on-chain : `nom → [(id du post, date)]`. Pas d'événement à parcourir : la page d'un hashtag lit directement ses derniers ids.
- Dans le front, les hashtags sont cliquables et mènent à `/tag/<nom>`. La page **Tendances** (`/trends`) affiche les 5 hashtags les plus utilisés sur les 7 derniers jours.
- Les règles et le coût en gas sont détaillés dans [specs.md](specs.md).

## Réponses

On peut répondre à un post, sur un seul niveau : une réponse est rattachée à un post autonome, et on ne répond pas à une réponse (le bouton 💬 d'une réponse mène à son parent).

- Une réponse est un post comme les autres pour le contrat `Social` (votes, retweets, hashtags), avec l'id de son parent. Le parent garde la liste de ses réponses (`getReplies`).
- Si le parent est masqué, ses réponses sont considérées comme masquées : plus de votes, de retweets ni de boost.
- Dans le front, les réponses ne sont pas dans le fil : le bouton 💬 d'un post les déplie sous lui, avec le formulaire pour répondre. Elles apparaissent aussi dans le profil, sur les pages de hashtag et sur la page du post (`/post/<id>`, lien sur son id).

## Mentions

Un post peut citer jusqu'à 3 comptes avec `@pseudo` (casse ignorée).

- C'est le contrat `Social` qui repère les mentions dans le texte. Pour chaque pseudo inscrit, il émet l'événement `Mentioned(postId, user)` ; rien n'est stocké.
- Dans le front, les mentions sont cliquables et mènent au profil. Chaque profil a un onglet **Mentions** qui liste les posts qui le citent (lus dans ces événements).

## Abonnements

On peut suivre jusqu'à 100 comptes, et se désabonner à tout moment.

- Les abonnements sont dans un contrat à part, `Follows`, qui lit `Social` pour vérifier les inscriptions. `Social` approche de la taille maximale d'un contrat (19,2 Ko sur 24 Ko), et un contrat déployé ne se modifie pas : on étend l'application en ajoutant un contrat à côté.
- Sur chaque profil : « X abonnés · Y abonnements » et un bouton **Suivre** (« Abonné », « Se désabonner » au survol).
- Sur l'accueil, deux onglets : **Tous**, le fil chronologique de tout le monde, sans algorithme, et **Abonnements**, les posts et retweets des comptes suivis.

## Tests des contrats

```shell
cd back
npx hardhat test
```


## Licence

MIT, voir [LICENSE](LICENSE). Les contrats portent la même licence (`SPDX-License-Identifier: MIT`).
