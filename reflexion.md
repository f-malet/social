# Idée en cours

> Rien de ce qui suit n'est implémenté. L'implémentation actuelle (voir `specs.md`) est plus simple : pas de backend relais, pas de crédits, l'utilisateur paie son gas.

## Spécification technique — Réseau social blockchain avec EIP-712

Récapitulatif des choix envisagés pour un réseau social type Twitter avec signature hors chaîne EIP-712, backend relais et paiement des actions par crédits on-chain. L'objectif est de pouvoir s'en servir comme base de développement et de soutenance.

### 1. Objectifs du système

- Permettre à un utilisateur de publier un tweet sans envoyer lui-même une transaction blockchain à chaque action.
- Prouver cryptographiquement que l'auteur a autorisé le contenu publié.
- Faire payer le gas par le backend, avec un wallet dédié.
- Débiter les crédits de l'utilisateur sur la blockchain à chaque action.
- Garder la blockchain comme source de vérité, sans base de données obligatoire au départ.
- Permettre au frontend de consulter les tweets, les événements et les soldes directement via RPC.

**Choix central :** l'utilisateur signe une autorisation EIP-712 hors chaîne. Le backend la relaie au smart contract, qui vérifie la signature avant d'exécuter l'action.

La signature ne coûte pas de gas en elle-même. La transaction on-chain qui vérifie la signature, débite les crédits et enregistre le tweet, elle, coûte du gas, payé par le backend.

### 2. Architecture envisagée

```
Frontend Next.js
  Wallet utilisateur · Signature EIP-712 · Lecture RPC
        │  Requête HTTP contenant les données et la signature
        ▼
API Routes Next.js
  Authentification · Validation · Relais · Wallet serveur
        │
        ▼
Smart contracts Solidity
  Vérification EIP-712 · Anti-rejeu · Débit des crédits · Publication
```

Le frontend lit ensuite les événements et l'état des contrats via RPC.

#### Rôle de chaque composant

| Composant | Responsabilité |
|---|---|
| Frontend | Prépare la demande, demande la signature au wallet et affiche le résultat |
| Backend Next.js | Authentifie l'utilisateur, transmet la demande signée et paie le gas |
| `SocialNetwork` | Vérifie l'autorisation, empêche les rejeux et enregistre les actions sociales |
| `SocialCredits` | Gère les crédits et leurs débits |
| `TweetCoin` | Token ERC-20 utilisé pour acheter les crédits, si ce modèle est conservé |
| RPC / événements | Permettent au frontend de lire les données et l'historique on-chain |

Ces composants peuvent être déployés séparément. Pour une première version, l'important est de conserver des responsabilités claires, sans multiplier les contrats inutilement.

### 3. Gestion des prix et des coûts, sans pool Uniswap

Système simple : TweetSol est vendu à **prix fixe en USDC**, sans pool de liquidité.

#### 3.1 Deux paramètres indépendants

| Paramètre | Rôle | Exemple |
|---|---|---|
| Prix du TweetSol | Prix payé par l'utilisateur pour acheter des tokens | 0,01 USDC |
| Coût d'un tweet | Nombre de TweetSol consommés par publication | 5 TweetSol |

Avec ces paramètres, un tweet coûte à l'utilisateur l'équivalent de 0,05 USDC.

#### 3.2 Ajuster les prix si le gas augmente

Exemple : le gas d'un tweet coûte désormais 0,06 USDC, alors que seuls 0,05 USDC sont facturés. Deux possibilités :

- **Augmenter le coût du tweet** : passer de 5 à 7 TweetSol. Au prix actuel, un tweet coûte alors 0,07 USDC.
- **Augmenter le prix de vente du TweetSol** : conserver 5 TweetSol par tweet, mais vendre chaque token plus cher.

Le premier levier ajuste la consommation de crédits ; le second ajuste le prix d'achat des crédits. Les deux peuvent être modifiés.

#### 3.3 Implémentation recommandée

Des paramètres modifiables dans les smart contracts, sans redéploiement :

- `tweetCost` : coût d'une publication en TweetSol ;
- `tweetSolPrice` : prix d'achat d'un TweetSol en USDC.

Une fonction réservée à l'administrateur modifie chaque paramètre, avec émission d'un événement pour tracer les changements.

Pour la vente à prix fixe, le contrat de vente reçoit des USDC et transfère les TweetSol correspondants selon le tarif défini. Il faut prévoir les autorisations ERC-20 nécessaires et vérifier que le contrat dispose de suffisamment de tokens à vendre.

#### 3.4 Règle de gestion

Le backend mesure le coût réel du gas et le compare à la valeur des crédits consommés.

Le coût en TweetSol est le levier opérationnel principal. Le prix de vente en USDC détermine combien les utilisateurs paient pour recharger leurs crédits.

Attention : modifier le prix ne garantit pas une marge positive. Il faut tenir compte du gas, des frais éventuels et du coût de déploiement ou de maintenance.

**Choix retenu pour le MVP :** vente de TweetSol à prix fixe en USDC, coût des actions configurable, aucune pool Uniswap.

---

## Question ouverte — Mettre en cache les données du fil côté front ?

> Rien n'est implémenté. Aujourd'hui, le fil recharge tout toutes les 15 secondes : `getPostsCount`, logs `PostCreated`, `getPost(id)` pour chaque post et `authors(address)` pour chaque auteur.

**Faut-il éviter de recharger à chaque fois des données qui ne changent jamais ?**

Constat : une partie des données est immuable, une autre non.

| Donnée | Source | Change ? |
|---|---|---|
| Auteur, texte, date d'un post | Événement `PostCreated` | Jamais |
| `hidden`, likes, dislikes | `getPost(id)` | Oui |
| Pseudo | `authors(address)` | Rarement (`changePseudo`) |

Les RPC n'offrent pas de cache exploitable : JSON-RPC passe par `POST`, et le cache des fournisseurs n'est ni maîtrisé ni garanti. Le cache serait donc côté front, en plusieurs étapes possibles :

1. **TanStack Query** (déjà présent via wagmi) : découper la clé `["feed"]` en requêtes séparées. Le contenu des posts passe en `staleTime: Infinity`, les compteurs gardent un rafraîchissement court et les pseudos un rafraîchissement lent. Il faut penser au `gcTime` et cibler les `invalidateQueries`.
2. **Chargement incrémental** : retenir le dernier bloc lu et n'appliquer que les nouveaux événements (`PostCreated`, `PostLiked`, `PostDisliked`, `PostHidden`).
3. **IndexedDB** (`persistQueryClient`) : faire survivre le cache au rechargement de la page. Les clés incluent `chainId` et l'adresse du contrat. Le cache reste jetable, puisque la blockchain est la source de vérité.

Points à trancher :
- Le gain justifie-t-il la complexité, tant que le fil se limite à 10 posts ?
- Sur Sepolia, comment gérer les reorgs : ne considérer comme définitif que ce qui est au-delà du bloc `finalized` ?
- Cette approche est-elle complémentaire d'une fonction `getPosts(ids)` côté contrat, ou d'un indexeur si un backend apparaît avec le relais EIP-712 ?

---

## Piste — Messages privés en temps réel par écoute d'événements

> Rien n'est implémenté. Aujourd'hui, `useConversations` recharge tout l'historique toutes les 15 secondes (`refetchInterval`) : deux `getLogs` `Message` depuis `dmDeployBlock`, `pubKeys` et `authors` pour chaque interlocuteur, puis le déchiffrement de tous les messages.

**Idée :** écouter les nouveaux événements au lieu de tout relire à intervalle fixe.

`useWatchContractEvent` (wagmi) sur `Message` filtré par `args: { to: moi }`. À chaque événement reçu, on invalide la requête `["conversations", moi]`. Un `refetchInterval` long (environ 60 s) reste en filet de sécurité.

| | Polling (actuel) | Écoute d'événements |
|---|---|---|
| Délai d'affichage | 0 à 15 s | Environ 4 s en HTTP, instantané en WebSocket |
| Coût par intervalle | Tout l'historique, relu et déchiffré | Une requête légère, et l'historique n'est rechargé qu'en cas de nouveau message |
| Code | Une ligne | Un hook en plus, à brancher dans le layout `/messages` |

En HTTP, wagmi interroge le nœud (`eth_getFilterChanges` ou `getLogs` sur les derniers blocs). Avec un transport `webSocket`, c'est le nœud qui pousse les événements : il suffit de changer le transport, le hook ne bouge pas.

Points à trancher :
- À combiner avec le chargement incrémental (étape 8 de la spec, cache IndexedDB) pour ne déchiffrer que les nouveaux messages au lieu de tout recharger.
- RPC WebSocket sur la chaîne cible : disponible et gratuit ?
- Les filtres `eth_newFilter` expirent sur certains RPC publics : vérifier le comportement de wagmi en cas d'expiration.
