# Mise en production : plan

Notes de la discussion du 2026-11-01, mises à jour le 2026-11-29. C'est la feuille de route pour déployer sur Base Sepolia puis sur Base, tout en gardant le fonctionnement local. L'étape 1 est faite ; la procédure de déploiement des contrats est dans le [README](README.md#déployer-sur-un-vrai-réseau-base-sepolia).

## Objectif : trois environnements en parallèle

| | Local | Test | Prod |
|---|---|---|---|
| Chaîne | Hardhat (31337) | Base Sepolia (84532) | Base (8453) |
| Front | `npm run dev` + `.env.local` | Vercel « Preview » (branche `main` ou `staging`) | Vercel « Production » (branche `production` ou tags) |
| Contrats | `npm run chain` (`Local.ts`) | `Deploy.ts` → `back/ignition/deployments/chain-84532/` | `Deploy.ts` → `back/ignition/deployments/chain-8453/` |
| USDC | `MockUSDC` déployé par `Local.ts` | USDC de test de Circle | USDC de Circle |

## Ce qui bloque aujourd'hui

- **Chaîne codée en dur sur `hardhat`** : `chainId: hardhat.id` dans `front/src/config/socialContract.ts`, `dmContract.ts` et `donationsContract.ts`. Dans `Web3Provider.tsx` : `defaultNetwork: hardhat` et `metadata.url: "http://localhost:3000"`. `networks = [hardhat, sepolia]` dans `wagmi.ts` : c'est Ethereum Sepolia, pas Base Sepolia.
- **Pas de RPC configuré côté front** : wagmi utilise le RPC public par défaut, lent et limité.
- **`getLogs` depuis le bloc de déploiement en un seul appel** (`fetchFeed.ts`, `fetchConversations.ts`, `fetchMyVotes.ts`…). Base produit un bloc toutes les 2 s (~43 000 blocs/jour) et Alchemy limite la plage de blocs de `eth_getLogs`, surtout en gratuit : le fil cassera vite. **Point à régler avant toute mise en ligne.**

## Étapes prévues (un commit par étape)

1. **Réseaux Base dans Hardhat** : fait pour `baseSepolia` (84532) dans `back/hardhat.config.ts`, `chainType: "op"`, RPC et clé via `configVariable(...)`, vérification Basescan via `verify.etherscan`. Module global `Deploy.ts` et paramètres `ignition/parameters/base-sepolia.json`. Reste `base` (8453) et `base.json` pour la prod.
2. **Chaîne pilotée par l'environnement** : `front/src/config/chain.ts` lit `NEXT_PUBLIC_CHAIN_ID` (et `NEXT_PUBLIC_RPC_URL`, URL du site) ; les configs de contrats et `Web3Provider` s'en servent au lieu de `hardhat`.
3. **Script `sync-deployments`** (sur le modèle de `sync-abi`) : lit `back/ignition/deployments/chain-*/deployed_addresses.json` et génère un fichier commité, indexé par chainId (adresses + blocs de déploiement). Plus d'adresses à recopier dans les `.env`.
4. **Lecture des logs par tranches de blocs**. À terme, pour une vraie prod avec du trafic : un indexeur (Ponder, Envio, The Graph).
5. **Doc de déploiement** dans le README.

## Déployer les contrats sur Base Sepolia (à faire soi-même)

Procédure complète dans le [README](README.md#déployer-sur-un-vrai-réseau-base-sepolia). En résumé :

1. Un wallet dédié au déploiement (il devient l'owner de `SocialToken`), alimenté par un faucet Base Sepolia.
2. Les secrets dans le keystore Hardhat 3 : `BASE_SEPOLIA_RPC_URL`, `BASE_SEPOLIA_PRIVATE_KEY`, `ETHERSCAN_API_KEY`.
3. L'adresse de l'USDC de Circle vérifiée dans `ignition/parameters/base-sepolia.json`.
4. `npx hardhat ignition deploy ignition/modules/Deploy.ts --network baseSepolia --parameters ignition/parameters/base-sepolia.json --verify`, jamais avec `--reset`.
5. Commiter `back/ignition/deployments/chain-84532/`.

## Hébergement du front : Vercel (décidé)

- **Vercel**, décidé le 2026-11-01 : gratuit, Next.js sans modification, déploiement à chaque push, variables d'environnement séparées Preview / Production. Le plan Hobby est réservé au non commercial, à vérifier vu les dons.
- **GitHub Pages écarté** : il ne sert que des fichiers statiques, alors que l'envoi de photos ([README](README.md#évolutions-prévues)) a besoin d'une route serveur Next.js (`src/app/api/...`).

## Réglages dans les tableaux de bord

- **Alchemy** : la clé RPC du front est visible dans le navigateur. Utiliser une clé dédiée au front, restreinte au domaine du site, et une autre pour le déploiement.
- **Reown** : ajouter le domaine du site dans la liste des domaines autorisés.
- **Pinata** (quand les photos seront faites) : la clé `PINATA_JWT` va dans les variables d'environnement Vercel, **sans** préfixe `NEXT_PUBLIC_`, pour rester côté serveur.

## Avant la vraie prod sur Base

- **Contrats non upgradables** : un bug impose de redéployer et de migrer. Bien tester sur Sepolia avant.
- **Messages privés chiffrés publics on-chain à vie** : une faille de chiffrement ne se corrige pas pour les messages déjà envoyés.
- **Clé de déploiement** : de préférence un wallet matériel. Un déploiement sur Base coûte quelques centimes à quelques dollars.
