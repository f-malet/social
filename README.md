stop# social

Réseau social type Twitter on-chain : contrats Solidity (Hardhat 3) dans `back/`, front Next.js (wagmi + Reown AppKit) dans `front/`.

Cinq contrats :

- `Social` : profils, posts, votes, retweets et modération ;
- `DM` : messagerie privée chiffrée de bout en bout ;
- `Donations` : dons en SOC d'un auteur à un autre, 5 % brûlés au profit de la trésorerie ;
- `SocialToken` : le token SOC, acheté et revendu en USDC à prix fixe (1 SOC = 0,001 USDC) ;
- `Boosts` : met un tweet en avant pendant 24 h contre 100 SOC brûlés.

`DM`, `Donations` et `Boosts` lisent `Social` pour vérifier que l'utilisateur est inscrit, et se déploient donc après lui. `SocialToken` a besoin de l'adresse d'un contrat USDC : un faux USDC (`MockUSDC`) en local, l'USDC de Circle sur Base Sepolia et Base.

## Le token SOC dans le front

- **Page Portefeuille** (`/wallet`, lien « Portefeuille · N SOC » dans le header) :
  - soldes USDC et SOC du compte connecté ;
  - **acheter** des SOC en USDC en une seule transaction : une signature *permit* (EIP-2612, sans gas) autorise SocialToken à prendre les USDC, puis `buyWithPermit`. Le domaine de signature (nom, version) est lu sur le contrat USDC, car MockUSDC et l'USDC de Circle ne l'exposent pas de la même façon ;
  - **revendre** des SOC contre des USDC (`redeem`), une seule transaction, sans autorisation puisque le contrat brûle les SOC de l'appelant. Le champ est limité à 3 décimales (0,001 SOC = la plus petite unité d'USDC), pour que rien ne soit perdu à l'arrondi ;
  - en local, un bouton « Obtenir 100 USDC de test » (`MockUSDC.mint`) ; ailleurs, un lien vers le faucet de Circle.
- **🚀 sous chaque tweet visible** : met le tweet en avant 24 h pour 100 SOC brûlés (signature *permit* sur les SOC, puis `boostWithPermit`). Un tweet déjà en avant est prolongé de 24 h.
- **Bloc « Dons » des profils** : sur le profil de quelqu'un d'autre, donner des SOC (signature *permit* puis `donateWithPermit`). Un aperçu indique ce que la personne reçoit après les 5 % brûlés ; le bloc affiche le nombre de dons reçus et le total net reçu.
- **Section « Mis en avant »** en haut de l'accueil : `getActiveBoosts(3)`, le plus récent d'abord, sans les tweets masqués depuis. Rafraîchie toutes les 15 s, une mise en avant expirée disparaît d'elle-même.
- **Carte « Trésorerie »** sur `/wallet`, visible seulement par l'owner de SocialToken : USDC détenus, réserve (due aux détenteurs de SOC, jamais retirable), excédent (revenu des SOC brûlés), et retrait de l'excédent vers une adresse choisie à chaque fois (`withdrawSurplus`). Masquer la carte n'est que du confort : le contrat refuse tout autre compte (`onlyOwner`).
- Limite : la signature *permit* (v, r, s) marche avec un compte classique (MetaMask, compte importé), pas avec un *smart wallet* (Coinbase Smart Wallet, Safe).

## Comment le déploiement est organisé

Les contrats se déploient avec Hardhat Ignition. Chaque contrat a son petit module dans `back/ignition/modules/`, et un module global par environnement les assemble pour tout déployer en une commande :

| Module | Rôle |
| --- | --- |
| `Social.ts`, `DM.ts`, `Token.ts`, `Donations.ts`, `MockUSDC.ts` | Un module par brique. `Token.ts` déploie `SocialToken` et `Boosts` et reçoit l'adresse de l'USDC en paramètre (`usdc`) ; `Donations.ts` s'appuie sur `Token.ts`. |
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
Donations: alice → carol 100.0 SOC (5 % burned)
```

Il ne se lance qu'une fois par chaîne : la seconde fois, il échoue dès l'inscription d'alice (`AlreadyRegistered`). Pour recommencer, redémarrer le nœud et redéployer.

### 3. Configurer et lancer le front

Si un contrat a été modifié, resynchroniser les ABI dans le front (lit `back/artifacts`, donc après `npx hardhat compile`) :

```shell
cd front
npm run sync-abi
```

Créer ou vérifier `front/.env.local` :

```shell
NEXT_PUBLIC_REOWN_PROJECT_ID=<id_projet_reown>
NEXT_PUBLIC_SOCIAL_ADDRESS=<adresse_de_Social>
NEXT_PUBLIC_SOCIAL_DEPLOY_BLOCK=0
NEXT_PUBLIC_DM_ADDRESS=<adresse_de_DM>
NEXT_PUBLIC_DM_DEPLOY_BLOCK=0
NEXT_PUBLIC_DONATIONS_ADDRESS=<adresse_de_Donations>
NEXT_PUBLIC_DONATIONS_DEPLOY_BLOCK=0
NEXT_PUBLIC_USDC_ADDRESS=<adresse_de_MockUSDC>
NEXT_PUBLIC_SOC_ADDRESS=<adresse_de_SocialToken>
NEXT_PUBLIC_BOOSTS_ADDRESS=<adresse_de_Boosts>
```

Sur un nœud fraîchement démarré, le déploiement depuis le compte #0 donne toujours les mêmes adresses, donc ce fichier n'a en général pas besoin d'être modifié :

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
- **Jamais de `--reset` sur un vrai réseau** : les contrats déjà déployés y restent, Ignition les redéploierait à de nouvelles adresses.
- Si une transaction échoue en route (gas, RPC), relancer exactement la même commande : Ignition reprend là où il s'est arrêté.

### 5. Tester

- Récupérer des USDC de test sur faucet.circle.com (réseau Base Sepolia) pour acheter des SOC.
- Le front ne sait pas encore viser Base Sepolia : la suite (chaîne choisie par variable d'environnement, adresses synchronisées, lecture des logs par tranches, Vercel) est décrite dans [deploiement.md](deploiement.md).

## Évolutions prévues

### Photos sur IPFS

Le texte des posts reste on-chain ; les photos, trop lourdes pour la blockchain, vont sur IPFS via un service d'hébergement (Pinata).

1. Le navigateur appelle une route Next.js (`src/app/api/upload-url/route.ts`) avec l'adresse de l'utilisateur et une signature de son wallet.
2. La route vérifie la signature et que l'adresse est inscrite (`authors(address)`), puis demande à Pinata un **lien d'envoi temporaire** : une seule image, taille limitée, quelques minutes.
3. Le navigateur envoie la photo **directement à Pinata** avec ce lien. Elle ne passe jamais par le serveur.
4. Pinata renvoie le CID, que le front ajoute au post (`ipfs://…`) ; le CID n'est pas compté dans la limite de 160 caractères.
5. À l'affichage, le front montre l'image via une passerelle IPFS.

La clé Pinata (`PINATA_JWT`, sans préfixe `NEXT_PUBLIC_`) reste côté serveur. Si la route tombe, seul l'ajout de photos est bloqué. Un post masqué cache son image, et on peut arrêter d'héberger le fichier sur Pinata.

### Hashtags et vue par hashtag

Un post peut contenir des hashtags (`#web3`), et une vue dédiée affiche le fil d'un hashtag, en plus du fil général, du fil des abonnements et du profil.

- Le texte d'un post n'est pas filtrable on-chain : un `string` dans un événement ne peut pas servir de filtre. Le contrat doit donc émettre un événement par hashtag, par exemple `PostTagged(bytes32 indexed tag, uint indexed id)`, où `tag` est le hash du hashtag normalisé (en minuscules).
- Le front extrait les hashtags du texte et les passe au contrat avec le post. Le nombre de hashtags par post est limité, pour borner le gas.
- La vue d'un hashtag lit les événements `PostTagged` filtrés par ce hash, par tranches de blocs comme le reste du fil.

## Tests des contrats

```shell
cd back
npx hardhat test
```


claude --resume 9dbdacef-0bf3-427a-8527-ce90f57cc5b0