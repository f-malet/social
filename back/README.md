# Contrats de Social

Contrats Solidity, tests et déploiement, avec Hardhat 3. Pour la présentation du projet et le lancement en local, voir le [README principal](../README.md).

## Commandes

| Commande | Effet |
| --- | --- |
| `npm run chain` | Nœud local + déploiement de tous les contrats |
| `npm run chain:seed` | Idem, avec des données de démo |
| `npx hardhat test` | Tests des contrats |
| `npx hardhat test --coverage` | Tests et couverture |

## Organisation

| Dossier | Contenu |
| --- | --- |
| `contracts/` | Les 6 contrats ; `mocks/MockUSDC.sol` sert aux tests et à la chaîne locale |
| `test/` | Un fichier de tests par contrat |
| `ignition/modules/` | Modules de déploiement |
| `ignition/parameters/` | Adresse de l'USDC pour chaque réseau |
| `ignition/deployments/` | Trace des déploiements : `chain-84532/` est commité |
| `scripts/` | Démarrage de la chaîne locale et données de démo |

## Après avoir modifié un contrat

1. `npx hardhat test`
2. `cd ../front && npm run sync-abi` : met à jour les ABI du front. À commiter, la CI vérifie qu'elles sont à jour.
3. Après un déploiement seulement, `npm run sync-deployments` : donne au front les nouvelles adresses.

## Modules de déploiement

Chaque contrat a son module Ignition, et deux modules globaux les assemblent :

| Module | Réseau | USDC |
| --- | --- | --- |
| `Local.ts` | Chaîne locale | Déploie `MockUSDC` |
| `Deploy.ts` | Vrais réseaux | Reçoit l'adresse de l'USDC de Circle en paramètre |

Ignition déploie les contrats dans l'ordre de leurs dépendances : `Social` d'abord, puis ceux qui le lisent. Sur un même réseau, toujours utiliser le même module global : un contrat est identifié par son module, et Ignition le redéploierait.

## Déployer sur Base Sepolia

**1. Préparer un wallet dédié au déploiement**, alimenté en ETH Base Sepolia par un faucet. Il devient l'owner de `Social`, `SocialToken`, `Boosts` et `Donations`.

**2. Ranger les secrets dans le keystore de Hardhat** (une seule fois). C'est un fichier chiffré, hors du projet :

```shell
npx hardhat keystore set BASE_SEPOLIA_RPC_URL       # URL du fournisseur RPC
npx hardhat keystore set BASE_SEPOLIA_PRIVATE_KEY   # clé privée du wallet de déploiement
npx hardhat keystore set ETHERSCAN_API_KEY          # vérification du code sur Basescan
```

**3. Vérifier l'adresse de l'USDC** dans `ignition/parameters/base-sepolia.json`, à comparer avec la documentation de Circle. `SocialToken` ne peut plus en changer ensuite.

**4. Déployer et vérifier les contrats**

```shell
npx hardhat ignition deploy ignition/modules/Deploy.ts --network baseSepolia --parameters ignition/parameters/base-sepolia.json --verify
```

- Si une transaction échoue, relancer la même commande : Ignition reprend où il s'était arrêté.
- **Jamais de `--reset` sur un vrai réseau** : tout serait redéployé à de nouvelles adresses.

**5. Relier le front**

```shell
cd ../front
npm run sync-deployments
```

Commiter `back/ignition/deployments/chain-84532/` et `front/src/config/deployments.ts`, puis pousser : Vercel met le site à jour.

Pour acheter des SOC sur le testnet, récupérer des USDC de test sur [faucet.circle.com](https://faucet.circle.com).
