stop# social

Réseau social type Twitter on-chain : contrats Solidity (Hardhat 3) dans `back/`, front Next.js (wagmi + Reown AppKit) dans `front/`.

Trois contrats :

- `Social` : profils, posts, votes, retweets et modération ;
- `DM` : messagerie privée chiffrée de bout en bout ;
- `Donations` : dons en ETH d'un auteur à un autre.

`DM` et `Donations` lisent `Social` pour vérifier que l'utilisateur est inscrit, et se déploient donc après lui.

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
npm run chain        # nœud local + déploiement de Social, DM et Donations
npm run chain:seed   # idem, puis profils, tweets, votes et retweets de démo (alice, bob, carol)
```

Le script démarre le nœud, déploie les trois contrats, affiche leurs adresses et garde le nœud ouvert (Ctrl+C pour l'arrêter). On passe ensuite directement à l'étape 3.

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
npx hardhat ignition deploy ignition/modules/DM.ts --network localhost --reset
npx hardhat ignition deploy ignition/modules/Donations.ts --network localhost
```

- Le module `DM.ts` déploie `Social` puis `DM`, et `Donations.ts` ajoute `Donations` en réutilisant le même `Social`. Lancés dans cet ordre, sur un nœud neuf, les trois contrats ont toujours les mêmes adresses.
- Pas de `--reset` sur la seconde commande : il effacerait le déploiement de `Social` et `DM`.
- Répondre `y` quand Ignition demande de confirmer le déploiement.
- `--reset` est nécessaire après chaque redémarrage du nœud : sinon Ignition réutilise l'ancien état de `ignition/deployments/chain-31337/` qui ne correspond plus à la chaîne.
- Les adresses déployées sont affichées en fin de commande et enregistrées dans `ignition/deployments/chain-31337/deployed_addresses.json` (clés `SocialModule#Social`, `DMModule#DM` et `DonationsModule#Donations`).

Optionnel, pour peupler la chaîne avec quelques profils, tweets, votes et retweets (alice, bob, carol) :

```shell
SOCIAL_ADDRESS=<adresse_de_Social> npx hardhat run scripts/seed-local.ts
```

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
```

Sur un nœud fraîchement démarré, les déploiements depuis le compte #0 donnent toujours les mêmes adresses, donc ce fichier n'a en général pas besoin d'être modifié :

| Contrat | Adresse |
| --- | --- |
| `Social` | `0x5FbDB2315678afecb367f032d93F642f64180aa3` |
| `DM` | `0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512` |
| `Donations` | `0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0` |

Puis lancer le serveur de dev :

```shell
npm run dev
```

Le front est disponible sur [http://localhost:3000](http://localhost:3000).

### 4. Configurer le wallet

Dans MetaMask :

1. Ajouter le réseau : RPC `http://127.0.0.1:8545`, chain id `31337`, symbole `ETH`.
2. Importer un compte de test à partir d'une clé privée affichée par `npx hardhat node`.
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
| 2 | `back/` | `npx hardhat ignition deploy ignition/modules/DM.ts --network localhost --reset` |
| 2 | `back/` | `npx hardhat ignition deploy ignition/modules/Donations.ts --network localhost` |
| 2 | `front/` | `npm run sync-abi` (si un contrat a changé) puis `npm run dev` |

## Mise en production

Pas encore faite. Le plan (Base Sepolia puis Base, front sur Vercel, trois environnements en parallèle) est décrit dans [deploiement.md](deploiement.md).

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

### Dons en USDC

Aujourd'hui les dons sont en ETH ; l'USDC est envisagé ensuite.

## Tests des contrats

```shell
cd back
npx hardhat test
```


claude --resume 9dbdacef-0bf3-427a-8527-ce90f57cc5b0