# social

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

## Tests des contrats

```shell
cd back
npx hardhat test
```
