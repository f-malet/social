# Social

[![CI](https://github.com/f-malet/social/actions/workflows/ci.yml/badge.svg)](https://github.com/f-malet/social/actions/workflows/ci.yml)

Un réseau social de messages courts dont la blockchain est la seule source de vérité : pas de base de données, des règles publiques appliquées par des smart contracts, et un jeton adossé à l'USDC.

**Démo en ligne** : https://social-rho-rose.vercel.app (testnet Base Sepolia)

**Documentation détaillée** :

- [README back](back/README.md) : contrats, tests et déploiement
- [README front](front/README.md) : pages, configuration et thème

## Sommaire

- [Fonctionnalités](#fonctionnalités)
- [Architecture](#architecture)
- [Contrats](#contrats)
- [Lancer le projet en local](#lancer-le-projet-en-local)
- [Tests et intégration continue](#tests-et-intégration-continue)
- [Déploiement](#déploiement)
- [Limites connues](#limites-connues)
- [Licence](#licence)

## Fonctionnalités

| Domaine | Ce qu'on peut faire |
| --- | --- |
| **Profil** | S'inscrire avec un pseudo unique, ajouter une photo (stockée sur IPFS) |
| **Posts** | Publier, répondre (un seul niveau), liker ou disliker, retweeter |
| **Découverte** | Hashtags (5 par post), tendances sur 7 jours, mentions `@pseudo` (3 par post) |
| **Abonnements** | Suivre jusqu'à 100 comptes et lire leur fil, chronologique et sans algorithme |
| **Messages privés** | Échanger des messages chiffrés de bout en bout |
| **Jeton SOC** | L'acheter et le revendre en USDC, mettre un post en avant, faire un don à un auteur |
| **Modération** | Masquer un post (son auteur ou un admin) : il disparaît du site, mais reste lisible sur la chaîne |

## Architecture

```mermaid
flowchart TD
  User["Utilisateur (wallet)"] --> Front["Front Next.js (Vercel)"]
  Front -->|"lit et écrit"| RPC["RPC"]
  Front -->|"photo + signature"| Api["Route serveur /api/avatar"]
  Api --> IPFS["IPFS (Pinata)"]

  subgraph Contracts["Contrats sur Base Sepolia"]
    DM --> Social
    Follows --> Social
    Boosts --> Social
    Donations --> Social
    Boosts --> SocialToken
    Donations --> SocialToken
    SocialToken --> USDC["USDC (Circle)"]
  end

  RPC --> Contracts
```

| Dossier | Contenu | Technologies | Documentation |
| --- | --- | --- | --- |
| `back/` | Contrats, tests, scripts de déploiement | Solidity 0.8.34, Hardhat 3, Ignition, OpenZeppelin | [README back](back/README.md) |
| `front/` | Application web | Next.js 16, React 19, TypeScript, wagmi, viem, Reown AppKit, Tailwind | [README front](front/README.md) |

**Principaux choix de conception**

- **Le texte des posts et des messages est dans les événements**, bien moins chers que le storage. Le front les relit avec `eth_getLogs`.
- **Un contrat par domaine.** `Social` approche de la taille maximale d'un contrat (24 Ko) et un contrat déployé ne se modifie pas : on étend l'application en ajoutant un contrat à côté.
- **Une signature remplace l'`approve`** (*permit*, EIP-2612) : acheter, mettre en avant ou donner ne demande qu'une transaction.
- **Les clés de messagerie viennent d'une signature du wallet** : aucun serveur ne les connaît, et la chaîne ne voit que du texte chiffré.

## Contrats

Déployés sur Base Sepolia, code source vérifié :

| Contrat | Rôle | Adresse |
| --- | --- | --- |
| [`Social`](back/contracts/Social.sol) | Profils, posts, réponses, votes, retweets, hashtags, mentions, modération | [`0x01451bf388E32a49ce1D280fc2F942889B8006Bb`](https://sepolia.basescan.org/address/0x01451bf388E32a49ce1D280fc2F942889B8006Bb#code) |
| [`DM`](back/contracts/DM.sol) | Clés publiques et messages chiffrés | [`0x7441AbE5E610E04b08f948f7823f263f09725D81`](https://sepolia.basescan.org/address/0x7441AbE5E610E04b08f948f7823f263f09725D81#code) |
| [`Follows`](back/contracts/Follows.sol) | Abonnements entre comptes | [`0xEb3EeedC324C7495e34BFacCd7882d4710c366a1`](https://sepolia.basescan.org/address/0xEb3EeedC324C7495e34BFacCd7882d4710c366a1#code) |
| [`SocialToken`](back/contracts/SocialToken.sol) | Jeton SOC (ERC-20) et sa réserve en USDC | [`0xF64BE3835bc134233b2dc5383b96674Ca17CcD13`](https://sepolia.basescan.org/address/0xF64BE3835bc134233b2dc5383b96674Ca17CcD13#code) |
| [`Boosts`](back/contracts/Boosts.sol) | Mise en avant d'un post, 3 à la fois | [`0xC75B7A8A66C0396E0BD849D765E3472c83ed7f02`](https://sepolia.basescan.org/address/0xC75B7A8A66C0396E0BD849D765E3472c83ed7f02#code) |
| [`Donations`](back/contracts/Donations.sol) | Dons en SOC entre auteurs | [`0xDcD98b09E886af26C8F72351d944a689d421f5a6`](https://sepolia.basescan.org/address/0xDcD98b09E886af26C8F72351d944a689d421f5a6#code) |

### Le jeton SOC

- **Prix fixe** : 1 SOC = 0,001 USDC, à l'achat comme à la revente.
- **Réserve à 100 %** : les USDC dus aux détenteurs de SOC restent dans le contrat, et l'owner ne peut pas les retirer.
- **Revenu** : une mise en avant et la commission d'un don **brûlent** des SOC. Les USDC correspondants ne sont plus dus à personne : c'est l'excédent, le seul montant que l'owner peut retirer.

| Réglage (owner) | Au déploiement | Bornes fixées par le contrat |
| --- | --- | --- |
| Prix d'une mise en avant | 100 SOC | 100 à 5 000 SOC |
| Durée d'une mise en avant | 24 h | 12 h à 7 jours |
| Commission sur les dons | 5 % | 50 % au plus |

## Lancer le projet en local

**Prérequis** : Node.js 22, un wallet dans le navigateur (MetaMask, Rabby…) et un identifiant de projet gratuit [Reown](https://cloud.reown.com).

**1. Installer les dépendances**

```shell
cd back && npm install
cd ../front && npm install
```

**2. Démarrer la blockchain locale**, dans un terminal à laisser ouvert :

```shell
cd back
npm run chain:seed   # ou « npm run chain » pour une chaîne vide
```

La commande démarre un nœud Hardhat, déploie les contrats et un faux USDC, puis crée des données de démo.

**3. Configurer et lancer le front**, dans un second terminal :

```shell
cd front
cp .env.example .env.local   # puis renseigner NEXT_PUBLIC_REOWN_PROJECT_ID
npm run dev
```

L'application est sur [http://localhost:3000](http://localhost:3000).

**4. Configurer le wallet**

- Ajouter le réseau : RPC `http://127.0.0.1:8545`, chain id `31337`, symbole `ETH`.
- Importer un compte de test, avec une clé privée affichée au démarrage du nœud. Ces clés sont publiques : ne jamais les utiliser sur un vrai réseau.

| Compte Hardhat | Rôle dans les données de démo |
| --- | --- |
| #0 | Owner des contrats, sans profil |
| #1 | alice |
| #2 | bob |
| #3 | carol, admin |
| #4 | diane, sans SOC ni clé de messagerie |

> **Après chaque redémarrage du nœud**, effacer les données d'activité du compte dans le wallet (MetaMask : Paramètres → Avancé). Sinon il garde d'anciens nonces et les transactions échouent.

## Tests et intégration continue

```shell
cd back
npx hardhat test              # tous les tests
npx hardhat test --coverage   # avec la couverture
```

Les contrats sont écrits en TDD : 289 tests, 100 % de couverture (lignes et instructions).

À chaque push sur `main` et à chaque pull request, [GitHub Actions](.github/workflows/ci.yml) lance les tests des contrats, vérifie que les ABI du front sont à jour, puis contrôle et construit le front.

## Déploiement

- **Contrats** : à la main avec Hardhat Ignition, en une commande. La procédure est dans le [README back](back/README.md#déployer-sur-base-sepolia).
- **Front** : Vercel le met en ligne à chaque push sur `main`. Les variables d'environnement sont décrites dans le [README front](front/README.md#configuration).

## Limites connues

- **Tout est public et permanent.** Le contenu des messages privés est chiffré, mais on voit qui écrit à qui, et quand.
- **Les achats, mises en avant et dons** demandent un compte classique : la signature *permit* ne fonctionne pas avec un *smart wallet* (Coinbase Smart Wallet, Safe).
- **Les contrats n'ont pas eu d'audit externe** : projet de formation, sur testnet uniquement.

## Licence

[MIT](LICENSE)
