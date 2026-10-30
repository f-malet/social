# back

Contrats Solidity (Hardhat 3) de Tweetchain : `contracts/Social.sol` et `contracts/DM.sol`.

Installation, déploiement local et tests : voir le [README à la racine du projet](../README.md). Le détail du comportement des contrats est dans [`specs.md`](../specs.md).

Commandes utiles depuis ce dossier :

```shell
npm run chain        # nœud local + déploiement de Social et DM
npm run chain:seed   # idem, avec des profils, tweets, votes et retweets de démo
npx hardhat test     # tests des contrats
```
