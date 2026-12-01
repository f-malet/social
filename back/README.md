# back

Contrats Solidity (Hardhat 3) de Social : `Social.sol`, `DM.sol`, `SocialToken.sol`, `Boosts.sol` et `Donations.sol` dans `contracts/`, plus `contracts/mocks/MockUSDC.sol` pour les tests et la chaîne locale.

Installation, déploiement local et tests : voir le [README à la racine du projet](../README.md). Le détail du comportement des contrats est dans [`specs.md`](../specs.md).

Commandes utiles depuis ce dossier :

```shell
npm run chain        # nœud local + déploiement de tous les contrats (ignition/modules/Local.ts)
npm run chain:seed   # idem, avec des profils, tweets, votes, retweets, SOC, une mise en avant et un don de démo
npx hardhat test     # tests des contrats
```
