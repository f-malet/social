# Mise en production : plan

Notes de la discussion du 2026-11-01, mises à jour le 2026-12-02. C'est la feuille de route pour déployer sur Base Sepolia puis sur Base, tout en gardant le fonctionnement local. Les étapes 1 à 4 sont faites et les contrats sont déployés sur Base Sepolia (2026-12-02, voir plus bas) ; la procédure de déploiement des contrats est dans le [README](README.md#déployer-sur-un-vrai-réseau-base-sepolia).

## Objectif : trois environnements en parallèle

| | Local | Test | Prod |
|---|---|---|---|
| Chaîne | Hardhat (31337) | Base Sepolia (84532) | Base (8453) |
| Front | `npm run dev` + `.env.local` | Vercel « Preview » (branche `main` ou `staging`) | Vercel « Production » (branche `production` ou tags) |
| Contrats | `npm run chain` (`Local.ts`) | `Deploy.ts` → `back/ignition/deployments/chain-84532/` | `Deploy.ts` → `back/ignition/deployments/chain-8453/` |
| USDC | `MockUSDC` déployé par `Local.ts` | USDC de test de Circle | USDC de Circle |

## Lecture des événements : le choix du RPC

Le front relit l'historique des événements depuis le bloc de déploiement (`eth_getLogs`), une fois par type d'événement, et rafraîchit les données toutes les minutes. Chaque fournisseur RPC limite le nombre de blocs qu'un seul appel peut lire, et Base Sepolia produit un bloc toutes les **0,2 s** (~432 000 blocs par jour) : avec une petite limite, le nombre d'appels explose. Mesures du 2026-12-01 au 2026-12-03 sur Base Sepolia :

| Fournisseur | Blocs par appel | Verdict |
|---|---|---|
| **Alchemy Pay As You Go** (payant) | 5 000 000 et plus | **retenu** (2026-12-03) |
| Tenderly (`https://base-sepolia.gateway.tenderly.co`, public, sans clé) | 5 000 000 et plus | secours ; limite de débit par IP (`429 rate limit exceeded` au chargement de la page) |
| PublicNode (`https://base-sepolia-rpc.publicnode.com`) | 50 000 | secours ; historique récent seulement |
| Alchemy gratuit | 10 | inutilisable pour les événements |
| dRPC gratuit | 100 (« ranges over 100 blocks are not supported on free plan ») | inutilisable |
| `https://sepolia.base.org` | 200 (« eth_getLogs is limited to a 200 range ») | inutilisable |
| thirdweb (`https://84532.rpc.thirdweb.com`) | 1 000 | inutilisable |
| OnFinality, BlockPI, Ankr (publics) | plage limitée ou clé obligatoire | inutilisables |

**Pourquoi un fournisseur payant** : Tenderly convenait pour la plage, mais son gateway public limite le débit. Au chargement, le front envoie une trentaine de lectures en quelques secondes, et 4 à 6 étaient refusées en `429` (mesuré dans le navigateur le 2026-12-03). Le correctif `8470a3a` les absorbe (nouveaux essais espacés, données gardées à l'écran), mais Alchemy Pay As You Go supprime le problème : 10 000 CU/s, aucun `429` mesuré sur 17 appels au chargement.

**Alchemy Pay As You Go** :

- Prix : 0,52 $ par million de CU ; un `eth_getLogs` coûte 60 CU, un chargement de page ~1 000 CU, soit ~0,0005 $.
- **Limite de dépense : 5 $ par mois**, réglée dans le tableau de bord : au-delà, le service s'arrête au lieu de facturer.
- **Domaines autorisés** de l'app Alchemy : `https://social-rho-rose.vercel.app` et `http://localhost:3000`. La clé est visible dans le navigateur (`NEXT_PUBLIC_RPC_URL`) ; un autre site qui l'utilise est refusé (`403`, « Origin … is not on whitelist », vérifié).
- Réglages Vercel : `NEXT_PUBLIC_RPC_URL=https://base-sepolia.g.alchemy.com/v2/<clé>`, `NEXT_PUBLIC_LOGS_BLOCK_RANGE=1000000`.

**Si Alchemy tombe ou si la limite de 5 $ est atteinte** : repasser sur Tenderly (`https://base-sepolia.gateway.tenderly.co`, même plage), ou PublicNode avec `50000`. Seules ces deux variables changent sur Vercel (puis Redeploy), pas le code.

Pour vérifier un fournisseur avant de s'en servir : demander 1 000 000 de blocs (ici 65 624 992 à 66 624 991, en hexadécimal) pour une adresse sans événements, pour que la réponse reste vide :

```shell
curl -s -X POST <url_rpc> -H 'content-type: application/json' --data '{"jsonrpc":"2.0","id":1,"method":"eth_getLogs","params":[{"address":"0x0000000000000000000000000000000000000001","fromBlock":"0x3E95BA0","toBlock":"0x3F89DDF"}]}'
```

`"result":[]` : la tranche passe. Une `"error"` donne en général la limite du fournisseur (`sepolia.base.org` : « eth_getLogs is limited to a 200 range »). Attention, PublicNode ne garde que l'historique récent (rien avant le bloc 53 000 000 le 2026-12-02) : sans importance pour des contrats déployés maintenant.

**Pour une vraie prod** : relire tout l'historique à chaque page ne tient pas avec du trafic. Il faudra un indexeur (Ponder, Envio, The Graph) qui lit la chaîne une fois et sert les données depuis sa base.

## Étapes prévues (un commit par étape)

1. **Réseaux Base dans Hardhat** : fait pour `baseSepolia` (84532) dans `back/hardhat.config.ts`, `chainType: "op"`, RPC et clé via `configVariable(...)`, vérification Basescan via `verify.etherscan`. Module global `Deploy.ts` et paramètres `ignition/parameters/base-sepolia.json`. Reste `base` (8453) et `base.json` pour la prod.
2. **Chaîne pilotée par l'environnement** : fait. `front/src/config/chain.ts` lit `NEXT_PUBLIC_CHAIN_ID` (Hardhat par défaut, ou Base Sepolia), `NEXT_PUBLIC_RPC_URL` et `NEXT_PUBLIC_SITE_URL` ; les 6 configs de contrats, wagmi (une seule chaîne, RPC dédié) et AppKit s'en servent. Modèle des variables : `front/.env.example`.
3. **Script `sync-deployments`** : fait. `npm run sync-deployments` (dans `front/`) lit `back/ignition/deployments/chain-*/` et génère `front/src/config/deployments.ts`, commité, indexé par chainId (adresses + blocs de déploiement). Plus d'adresses à recopier dans les `.env` ni dans Vercel.
4. **Lecture des logs par tranches de blocs** : fait. `front/src/lib/getLogsInRanges.ts` découpe chaque lecture d'événements en tranches de `NEXT_PUBLIC_LOGS_BLOCK_RANGE` blocs (illimité en local, 50 000 par défaut ailleurs). Une tranche refusée par le RPC donne une `LogsRangeError` qui nomme la plage et le réglage à changer, affichée par les composants (`getReadErrorMessage.ts`) et jamais relancée en boucle. Vérifié en local avec des tranches de 5 blocs : mêmes événements qu'en une seule lecture.
5. **Doc de déploiement** dans le README.

## Redéployer sur Base Sepolia : la procédure pas à pas

Première mise en place (wallet de déploiement, keystore, adresse de l'USDC) : voir le [README](README.md#déployer-sur-un-vrai-réseau-base-sepolia). Cette procédure sert ensuite chaque fois qu'un contrat a changé : un contrat déployé n'est pas modifiable, on en déploie donc de nouveaux, à de nouvelles adresses. Les anciens restent sur la chaîne avec leurs données, mais le site ne les lit plus : chaque compte doit se réinscrire.

Les étapes 1 à 6 se font à chaque déploiement. Les étapes 7 à 10 (Alchemy et Vercel) seulement quand l'adresse de `Social` ou une variable change, ce qui est le cas à chaque redéploiement de `Social`.

| # | Action | Commande ou endroit | Quand le faire | Pourquoi | Résultat attendu |
|---|---|---|---|---|---|
| 1 | Compiler et tester | `cd back` puis `npx hardhat compile` et `npx hardhat test` | Toujours, avant tout déploiement | Un contrat déployé n'est plus modifiable : un bug imposerait de tout redéployer | Tous les tests passent (292 au 2026-12-08), aucun failing |
| 2 | Vérifier les secrets | `npx hardhat keystore list` | Toujours, avant de déployer | Le déploiement lit le RPC, la clé privée et la clé Etherscan dans le keystore chiffré | `BASE_SEPOLIA_RPC_URL`, `BASE_SEPOLIA_PRIVATE_KEY`, `ETHERSCAN_API_KEY` |
| 3 | Vérifier le solde du compte de déploiement | sepolia.basescan.org, adresse `0x72ce1aa1029b2c5e17e3dd2571e814838c5a9267` | Toujours, avant de déployer | Ce compte paie le gaz et devient owner des contrats | Quelques millièmes d'ETH ; sinon un faucet Base Sepolia |
| 4 | Retirer l'ancien déploiement | Supprimer (ou renommer) `back/ignition/deployments/chain-84532/` | Seulement si un contrat **déjà déployé** a changé. Pas pour un contrat ajouté (`Follows`) : Ignition garde les autres et ne déploie que le nouveau. Jamais `--reset` | Ignition refuse de continuer quand le code ne correspond plus à son journal | Il ne reste que `chain-31337` |
| 5 | Déployer et vérifier | `npx hardhat ignition deploy ignition/modules/Deploy.ts --network baseSepolia --parameters ignition/parameters/base-sepolia.json --verify` | Après les étapes 1 à 4. Si ça s'arrête en route : relancer la même commande | Déploie les contrats qui manquent et publie leur code source sur Basescan | Toutes les adresses affichées, « Source Code Verified » sur Basescan |
| 5 bis | Vérifier après coup | `npx hardhat ignition verify chain-84532` | Seulement si le déploiement a été fait sans `--verify`, ou si la vérification a échoué | Basescan est parfois lent à indexer un contrat neuf | Un lien Basescan par contrat |
| 6 | Donner les adresses au front | `cd ../front` puis `npm run sync-deployments` | Après chaque déploiement sur un vrai réseau | Met à jour `src/config/deployments.ts`, l'annuaire des adresses lu par le front | `chain 84532: 6 contracts synchronised` |
| 7 | Autoriser `Social` dans Alchemy | Alchemy → Social serveur → Security → Allowlist → Address | Quand l'adresse de `Social` change | La clé serveur ne peut interroger que le contrat `Social`, même volée | L'adresse de `Social` enregistrée |
| 8 | Copier l'endpoint serveur | Alchemy → Social serveur → Network : **Base Sepolia** | Une fois, ou si la clé change | C'est le RPC de la route `/api/avatar` | URL en `https://base-sepolia.g.alchemy.com/v2/…` |
| 9 | `RPC_URL_SERVER` dans Vercel | Settings → Environment Variables, Production et Preview, Sensitive | Une fois, ou si l'endpoint change | Lecture de la chaîne côté serveur, jamais envoyée au navigateur | Variable enregistrée |
| 10 | `PINATA_JWT` et `NEXT_PUBLIC_IPFS_GATEWAY` dans Vercel | Même écran. JWT en Sensitive ; passerelle `https://yellow-managerial-egret-808.mypinata.cloud` | Une fois, ou si la clé Pinata change | Envoi des photos sur IPFS (serveur) et affichage (navigateur) | Variables enregistrées |
| 11 | Commiter et pousser | `git add back/ignition/deployments front/src/config/deployments.ts`, `git status`, `git commit`, `git push` | Après l'étape 6, et après 7 à 10 si elles sont à faire | Vercel construit depuis GitHub : le push déclenche le build | Déploiement Vercel « Ready » |
| 12 | Redéployer à la main sur Vercel | Deployments → ⋯ → Redeploy, Build Cache décoché | Seulement si une variable change sans push de code | Vercel n'applique les variables qu'au moment d'un build | Nouveau déploiement « Ready », même adresse publique |
| 13 | Tester en ligne | https://social-rho-rose.vercel.app, Ctrl+Maj+R | Après chaque mise en ligne | Vérifier que le site parle aux nouveaux contrats | Inscription, post, photo de profil et achat de SOC qui passent |

**`sync-abi` ou `sync-deployments`** (les deux depuis `front/`) : `npm run sync-abi` suit les changements de **code** des contrats (fonction, event, erreur) et met à jour `src/contracts/*Abi.ts`, le « comment appeler » ; `npm run sync-deployments` suit les **déploiements** et met à jour `src/config/deployments.ts`, le « où sont les contrats ». Ordre quand on modifie un contrat : contrat et tests, `npx hardhat test`, `npm run sync-abi`, adapter le front ; puis, pour la mise en ligne, déployer et `npm run sync-deployments`.

### Pièges rencontrés (2026-12-07 et 2026-12-08)

| Symptôme | Cause | Solution |
|---|---|---|
| Le déploiement s'arrête aussitôt sur `statusCode: 403` venant de `base-sepolia.g.alchemy.com` | `BASE_SEPOLIA_RPC_URL` utilise la clé de l'app Alchemy du front, limitée aux domaines `social-rho-rose.vercel.app` et `localhost`. Hardhat n'envoie pas d'en-tête `Origin`, donc Alchemy refuse | Ce jour-là : retirer les domaines le temps du déploiement, puis les remettre aussitôt. Solution durable : une app Alchemy « Social déploiement » sans restriction, dont la clé ne vit que dans le keystore |
| Photo de profil refusée : « Impossible de lire la blockchain, réessaie plus tard. » | `RPC_URL_SERVER` contenait l'endpoint Base Mainnet, choix par défaut d'Alchemy. Le contrat `Social` n'existe pas sur ce réseau | Copier l'endpoint **Base Sepolia** de l'app Social serveur, le remettre dans Vercel, puis redéployer à la main |
| Vercel affiche « A new deployment is needed for changes to take effect » | Une variable a changé sans nouveau build | Deployments → ⋯ → Redeploy. L'adresse interne du build change, l'adresse publique reste la même |
| (2026-12-08) Le déploiement démarre puis s'arrête sur `403` au milieu des contrats | Les domaines venaient d'être retirés : le réglage Alchemy met quelques minutes à s'appliquer sur tous ses serveurs | Attendre 2 à 3 minutes et relancer **exactement la même commande**, sans toucher à `chain-84532/` : Ignition reprend où il s'était arrêté |

Pour tester l'endpoint serveur sans l'afficher : `read -s URL`, coller l'endpoint, puis un `curl` en `eth_call` sur `authors(adresse)` du contrat `Social`. Un `"result"` prouve que la clé et le réseau sont bons.

## Déploiement Base Sepolia (2026-12-08)

Redéploiement complet pour les abonnements (nouveau contrat `Follows`) et la simplification de `Boosts` (plus de `nextFreeSlotAt`). Fait avec `Deploy.ts` et `--verify` ; le premier essai s'est arrêté sur un 403 Alchemy, la même commande relancée a terminé. Les contrats sont vérifiés sur Basescan (`Social`, identique à celui du 2026-12-07, y est reconnu comme « Similar Match »). Owner de `Social` et `SocialToken` : le même compte de déploiement.

| Contrat | Adresse | Bloc |
|---|---|---|
| Social | [`0x01451bf388E32a49ce1D280fc2F942889B8006Bb`](https://sepolia.basescan.org/address/0x01451bf388E32a49ce1D280fc2F942889B8006Bb#code) | 68 813 391 |
| SocialToken | [`0xF64BE3835bc134233b2dc5383b96674Ca17CcD13`](https://sepolia.basescan.org/address/0xF64BE3835bc134233b2dc5383b96674Ca17CcD13#code) | 68 815 597 |
| DM | [`0x7441AbE5E610E04b08f948f7823f263f09725D81`](https://sepolia.basescan.org/address/0x7441AbE5E610E04b08f948f7823f263f09725D81#code) | 68 815 605 |
| Follows | [`0xEb3EeedC324C7495e34BFacCd7882d4710c366a1`](https://sepolia.basescan.org/address/0xEb3EeedC324C7495e34BFacCd7882d4710c366a1#code) | 68 815 608 |
| Boosts | [`0xC75B7A8A66C0396E0BD849D765E3472c83ed7f02`](https://sepolia.basescan.org/address/0xC75B7A8A66C0396E0BD849D765E3472c83ed7f02#code) | 68 815 614 |
| Donations | [`0xDcD98b09E886af26C8F72351d944a689d421f5a6`](https://sepolia.basescan.org/address/0xDcD98b09E886af26C8F72351d944a689d421f5a6#code) | 68 815 624 |
| USDC (Circle, pas déployé par nous) | `0x036CbD53842c5426634e7929541eC2318f3dCF7e` | |

Testé en ligne : abonnement entre deux comptes, compteurs du profil, onglet Abonnements.

## Déploiement Base Sepolia (2026-12-07, remplacé le 2026-12-08)

Redéploiement pour les photos de profil (`Social`) et la limite de 3 mises en avant (`Boosts`). Fait avec `Deploy.ts` et `--verify` ; les 5 contrats sont vérifiés sur Basescan. Owner de `Social` et `SocialToken` : le même compte de déploiement.

| Contrat | Adresse | Bloc |
|---|---|---|
| Social | [`0xB1cF0B7F0e56B9fC5355d95350eB54Cabca4B47d`](https://sepolia.basescan.org/address/0xB1cF0B7F0e56B9fC5355d95350eB54Cabca4B47d#code) | 68 782 231 |
| SocialToken | [`0x7791bAF40A4F226970Ba5a2bE8b0580C6F46B6F0`](https://sepolia.basescan.org/address/0x7791bAF40A4F226970Ba5a2bE8b0580C6F46B6F0#code) | 68 782 234 |
| DM | [`0x221ac3D3cc50BfB6517f8E8C0B822cf9D4f7BCaC`](https://sepolia.basescan.org/address/0x221ac3D3cc50BfB6517f8E8C0B822cf9D4f7BCaC#code) | 68 782 245 |
| Boosts | [`0x5EaF4467DeD42b9E6667118AEf77d8f4f5B9AB59`](https://sepolia.basescan.org/address/0x5EaF4467DeD42b9E6667118AEf77d8f4f5B9AB59#code) | 68 782 248 |
| Donations | [`0x312a5843FD8D0c08D33eb5Aae7886A85A236CEa4`](https://sepolia.basescan.org/address/0x312a5843FD8D0c08D33eb5Aae7886A85A236CEa4#code) | 68 782 256 |
| USDC (Circle, pas déployé par nous) | `0x036CbD53842c5426634e7929541eC2318f3dCF7e` | |

Testé en ligne le même soir : inscription, post, photo de profil, achat de SOC.

Ces contrats restent sur la chaîne, mais le site ne les lit plus ; leur dossier Ignition est dans l'historique Git.

## Déploiement Base Sepolia (2026-12-02, remplacé le 2026-12-07)

Ces contrats restent sur la chaîne, mais le site ne les lit plus. Leur dossier Ignition `chain-84532/` a été supprimé avant le redéploiement : il reste dans l'historique Git. L'ancien `SocialToken` peut encore détenir des USDC de test, que l'owner peut retirer.

Fait avec `Deploy.ts` et `--verify`. Owner de `Social` et `SocialToken` : le compte de déploiement `0x72ce1aa1029b2c5e17e3dd2571e814838c5a9267`.

| Contrat | Adresse | Bloc |
|---|---|---|
| Social | [`0x3fb48b58e2f218fc3FBC89805D781e530B0716d5`](https://sepolia.basescan.org/address/0x3fb48b58e2f218fc3FBC89805D781e530B0716d5#code) | 66 600 191 |
| SocialToken | [`0x0b0549ea7970034B5C9EFb2f747bfDccAD6d557d`](https://sepolia.basescan.org/address/0x0b0549ea7970034B5C9EFb2f747bfDccAD6d557d#code) | 66 600 193 |
| DM | [`0x6D77f2F67DA53B20d591d03e154149B3AAF3464e`](https://sepolia.basescan.org/address/0x6D77f2F67DA53B20d591d03e154149B3AAF3464e#code) | 66 600 201 |
| Boosts | [`0xB78FCA8A23a835A6C8de0A8F478b5f89569b7eBf`](https://sepolia.basescan.org/address/0xB78FCA8A23a835A6C8de0A8F478b5f89569b7eBf#code) | 66 600 203 |
| Donations | [`0xA7F3f8444b540A88a553EAcf1096C6e3e38Abfc9`](https://sepolia.basescan.org/address/0xA7F3f8444b540A88a553EAcf1096C6e3e38Abfc9#code) | 66 600 211 |
| USDC (Circle, pas déployé par nous) | `0x036CbD53842c5426634e7929541eC2318f3dCF7e` | |

Liaisons relues sur la chaîne : `SocialToken.usdc` est l'USDC de Circle, `Boosts` et `Donations` pointent vers ce `SocialToken` et ce `Social`, `DM` vers ce `Social`.

**Vérification** : les 5 contrats sont vérifiés sur Basescan et Sourcify. Blockscout a répondu `429 Too Many Requests` (limite de son API gratuite) : sans conséquence.

**Coût réel** : 0,000286 ETH pour 4,46 M de gaz (reçus des 5 transactions). 90 % du coût sont des frais L1 : Base publie les données de chaque transaction sur Ethereum, et le bytecode des contrats pèse lourd. L'exécution sur Base coûtait 0,006 gwei le gaz.

| Contrat | Gaz | Frais L2 (ETH) | Frais L1 (ETH) | Total (ETH) |
|---|---:|---:|---:|---:|
| Social | 1 360 810 | 0,0000082 | 0,0000697 | 0,0000778 |
| SocialToken | 1 530 711 | 0,0000092 | 0,0000941 | 0,0001033 |
| DM | 343 453 | 0,0000021 | 0,0000215 | 0,0000235 |
| Boosts | 685 747 | 0,0000041 | 0,0000408 | 0,0000449 |
| Donations | 542 513 | 0,0000033 | 0,0000336 | 0,0000369 |
| **Total** | **4 463 234** | **0,0000289** | **0,0002575** | **0,000286** |

**Faucet** : celui de Coinbase Developer Platform donne 0,0001 ETH par demande, à répéter plusieurs fois. Celui d'Alchemy exige un solde et de l'activité sur le mainnet.

## Hébergement du front : Vercel (décidé)

**En ligne** depuis le 2026-12-02 : https://social-rho-rose.vercel.app (projet Vercel importé depuis `f-malet/social`, Root Directory `front`, variables « Production and Preview » : `NEXT_PUBLIC_REOWN_PROJECT_ID`, `NEXT_PUBLIC_CHAIN_ID=84532`, `NEXT_PUBLIC_RPC_URL` Alchemy (Tenderly jusqu'au 2026-12-03), `NEXT_PUBLIC_LOGS_BLOCK_RANGE=1000000`, `NEXT_PUBLIC_SITE_URL`, et depuis le 2026-12-07 pour les photos de profil `PINATA_JWT` et `RPC_URL_SERVER` en « Sensitive », `NEXT_PUBLIC_IPFS_GATEWAY`). Chaque push sur `main` redéploie.

- **Vercel**, décidé le 2026-11-01 : gratuit, Next.js sans modification, déploiement à chaque push, variables d'environnement séparées Preview / Production. Le plan Hobby est réservé au non commercial, à vérifier vu les dons.
- **GitHub Pages écarté** : il ne sert que des fichiers statiques, alors que le front s'appuie sur le serveur Next.js (rendu des pages dynamiques comme `/u/[pseudo]`).

## Réglages dans les tableaux de bord

- **RPC** : l'URL du RPC du front, clé Alchemy comprise, est visible dans le navigateur. Elle est protégée par les domaines autorisés de l'app Alchemy et la limite de dépense de 5 $ par mois (voir plus haut). Le RPC du déploiement (keystore `BASE_SEPOLIA_RPC_URL`) n'est jamais exposé.
- **Vercel** : les commits doivent être signés avec un email lié au compte GitHub, sinon le déploiement automatique est bloqué (« commit email could not be matched to a GitHub account »). Ce repo utilise l'adresse `noreply` de GitHub (`git config user.email`, local au repo).
- **Reown** : ajouter le domaine du site dans la liste des domaines autorisés.
- **Photos de profil** (fait le 2026-12-07) : dans Vercel `PINATA_JWT` (cocher « Sensitive », jamais de préfixe `NEXT_PUBLIC_`) et `NEXT_PUBLIC_IPFS_GATEWAY` (passerelle dédiée Pinata), puis redéployer : les variables `NEXT_PUBLIC_` sont recopiées dans le code au build.
- **⚠️ RPC côté serveur (confirmé par la doc Alchemy, page « allowlists »)** : la route `/api/avatar` lit la chaîne depuis le serveur Vercel (signature, inscription). Avec une liste de domaines autorisés, Alchemy refuse toute requête sans en-tête `Origin`, ce qui est le cas d'un serveur : avec `NEXT_PUBLIC_RPC_URL`, la route répondrait 502 « Impossible de lire la blockchain » (invisible en local, où l'on passe par Hardhat). Filtres Alchemy possibles (onglet Security) : domaines (`Origin`), IPv4 (inadapté : pas d'IP fixe sur Vercel gratuit), adresses de contrats (`eth_call`, `eth_getLogs`, `eth_getCode`, `eth_getStorageAt`), ou JWT signé par le serveur. Parade codée : la route lit `RPC_URL_SERVER` si elle existe, sinon `NEXT_PUBLIC_RPC_URL`, et vérifie les signatures de wallets classiques sans appel réseau (seuls les smart wallets passent par un `eth_call`). App Alchemy **« Social serveur »** créée le 2026-12-06 (même compte, Base, Node API seulement). **Réglé le 2026-12-07**, à refaire quand l'adresse de `Social` change : dans son onglet Security, Allowlist → Address → « Restrict to specific addresses », avec l'adresse du nouveau `Social` (la seule que la route lit) ; copier son endpoint **Base Sepolia** (menu Network de la page de l'app, pas Base Mainnet affiché par défaut) dans `RPC_URL_SERVER` sur Vercel (« Sensitive ») ; redéployer et tester un envoi de photo (étapes 7 à 12 de la procédure plus haut). Avec ce filtre, un smart wallet (ERC-1271) ne pourra pas envoyer de photo : sa vérification passe par un `eth_call` sans adresse.

## Avant la vraie prod sur Base

- **Contrats non upgradables** : un bug impose de redéployer et de migrer. Bien tester sur Sepolia avant.
- **Messages privés chiffrés publics on-chain à vie** : une faille de chiffrement ne se corrige pas pour les messages déjà envoyés.
- **Clé de déploiement** : de préférence un wallet matériel. Un déploiement sur Base coûte quelques centimes à quelques dollars.
