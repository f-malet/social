# Mise en production : plan

Notes de la discussion du 2026-11-01, mises à jour le 2026-12-02. C'est la feuille de route pour déployer sur Base Sepolia puis sur Base, tout en gardant le fonctionnement local. Les étapes 1 à 4 sont faites ; la procédure de déploiement des contrats est dans le [README](README.md#déployer-sur-un-vrai-réseau-base-sepolia).

## Objectif : trois environnements en parallèle

| | Local | Test | Prod |
|---|---|---|---|
| Chaîne | Hardhat (31337) | Base Sepolia (84532) | Base (8453) |
| Front | `npm run dev` + `.env.local` | Vercel « Preview » (branche `main` ou `staging`) | Vercel « Production » (branche `production` ou tags) |
| Contrats | `npm run chain` (`Local.ts`) | `Deploy.ts` → `back/ignition/deployments/chain-84532/` | `Deploy.ts` → `back/ignition/deployments/chain-8453/` |
| USDC | `MockUSDC` déployé par `Local.ts` | USDC de test de Circle | USDC de Circle |

## Lecture des événements : le choix du RPC

Le front relit l'historique des événements depuis le bloc de déploiement (`eth_getLogs`), une fois par type d'événement. Chaque fournisseur RPC limite le nombre de blocs qu'un seul appel peut lire, et Base Sepolia produit un bloc toutes les **0,2 s** (~432 000 blocs par jour) : avec une petite limite, le nombre d'appels explose. Mesures du 2026-12-01 sur Base Sepolia, offres gratuites :

| Fournisseur | Blocs par appel | Verdict |
|---|---|---|
| Alchemy | 10 (documentation) | inutilisable pour les événements |
| dRPC | 100 (« ranges over 100 blocks are not supported on free plan ») | inutilisable pour les événements |
| `https://sepolia.base.org` | 200 | inutilisable pour les événements |
| PublicNode (`https://base-sepolia-rpc.publicnode.com`) | 50 000 | secours |
| Tenderly (`https://base-sepolia.gateway.tenderly.co`) | plus de 5 000 000 (20 000 résultats max par appel) | **retenu** |

**Choix pour la soutenance** : Tenderly, gratuit et sans clé, avec `NEXT_PUBLIC_LOGS_BLOCK_RANGE=1000000` (un appel couvre un peu plus de 2 jours de chaîne). Si Tenderly tombe, PublicNode avec `50000` : seules les deux variables changent sur Vercel, pas le code.

Pour vérifier un fournisseur avant de s'en servir : demander 50 000 blocs récents (ici 66 000 000 à 66 049 999, en hexadécimal) pour une adresse sans événements, pour que la réponse reste vide :

```shell
curl -s -X POST <url_rpc> -H 'content-type: application/json' \
  --data '{"jsonrpc":"2.0","id":1,"method":"eth_getLogs","params":[{"address":"0x0000000000000000000000000000000000000001","fromBlock":"0x3EF1480","toBlock":"0x3EFD7CF"}]}'
```

`"result":[]` : la tranche passe (Tenderly, PublicNode le 2026-12-02). Une `"error"` donne en général la limite du fournisseur (`sepolia.base.org` : « eth_getLogs is limited to a 200 range »). Attention, PublicNode ne garde que l'historique récent (rien avant le bloc 53 000 000 le 2026-12-02) : sans importance pour des contrats déployés maintenant.

**Pour une vraie prod** : relire tout l'historique à chaque page ne tient pas avec du trafic. Il faudra un indexeur (Ponder, Envio, The Graph) qui lit la chaîne une fois et sert les données depuis sa base.

## Étapes prévues (un commit par étape)

1. **Réseaux Base dans Hardhat** : fait pour `baseSepolia` (84532) dans `back/hardhat.config.ts`, `chainType: "op"`, RPC et clé via `configVariable(...)`, vérification Basescan via `verify.etherscan`. Module global `Deploy.ts` et paramètres `ignition/parameters/base-sepolia.json`. Reste `base` (8453) et `base.json` pour la prod.
2. **Chaîne pilotée par l'environnement** : fait. `front/src/config/chain.ts` lit `NEXT_PUBLIC_CHAIN_ID` (Hardhat par défaut, ou Base Sepolia), `NEXT_PUBLIC_RPC_URL` et `NEXT_PUBLIC_SITE_URL` ; les 6 configs de contrats, wagmi (une seule chaîne, RPC dédié) et AppKit s'en servent. Modèle des variables : `front/.env.example`.
3. **Script `sync-deployments`** : fait. `npm run sync-deployments` (dans `front/`) lit `back/ignition/deployments/chain-*/` et génère `front/src/config/deployments.ts`, commité, indexé par chainId (adresses + blocs de déploiement). Plus d'adresses à recopier dans les `.env` ni dans Vercel.
4. **Lecture des logs par tranches de blocs** : fait. `front/src/lib/getLogsInRanges.ts` découpe chaque lecture d'événements en tranches de `NEXT_PUBLIC_LOGS_BLOCK_RANGE` blocs (illimité en local, 50 000 par défaut ailleurs). Une tranche refusée par le RPC donne une `LogsRangeError` qui nomme la plage et le réglage à changer, affichée par les composants (`getReadErrorMessage.ts`) et jamais relancée en boucle. Vérifié en local avec des tranches de 5 blocs : mêmes événements qu'en une seule lecture.
5. **Doc de déploiement** dans le README.

## Déployer les contrats sur Base Sepolia (à faire soi-même)

Procédure complète dans le [README](README.md#déployer-sur-un-vrai-réseau-base-sepolia). En résumé :

1. Un wallet dédié au déploiement (il devient l'owner de `SocialToken`), alimenté par un faucet Base Sepolia.
2. Les secrets dans le keystore Hardhat 3 : `BASE_SEPOLIA_RPC_URL`, `BASE_SEPOLIA_PRIVATE_KEY`, `ETHERSCAN_API_KEY`.
3. L'adresse de l'USDC de Circle vérifiée dans `ignition/parameters/base-sepolia.json`.
4. `npx hardhat ignition deploy ignition/modules/Deploy.ts --network baseSepolia --parameters ignition/parameters/base-sepolia.json --verify`, jamais avec `--reset`.
5. `npm run sync-deployments` dans `front/`, puis commiter `back/ignition/deployments/chain-84532/` et `front/src/config/deployments.ts`.

## Hébergement du front : Vercel (décidé)

- **Vercel**, décidé le 2026-11-01 : gratuit, Next.js sans modification, déploiement à chaque push, variables d'environnement séparées Preview / Production. Le plan Hobby est réservé au non commercial, à vérifier vu les dons.
- **GitHub Pages écarté** : il ne sert que des fichiers statiques, alors que le front s'appuie sur le serveur Next.js (rendu des pages dynamiques comme `/u/[pseudo]`).

## Réglages dans les tableaux de bord

- **RPC** : l'URL du RPC du front est visible dans le navigateur. Le gateway public de Tenderly n'a pas de clé, rien à protéger. Le RPC du déploiement (keystore `BASE_SEPOLIA_RPC_URL`) n'est jamais exposé : une clé Alchemy gratuite y suffit, car le déploiement ne lit pas d'événements.
- **Reown** : ajouter le domaine du site dans la liste des domaines autorisés.

## Avant la vraie prod sur Base

- **Contrats non upgradables** : un bug impose de redéployer et de migrer. Bien tester sur Sepolia avant.
- **Messages privés chiffrés publics on-chain à vie** : une faille de chiffrement ne se corrige pas pour les messages déjà envoyés.
- **Clé de déploiement** : de préférence un wallet matériel. Un déploiement sur Base coûte quelques centimes à quelques dollars.
