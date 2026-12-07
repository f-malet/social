# Social — Spécifications

Réseau social type Twitter dont la source de vérité est la blockchain.

Ce document décrit ce qui est réellement implémenté, séparé entre le back (contrat) et le front. Les idées non implémentées sont dans [`idée en cours.md`](idée%20en%20cours.md).

---

## Vue d'ensemble

- L'utilisateur se connecte avec son wallet et **envoie lui-même ses transactions** (il paie son gas).
- Aucun serveur ni base de données : le front lit directement la blockchain via RPC. Les événements sont lus par tranches de blocs (`getLogsInRanges.ts`), car les RPC limitent la plage d'un appel `eth_getLogs`. Les données sont relues toutes les minutes (la messagerie toutes les 15 s) ; une relecture qui échoue (par exemple `429 rate limit exceeded`) est réessayée, et les données déjà affichées restent à l'écran.
- Réseaux configurés : Hardhat (local, utilisé pour les tests manuels) et Sepolia.

## Back (`back/`)

### Stack

- Hardhat 3, Solidity ^0.8.34, OpenZeppelin v5 (`Ownable`).
- Six contrats : `contracts/Social.sol` (profils, posts, votes, retweets, modération), `contracts/DM.sol` (messagerie privée chiffrée, voir [Contrat `DM`](#contrat-dm-messagerie-privée)), `contracts/Follows.sol` (abonnements, voir [Contrat `Follows`](#contrat-follows-abonnements)), `contracts/Donations.sol` (dons en SOC, voir [Contrat `Donations`](#contrat-donations-dons-en-soc)), `contracts/SocialToken.sol` et `contracts/Boosts.sol` (voir [Token SOC et trésorerie](#token-soc-et-trésorerie)). `contracts/mocks/MockUSDC.sol` sert seulement aux tests et à la chaîne locale.
- Tests d'intégration TypeScript dans `test/` (292 tests : Social, DM, Follows, Donations, SocialToken, Boosts, MockUSDC), fixtures `loadFixture`. `test/helpers/permit.ts` signe un permit SOC comme le ferait un wallet, pour les tests de Boosts et de Donations.
- Déploiement Ignition : un module par brique (`Social.ts`, `DM.ts`, `Follows.ts`, `Token.ts` pour SocialToken et Boosts, `Donations.ts` qui réutilise `Token.ts`), et un module global par environnement : `Local.ts` (tout, MockUSDC compris, dans l'ordre Social, DM, MockUSDC, SocialToken, Boosts, Donations, Follows, pour des adresses fixes sur un nœud neuf ; utilisé par `npm run chain`) et `Deploy.ts` (Base Sepolia, Base ; adresse de l'USDC en paramètre). Détails dans le [README](README.md#comment-le-déploiement-est-organisé).
- Développement en TDD strict : test rouge d'abord, puis le minimum de code, puis refactor.

### Constantes

| Constante | Valeur | Rôle |
|---|---|---|
| `MAX_PSEUDO_LENGTH` | 12 | Longueur maximale d'un pseudo |
| `MAX_POST_BYTES` | 640 | Plafond de sécurité d'un post, en octets |
| `MAX_REPLIES_PER_POST` | 65 535 | Nombre maximal de réponses à un post (`nbReplies` est un `uint16`) |
| `MAX_HASHTAGS_PER_POST` | 5 | Nombre maximal de hashtags distincts dans un post |
| `MAX_HASHTAG_LENGTH` | 32 | Longueur maximale d'un hashtag, `#` exclu |
| `MAX_MENTIONS_PER_POST` | 3 | Nombre maximal de mentions distinctes dans un post |
| `MAX_AVATAR_CID_LENGTH` | 100 | Longueur maximale du CID d'une photo de profil (un CID fait 46 à 59 caractères) |

### Données

| Élément | Contenu |
|---|---|
| `Post` | `author`, `hidden`, `isReply`, `nbReposts` (`uint64`), `nbReplies` (`uint16`), `nbLikes`, `nbDislikes`, `parentId`. Les cinq premiers tiennent dans un seul slot ; `parentId` n'est écrit que pour une réponse |
| `replies` | `id → uint[]` (privé) : les réponses d'un post autonome, de la plus ancienne à la plus récente |
| `Author` | `pseudo`, `exists`, `nbPosts` |
| `posts` | Tableau de `Post` ; l'id d'un post est son index |
| `authors` | `address → Author` (public) |
| `isAdmin` | `address → bool` (public) |
| `hasReposted` | `id → address → bool` (public) : qui a retweeté quel post |
| `pseudoOwners` | `hash du pseudo normalisé → address` (privé) : propriétaire de chaque pseudo, `address(0)` si libre |
| `TaggedPost` | `id` et `timestamp` (deux `uint64`, un seul slot) : un post portant un hashtag, avec sa date de publication |
| `hashtagPosts` | `nom du hashtag → TaggedPost[]` (privé) : les posts de chaque hashtag, dans l'ordre de publication |
| `hashtags` | Tableau des noms de hashtags (privé), dans l'ordre de création : un mapping ne permet pas de lister ses clés |
| `avatars` | `address → string` (public) : CID IPFS de la photo de profil, vide sans photo. À part de `Author` pour ne pas changer ce que renvoie `authors` |

Le **texte d'un post n'est pas stocké** : il n'existe que dans l'événement `PostCreated`.

### Fonctions

| Fonction | Accès | Description |
|---|---|---|
| `register(pseudo)` | Tout le monde | Inscrit l'appelant avec un pseudo |
| `createPost(content)` | Inscrit | Publie un post |
| `likePost(id)` | Inscrit | Like un post |
| `dislikePost(id)` | Inscrit | Dislike un post |
| `repostPost(id)` | Inscrit | Retweete le post d'un autre |
| `hidePost(id)` | Auteur du post ou admin | Masque un post |
| `promoteAdmin(user)` | Owner | Donne le rôle admin |
| `revokeAdmin(user)` | Owner | Retire le rôle admin |
| `getPostsCount()` | Lecture | Nombre total de posts |
| `getPost(id)` | Lecture | Données d'un post |
| `getHashtagsCount()` | Lecture | Nombre de hashtags distincts déjà utilisés |
| `getHashtags(offset, limit)` | Lecture | Une page de la liste des hashtags, dans l'ordre de création |
| `getHashtagPostsCount(name)` | Lecture | Nombre de posts d'un hashtag (nom en minuscules, sans `#`) |
| `getHashtagPosts(name, offset, limit)` | Lecture | Une page des ids de posts d'un hashtag, du plus récent au plus ancien |
| `countHashtagPostsSince(name, since)` | Lecture | Nombre de posts d'un hashtag publiés depuis `since` (timestamp) ; parcourt depuis la fin et s'arrête au premier plus ancien |
| `replyToPost(parentId, content)` | Inscrit | Publie une réponse à un post autonome |
| `getReplies(id, offset, limit)` | Lecture | Une page des ids des réponses d'un post, de la plus ancienne à la plus récente ; vide si le post est masqué |
| `isPostHidden(id)` | Lecture | Vrai si le post est masqué, ou si c'est une réponse dont le parent est masqué (lu par `Boosts`) |
| `setAvatar(cid)` | Inscrit | Enregistre le CID IPFS de sa photo (vide : retire la photo). Lettres et chiffres seulement, 100 caractères au plus, sinon `InvalidAvatarCid` |
| `getAvatars(addresses)` | Lecture | Les CID de plusieurs comptes en un appel, dans l'ordre des adresses (vide sans photo) |
| `getAuthorByPseudo(pseudo)` | Lecture | Adresse qui possède ce pseudo (insensible à la casse), `address(0)` si libre ; revert si le pseudo est mal formé |

### Règles de gestion

**Pseudos**
- Caractères autorisés : `a-z`, `A-Z`, `0-9`, `_`.
- De 1 à 12 caractères.
- Insensible à la casse : l'unicité repose sur le hash du pseudo normalisé en minuscules.
- Une seule inscription par adresse.
- Un pseudo est définitif : il ne peut pas être changé.
- Chaque pseudo pris enregistre l'adresse de son propriétaire (`pseudoOwners`) : c'est ce qui permet `getAuthorByPseudo`. Le slot de stockage est le même qu'avec un simple booléen, donc pas de gas en plus à l'inscription.

**Posts**
- Non vide, 640 octets maximum côté contrat (la limite de 160 caractères est imposée par le front).
- Le texte est émis dans `PostCreated(id, author, content, timestamp)`, jamais stocké.
- Seuls les utilisateurs inscrits peuvent publier.

**Hashtags**
- C'est le contrat qui extrait les hashtags du texte, dans `createPost` : la signature ne change pas, rien n'est envoyé en plus et personne ne peut indexer un post sous un hashtag qu'il ne contient pas.
- Un hashtag commence par `#` en début de texte ou après un caractère qui n'est ni `[A-Za-z0-9_]` ni `#` (`a#b` et `##b` ne comptent pas). Son nom est la suite de `[A-Za-z0-9_]` qui suit, avec au moins une lettre (`#2` reste un numéro de post). Il est ignoré s'il est collé à un caractère non ASCII (`#café` n'indexe pas `caf`).
- Insensible à la casse : le nom est mis en minuscules (`#Web3` et `#web3` sont le même hashtag) et un hashtag répété dans un post ne compte qu'une fois.
- 32 caractères au plus (`HashtagTooLong`) et 5 hashtags distincts au plus par post (`TooManyHashtags`) : au-delà, le post est refusé, pour borner le gas. Le front bloque avant la signature.
- Index on-chain plutôt qu'événements : un mapping `nom → [(id, timestamp)]` se lit directement, sans parcourir des logs par tranches de blocs ni dépendre des limites des RPC. Le timestamp est stocké parce que `Post` n'a pas de date (elle n'est que dans `PostCreated`) et que les tendances comptent les posts des 7 derniers jours.
- Coût mesuré de `createPost` : sans hashtag 64 k gas, avec 2 hashtags déjà existants 133 k, avec 5 nouveaux hashtags 460 k (un nouveau hashtag ajoute son nom à `hashtags`). Sur Base, l'essentiel du coût reste les frais L1 liés à la taille de la transaction, inchangée.
- Limite : un post masqué reste dans l'index de ses hashtags.

**Mentions**
- C'est aussi le contrat qui repère les `@pseudo` du texte, dans la même lecture que les hashtags (`_extractTags`), pour les posts comme pour les réponses.
- Une mention commence par `@` en début de texte ou après un caractère qui n'est ni `[A-Za-z0-9_]` ni `@` (`bob@carol.com` et `@@bob` ne comptent pas), suivi de 1 à 12 caractères `[A-Za-z0-9_]`, comme un pseudo. Elle est ignorée si elle est plus longue ou collée à un caractère non ASCII (`@bobé`). Casse ignorée, doublons comptés une fois.
- Pour chaque mention d'un pseudo inscrit (`pseudoOwners`), le contrat émet `Mentioned(postId, user)`. **Rien n'est stocké** : le front retrouve les mentions d'un compte en filtrant cet événement sur `user` (indexé). Un `@inconnu` n'émet rien.
- 3 mentions distinctes au plus par post, pseudos inconnus compris (`TooManyMentions`) : le front peut ainsi bloquer avant la signature sans lire la chaîne.
- Coût mesuré de `createPost` : sans mention 65 k gas (+0,8 k pour la lecture des `@`), avec 1 mention 72 k, avec 3 mentions dont une inconnue 97 k.
- Se mentionner soi-même émet aussi l'événement. Un post masqué garde ses événements ; le front l'écarte.

**Réponses**
- Un seul niveau : un post est soit autonome, soit une réponse à un post autonome. Une réponse est un `Post` comme les autres (même tableau, même `PostCreated`, mêmes votes, retweets, hashtags, masquage et boosts), avec `isReply` et `parentId` en plus. Elle compte dans `nbPosts` de son auteur.
- `replyToPost` refuse une réponse à une réponse (`CannotReplyToReply`) et à un post masqué (`CannotReplyToHiddenPost`). Le front, depuis une réponse, envoie l'id de son parent. On peut répondre à son propre post.
- Le parent compte ses réponses (`nbReplies`, lu avec `getPost`, sans appel en plus) et garde leurs ids (`replies`). Au-delà de 65 535 réponses : `TooManyReplies`.
- Parent masqué ⇒ réponses considérées comme masquées : leur drapeau `hidden` ne change pas, mais `getReplies` renvoie une liste vide, `isPostHidden` renvoie vrai, et votes, retweets et boosts sont refusés.
- `createPost` n'écrit que les champs non nuls du post (écrire un zéro coûte quand même du gas) : 64 k gas au lieu de 69 k avant les réponses. Une réponse coûte 135 k (la première d'un post, qui crée le tableau `replies`) puis 101 k.

**Votes**
- Un seul vote par adresse et par post, like ou dislike.
- Le vote est définitif : pas de retrait ni de changement.
- Le post doit exister et ne pas être masqué (`CannotVoteHiddenPost`), y compris par son parent pour une réponse. Avant, seul le front cachait les boutons.

**Retweets**
- Retweet simple : pas de texte ajouté. Un retweet n'est pas un nouveau post (pas d'entrée dans `posts`, pas d'id) : c'est l'événement `PostReposted(id, reposter, timestamp)` qui pointe vers l'original. Le contenu, les votes et le masquage restent ceux de l'original.
- On ne retweete pas son propre post, ni un post masqué (ou une réponse dont le parent est masqué), et une seule fois par post.
- Définitif : pas d'annulation pour l'instant (`hasReposted` permettrait d'ajouter un `unrepost` plus tard).
- Le post doit exister.
- `nbReposts` est un `uint64` rangé dans le même slot que `author` et `hidden` : pas de slot de stockage en plus (`createPost` +354 gas).

**Modération**
- `hidePost` est réservé à l'auteur du post ou à un admin.
- Un post déjà masqué ne peut pas être masqué à nouveau.
- Masquer ne supprime rien : le drapeau `hidden` est lu par le front, le texte reste dans les logs.

**Rôles**
- L'owner est admin dès le déploiement.
- Seul l'owner promeut ou révoque des admins ; on ne promeut pas un admin existant et on ne révoque pas un non-admin.

### Événements

`AuthorRegistered`, `PostCreated`, `PostLiked`, `PostDisliked`, `PostReposted`, `PostHidden`, `AdminPromoted`, `AdminRevoked`, `Mentioned(postId indexed, user indexed)`, `AvatarChanged(author indexed, cid)`.

### Erreurs personnalisées

`NotRegistered`, `AlreadyRegistered`, `EmptyPseudo`, `PseudoTaken`, `InvalidPseudoCharacter`, `PseudoTooLong`, `EmptyPost`, `PostTooLong`, `TooManyHashtags`, `HashtagTooLong`, `TooManyMentions`, `PostNotFound`, `AlreadyVoted`, `CannotRepostOwnPost`, `CannotRepostHiddenPost`, `AlreadyReposted`, `CannotVoteHiddenPost`, `CannotReplyToReply`, `CannotReplyToHiddenPost`, `TooManyReplies`, `NotPostAuthorOrAdmin`, `AlreadyAdmin`, `NotAdmin`, `AlreadyHidden`, `InvalidAvatarCid`.

### Contrat `DM` (messagerie privée)

Le contrat ne chiffre rien et ne voit jamais un message en clair : il sert d'annuaire de clés publiques et de boîte aux lettres. Le chiffrement est fait dans le navigateur (voir [Messagerie privée](#messagerie-privée)).

| Élément | Contenu |
|---|---|
| `MAX_MESSAGE_BYTES` | 4096 octets, taille maximale du payload chiffré |
| `social` | Adresse du contrat Social, fixée au déploiement (`immutable`), lue via `authors(address)` |
| `pubKeys` | `address → bytes32` (public) : clé publique X25519 de messagerie |

| Fonction | Accès | Description |
|---|---|---|
| `setPubKey(key)` | Inscrit sur Social | Publie (ou remplace) la clé publique de l'appelant |
| `send(to, data)` | Expéditeur et destinataire avec une clé | Émet le message chiffré dans l'event `Message` |

**Règles**
- `setPubKey` : l'appelant doit être inscrit sur Social, la clé ne peut pas être nulle. Une clé existante peut être remplacée par le contrat (le front ne le fait jamais).
- `send` : l'expéditeur **et** le destinataire doivent avoir publié une clé (le destinataire a besoin de la clé de l'expéditeur pour déchiffrer). Payload non vide, 4096 octets maximum. S'écrire à soi-même est autorisé.
- Le message n'est **jamais stocké** : il n'existe que dans l'event `Message`.
- `setPubKey` et `send` sont appelés directement par l'utilisateur : l'identité repose sur `msg.sender`, un appel relayé par un autre contrat casserait l'authentification.

**Événements** : `PubKeySet(user indexed, pubKey)`, `Message(from indexed, to indexed, data, timestamp)`. `from` et `to` étant indexés, chacun retrouve ses messages reçus et envoyés en filtrant les logs.

**Erreurs** : `NotRegistered`, `EmptyPubKey`, `MissingPubKey`, `EmptyMessage`, `MessageTooLong`.

**Public par nature** : qui écrit à qui, quand, et la taille de chaque message restent visibles on-chain. Seul le contenu est chiffré.

### Contrat `Follows` (abonnements)

Les abonnements entre comptes (le graphe social), dans un contrat à part comme `DM` : `Social` approche de la limite de taille d'un contrat (19,2 Ko sur 24 Ko, EIP-170), et les abonnements sont un sujet distinct des posts. `Social` ne sert qu'à vérifier les inscriptions.

| Élément | Contenu |
|---|---|
| `MAX_FOLLOWING` | 100 comptes suivis au plus par compte |
| `social` | Adresse du contrat Social, fixée au déploiement (`immutable`), lue via `authors(address)` |
| `following` | `address → address[]` (privé) : les comptes suivis, dans l'ordre (sauf après un désabonnement, voir plus bas) |
| `followingPosition` | `address → address → uint` (privé) : position dans la liste plus 1 ; 0 = ne suit pas |
| `followersCount` | `address → uint` (public) : nombre d'abonnés |

| Fonction | Accès | Description |
|---|---|---|
| `follow(user)` | Inscrit sur Social | S'abonne à `user` |
| `unfollow(user)` | Tout le monde | Se désabonne de `user` |
| `isFollowing(follower, user)` | Lecture | `follower` suit-il `user` ? |
| `followingCount(follower)` | Lecture | Nombre de comptes suivis |
| `getFollowing(follower)` | Lecture | La liste des comptes suivis, en une fois (100 au plus, pas de pagination) |

**Règles**
- `follow` : l'appelant et `user` doivent être inscrits sur Social ; pas d'abonnement à soi-même ; pas de double abonnement ; au plus 100 comptes suivis. La limite existe pour le fil Abonnements, qui lit les posts de tous les comptes suivis en une requête : une liste sans fin finirait par être refusée ou ralentie par le RPC.
- `unfollow` : sans vérification d'inscription, on peut toujours se désabonner. Le dernier compte de la liste prend la place du compte retiré (suppression sans boucle, coût constant) : l'ordre de la liste n'est plus celui des abonnements.
- Les abonnements sont publics : n'importe qui peut lire qui suit qui.

**Événements** : `Followed(follower indexed, followed indexed)`, `Unfollowed(follower indexed, followed indexed)`.

**Erreurs** : `NotRegistered(user)` (l'appelant ou le compte visé), `CannotFollowSelf`, `AlreadyFollowing(user)`, `NotFollowing(user)`, `TooManyFollowing(max)`.

**Gas** (mesuré en test) : `follow` ≈ 118 000, `unfollow` ≈ 44 000. Taille du contrat : 4,4 Ko.

### Contrat `Donations` (dons en SOC)

Un auteur inscrit envoie des SOC à un autre. **Une commission est brûlée** (5 % au déploiement, réglable par l'owner de 0 à 50 %) : l'USDC qui les garantissait devient de l'excédent dans `SocialToken`, c'est-à-dire du revenu pour la trésorerie. Le reste va directement du donateur au destinataire : le contrat ne détient jamais de SOC. Chaque don est enregistré pour que d'autres fonctionnalités puissent s'appuyer dessus (par exemple, réserver quelque chose aux donateurs).

Pourquoi un contrat plutôt qu'un simple `transfer` de SOC : un transfert direct ne prélève pas de commission, ne vérifie pas l'inscription sur Social et ne distingue pas un don d'un autre transfert. Pourquoi un contrat séparé plutôt qu'une fonction de `SocialToken` : le token reste indépendant de Social (il ne connaît que l'USDC), comme pour `Boosts`.

| Élément | Contenu |
|---|---|
| `token`, `social` | Adresses de `SocialToken` et de `Social`, fixées au déploiement (`immutable`) |
| `donationFeeBps` | Commission en points de base sur 10 000 (public) : 500, soit 5 %, au déploiement |
| `MAX_DONATION_FEE_BPS` | 5 000, soit 50 % : un don garde au moins la moitié de sa valeur |
| `donated` | `donateur → destinataire → total` (public), en unités de SOC, commission comprise |

| Fonction | Accès | Description |
|---|---|---|
| `donate(to, amount)` | Donateur et destinataire inscrits | Après un `approve(Donations, amount)` sur `SocialToken` |
| `setDonationFeeBps(feeBps)` | Owner (`Ownable`, le déployeur) | Change la commission des dons suivants, de 0 à `MAX_DONATION_FEE_BPS` |
| `donateWithPermit(to, amount, deadline, v, r, s)` | Idem | Une seule transaction : le `permit` signé remplace l'`approve` (dans un `try/catch`, comme `Boosts.boostWithPermit`) |

**Règles**
- Montant non nul, pas de don à soi-même, donateur **et** destinataire inscrits sur Social.
- Commission = `amount × donationFeeBps / 10 000`, **arrondie vers le haut** (`Math.mulDiv`, `Rounding.Ceil`), en faveur de la trésorerie. Pour 100 SOC à 5 % : 5 brûlés, 95 reçus. À 0 %, rien n'est brûlé.
- Changer la commission ne touche que les dons suivants : la commission de chaque don passé reste dans son événement `Donation`. Au-delà de 50 % : `DonationFeeTooHigh(feeBps, max)` ; un autre compte que l'owner : `OwnableUnauthorizedAccount`.
- Ordre checks-effects-interactions : `donated` et l'event, puis `token.burnFrom(donateur, commission)` et `token.transferFrom(donateur, destinataire, amount − commission)`. Les deux consomment l'autorisation donnée au contrat, qui doit donc valoir `amount`.
- Autorisation ou solde insuffisants : `ERC20InsufficientAllowance` / `ERC20InsufficientBalance` du SOC, tout le don est annulé.
- Un transfert d'ERC-20 n'appelle pas le destinataire : contrairement à l'ancien envoi d'ETH, rien ne peut bloquer le don.
- Pas de message joint, dons à une personne (pas à un post).
- Gas mesuré : ~117 000 pour un premier don à quelqu'un qui n'a encore aucun SOC, ~83 000 ensuite, ~119 000 avec `donateWithPermit`.

**Événements** : `Donation(from indexed, to indexed, amount, fee, timestamp)`, le destinataire a reçu `amount − fee` ; `DonationFeeChanged(oldFeeBps, newFeeBps)`.

**Erreurs** : `NotRegistered(user)` (donateur ou destinataire), `EmptyDonation`, `CannotDonateToSelf`, `DonationFeeTooHigh`.

**Public par nature** : qui donne à qui, combien et quand est visible on-chain. Réserver du contenu aux donateurs ne peut se faire que dans le front, ou en chiffrant ce contenu : le texte des posts est lisible par tous dans les events.

**Historique** : jusqu'au 2026-12-01, `Donations` transférait de l'ETH (`donate(to)` payable, sans commission). Remplacé par les dons en SOC, testés en local le même jour.

### Conventions de code et de test

- Custom errors, events et structs déclarés au niveau du fichier.
- Fonctions publiques en haut du contrat, helpers privés en bas.
- Tests rangés en `checks` puis `effects`, plus `interactions` (ou `transfers`) quand la fonction appelle un autre contrat.

## Front (`front/`)

### Stack

- Next.js 16 (App Router), React 19, TypeScript, Tailwind 4.
- wagmi 3 + viem pour la lecture et l'écriture on-chain, Reown AppKit pour la connexion du wallet, TanStack Query pour le cache.
- `libsodium-wrappers` pour le chiffrement, chargé à la demande (uniquement sur les pages de messagerie).
- Le script `npm run sync-abi` synchronise les ABI dans `src/contracts/socialAbi.ts` et `src/contracts/dmAbi.ts`.

### Configuration

Variables d'environnement requises :

| Variable | Rôle |
|---|---|
| `NEXT_PUBLIC_REOWN_PROJECT_ID` | Identifiant de projet Reown |
| `NEXT_PUBLIC_CHAIN_ID` | Chaîne visée : `31337` (Hardhat local, par défaut) ou `84532` (Base Sepolia). Lue une seule fois dans `src/config/chain.ts`, que toutes les configs de contrats, wagmi et AppKit utilisent ; le wallet ne se voit proposer que cette chaîne |
| `NEXT_PUBLIC_RPC_URL` | RPC du front, facultatif : sans lui, wagmi passe par le RPC par défaut de la chaîne. Sur Base Sepolia, Alchemy Pay As You Go (clé restreinte au domaine du site), qui accepte de grandes tranches de blocs sans limite de débit gênante (voir [deploiement.md](deploiement.md#lecture-des-événements--le-choix-du-rpc)) |
| `NEXT_PUBLIC_LOGS_BLOCK_RANGE` | Nombre de blocs lus par appel `eth_getLogs`, facultatif : illimité en local, 50 000 par défaut ailleurs, `1000000` sur Base Sepolia. Une tranche refusée par le RPC affiche une erreur qui nomme la plage et cette variable |
| `NEXT_PUBLIC_SITE_URL` | Adresse du site annoncée aux wallets par Reown (défaut `http://localhost:3000`) |
| `PINATA_JWT` | Clé d'API Pinata pour déposer les photos de profil sur IPFS. **Secrète, sans `NEXT_PUBLIC_`** : lue seulement par la route serveur `/api/avatar`. Absente : l'envoi de photo répond « non configuré » |
| `RPC_URL_SERVER` | RPC lu par la route serveur `/api/avatar`, facultatif (à défaut `NEXT_PUBLIC_RPC_URL`). **Secret, sans `NEXT_PUBLIC_`.** Nécessaire en ligne : la clé Alchemy du front est limitée aux domaines du site, et Alchemy refuse toute requête sans en-tête `Origin`, ce qui est le cas d'un serveur. Une deuxième app Alchemy du même compte, filtrée sur les adresses des contrats |
| `NEXT_PUBLIC_IPFS_GATEWAY` | Passerelle IPFS qui affiche les photos, facultative : la passerelle dédiée Pinata (`https://<nom>.mypinata.cloud`), sinon `https://ipfs.io`, plus lente |

Les adresses des contrats et leurs blocs de déploiement (point de départ de la lecture des événements) ne sont pas des variables : `npm run sync-deployments` les lit dans `back/ignition/deployments/chain-*/` (`deployed_addresses.json`, et `journal.jsonl` pour les blocs et l'adresse de l'USDC passée à SocialToken) et génère `src/config/deployments.ts`, commité et indexé par chainId. `src/config/deployment.ts` choisit l'entrée de la chaîne visée ; sans elle, le front refuse de démarrer. Le modèle des variables, commenté, est `front/.env.example`.

### Fonctionnalités

**Connexion du wallet**
- Bouton de connexion via Reown AppKit.
- Si le wallet n'est pas sur le réseau du contrat (Hardhat), un bouton propose de changer de réseau.

**Inscription**
- Si l'adresse connectée n'est pas inscrite, affichage du formulaire de pseudo.
- Validation côté front : 1 à 12 caractères, lettres, chiffres et `_`, casse ignorée.

**Publication**
- Formulaire accessible aux utilisateurs inscrits, avec compteur de caractères.
- Limite de 160 caractères, post vide refusé.
- Compteur « n/5 hashtags » dès qu'il y a un hashtag ; au-delà de 5 hashtags distincts ou avec un hashtag de plus de 32 caractères, un message s'affiche et « Publier » est désactivé. Même chose pour les mentions : compteur « n/3 mentions », blocage au-delà de 3. `src/lib/tags.ts` reprend exactement les règles du contrat.
- Les erreurs du contrat sont traduites en messages lisibles.

**Fil d'actualité**
- Deux onglets sur l'accueil : **Tous** (par défaut) et **Abonnements**. « Tous » est le fil décrit ci-dessous, chronologique et le même pour tout le monde : pas d'algorithme, seule la mise en avant payante en SOC change l'ordre, et elle est signalée.
- Onglet « Abonnements » : les posts et retweets des comptes suivis par le wallet connecté, par pages de 10, du plus récent au plus ancien. Lecture : `getFollowing(moi)`, puis événements `PostCreated` filtrés sur `author` et `PostReposted` filtrés sur `reposter`, avec la liste des comptes suivis (un « ou » sur un champ indexé, une seule requête par tranche de blocs). Les réponses des comptes suivis y figurent, comme sur leur profil. Sans wallet : « Connecte ton wallet pour voir les posts des comptes que tu suis. » ; sans abonnement : « Tu ne suis encore personne. Va sur un profil et clique Suivre. ».
- Affiche les entrées par pages de 10, posts et retweets mélangés, du plus récent au plus ancien (ordre des blocs puis des logs). Un bouton « Voir plus » charge la page suivante ; à la fin, « Tu as tout vu ».
- Pagination par curseur (`useInfiniteQuery`) : chaque page repart de la dernière entrée affichée (bloc et position du log) pour les retweets, et du plus petit id de post autonome retenu pour les posts. Un retweet tombé entre deux pages n'est ni perdu ni doublé. Au rafraîchissement, les pages déjà chargées sont relues dans l'ordre.
- Les réponses n'y figurent pas : on lit `getPost` des derniers ids par paquets de 20 et on garde les 10 derniers posts autonomes. Un retweet d'une réponse, lui, apparaît.
- Rafraîchissement automatique toutes les minutes.
- Lecture : pour chaque page, les 10 posts autonomes suivants (en partant de `getPostsCount`), dont on lit les événements `PostCreated` ; tous les événements `PostReposted` depuis le déploiement sont lus aussi. On garde les 10 plus récents, puis on lit les posts concernés (`getPost` pour les votes et le masquage, `PostCreated` pour le texte et la date) : un retweet peut pointer vers un post plus ancien que les 10 derniers. Pseudos lus via `authors(address)`.
- Chaque post affiche le pseudo (lien vers le profil), l'adresse raccourcie, l'id, la date (locale `fr-FR`), le texte et les compteurs 👍 / 👎 / 🔁.
- Un retweet affiche le post d'origine sous une ligne « 🔁 @pseudo a retweeté » (lien vers le profil). Un même post peut apparaître deux fois, comme post et comme retweet.
- Un post masqué n'est plus affiché du tout, ni ses retweets ; une réponse dont le parent est masqué non plus (`fetchPostsByIds` lit aussi les parents). Le fil peut donc montrer moins de 10 entrées.
- États gérés : chargement, erreur de lecture (nœud local arrêté ?), fil vide.

**Hashtags**
- Dans le texte des posts, chaque hashtag est un lien vers `/tag/<nom>`, en gardant la casse écrite (`#Web3` mène à `/tag/web3`). De même, chaque mention mène au profil (`@Alice` → `/u/alice`) ; un `@inconnu` mène à « Profil introuvable », pour ne pas lire la chaîne à chaque mention.
- Page `/tag/<nom>`, insensible à la casse : `getHashtagPosts(nom, offset, 10)` donne les ids par pages de 10, du plus récent au plus ancien (« Voir plus »), puis le texte et les compteurs sont lus comme pour le fil. Les posts masqués sont écartés. Un nom invalide (`/tag/café`, `/tag/2026`) affiche « Hashtag invalide » sans lecture. Rafraîchissement toutes les minutes et après une publication.
- Page **Tendances** (`/trends`, lien dans le header) : les 5 hashtags les plus utilisés sur 7 jours. Lecture de la liste (`getHashtags` par pages de 100), puis `countHashtagPostsSince(nom, heure du dernier bloc − 7 jours)` pour chacun, en parallèle. L'heure de référence est celle du dernier bloc, comme dans le contrat. À égalité, le hashtag créé le plus récemment passe devant.
- Limite connue : un post masqué compte dans les tendances, et dans le compteur 💬 de son parent.

**Réponses**
- Sur chaque post visible, un bouton 💬 avec le nombre de réponses déplie le fil **sous la carte**, sans changer de page : les réponses sont lues à l'ouverture seulement (`getReplies` par pages de 10, plus ancienne d'abord, « Voir plus » s'il en reste), suivies du formulaire de réponse (mêmes règles que la publication, bouton « Répondre », appel `replyToPost`). Sur une réponse, 💬 déplie le fil de son parent (un seul niveau) ; les réponses affichées dans un fil n'ont pas de bouton 💬.
- Une réponse affiche « En réponse à @x » (lien vers le parent). L'id `#n` de chaque post est un lien permanent vers `/post/<n>` : le post et ses réponses déjà dépliées ; l'id d'une réponse affiche le fil de son parent. Post masqué : seulement « Ce post a été masqué. ». Id invalide ou inexistant : « Post introuvable ».
- Les réponses apparaissent dans le profil de leur auteur et sur les pages de hashtag. Une réponse masquée, ou dont le parent est masqué, n'est affichée nulle part.

**Masquage**
- Sur chaque post visible, un bouton « 🙈 Masquer » apparaît pour son auteur et pour les admins (`isAdmin` lu dans le contrat), seulement sur le bon réseau.
- Le masquage est définitif : un premier clic demande confirmation (« C'est définitif »), le second envoie `hidePost`. Après confirmation de la transaction, toutes les données sont rechargées : le post disparaît partout, ses réponses aussi.

**Administration**
- Page `/admin`, avec un lien « Admin » dans le header visible seulement pour l'owner de `Social` (`owner()`). Un autre compte qui ouvre la page voit « réservée au propriétaire du contrat ».
- Liste des admins actuels : le contrat ne les énumère pas, donc les candidats sont l'owner (admin dès le déploiement, sans événement) et les adresses des événements `AdminPromoted` ; `isAdmin` dit lesquels le sont encore. Chaque ligne montre le pseudo, l'adresse raccourcie, « propriétaire » pour l'owner, et un bouton « Retirer » (`revokeAdmin`).
- Bloc « Commission des dons » : le taux actuel (`donationFeeBps`) et, pour l'owner de `Donations`, un champ en % (point ou virgule, 2 décimales au plus, de 0 à 50) et « Enregistrer » (`setDonationFeeBps`). Le formulaire de don relit le taux après la transaction.
- Formulaire « Ajouter un admin » : un pseudo (résolu avec `getAuthorByPseudo`, casse ignorée) ou une adresse `0x…`, puis `promoteAdmin`. Après chaque transaction, tout est rechargé, y compris les boutons « Masquer ».

**Votes**
- Chaque post visible affiche deux boutons 👍 / 👎 avec leurs compteurs.
- Les boutons ne sont actifs que si le wallet est connecté, sur le bon réseau, inscrit, et n'a pas encore voté sur ce post.
- Les votes de l'utilisateur sont lus dans les événements `PostLiked` / `PostDisliked` filtrés sur son adresse (`voter` est indexé) ; le vote déjà émis est mis en évidence.
- Après confirmation de la transaction, le fil et les votes sont rechargés.

**Retweets**
- Bouton 🔁 avec le compteur, à côté des votes.
- Actif seulement si le wallet est connecté, sur le bon réseau, inscrit, que le post n'est pas le sien et qu'il ne l'a pas déjà retweeté.
- Les retweets de l'utilisateur sont lus dans les événements `PostReposted` filtrés sur son adresse (`reposter` est indexé) ; un post déjà retweeté a son bouton mis en évidence.
- Après confirmation, le fil, les profils et les retweets de l'utilisateur sont rechargés.

**Profil**
- Page `/u/<pseudo>`, insensible à la casse : le pseudo de l'URL est résolu avec `getAuthorByPseudo`. Pseudo mal formé ou libre : « Profil introuvable ».
- En-tête : pseudo (avec sa casse réelle, lu via `authors`), adresse raccourcie, nombre de posts, « X abonnés · Y abonnements » (`followersCount`, `followingCount`), et sauf sur son propre profil les boutons « Suivre » et « Message » (`/messages?to=…`).
- Bouton « Suivre » : actif si le compte connecté est inscrit et sur le bon réseau. Une fois abonné, il devient « Abonné », qui affiche « Se désabonner » au survol. Après confirmation, les compteurs et le fil Abonnements sont relus.
- Deux onglets : **Posts et retweets** (par défaut) et **Mentions**.
- Onglet « Posts et retweets » : les entrées de l'auteur par pages de 10 (« Voir plus »), du plus récent au plus ancien : événements `PostCreated` filtrés sur `author` et `PostReposted` filtrés sur `reposter` (tous deux indexés), puis lecture des posts concernés. Mêmes cartes que le fil (votes, retweet, lien ✉️), rafraîchissement toutes les minutes.
- Onglet « Mentions » : les posts et réponses qui citent ce compte, par pages de 10 (« Voir plus »), du plus récent au plus ancien : événements `Mentioned` filtrés sur `user`, puis lecture des posts. Les posts masqués sont écartés. Public sur tous les profils, comme les dons. Vide : « Personne n'a encore mentionné @x. ».
- Lien « Mon profil » dans le header, visible quand le compte connecté est inscrit.

**Photos de profil**
- Partout où un compte apparaît, l'avatar montre sa photo IPFS (`avatars`) par-dessus le rond en dégradé avec l'initiale ; l'initiale reste visible pendant le chargement, et revient si la passerelle ne répond pas. Les photos d'un fil entier sont lues en un seul appel `getAvatars` (les demandes d'un même rendu sont regroupées), puis gardées 5 minutes en cache.
- Sur son propre profil : « Ajouter une photo » / « Changer la photo », et « Retirer ». Le navigateur recadre l'image en carré et la réduit en 256 × 256 WebP (quelques dizaines de Ko, sans les métadonnées EXIF comme la position GPS).
- Envoi : le wallet signe un message daté (« Social : envoyer ma photo de profil sur IPFS », adresse, date), le front envoie l'image et la signature à la route `/api/avatar`, qui renvoie le CID ; puis une transaction `setAvatar(cid)`.
- La route `/api/avatar` (serveur Next.js, la clé Pinata n'en sort jamais) vérifie : format PNG, JPEG ou WebP, 512 Ko au plus ; signature valide et datée de moins de 5 minutes (wallet classique : vérifiée par calcul, sans appel réseau ; smart wallet, ERC-1271 : vérifiée sur la chaîne) ; adresse inscrite sur Social. Puis elle dépose l'image sur Pinata (réseau IPFS public).
- Limites : un fichier déposé sur IPFS ne s'efface pas, retirer sa photo ne fait que la déréférencer ; pas de modération des photos ; pas de limite du nombre d'envois par adresse (une limite fiable demanderait un stockage côté serveur).

**Dons**
- Sur chaque profil, un bloc « Dons » liste les dons **reçus et envoyés** dans une seule liste, du plus récent au plus ancien : événements `Donation` filtrés sur `to` puis sur `from` (tous deux indexés), fusionnés et triés par bloc et position du log. Rafraîchissement toutes les minutes et après un don.
- Du point de vue du profil affiché : un don reçu s'affiche **en vert, `+net`** (montant moins sa commission, ce qui est vraiment arrivé), avec en petit le montant donné et la commission brûlée ; un don envoyé **en rouge, `−brut`** (ce qui est sorti du compte), avec en petit ce que le destinataire a reçu. Lien vers le profil de l'autre personne et date.
- En tête, le résumé « Reçu : n dons, +X SOC · Envoyé : m dons, −Y SOC ». Un filtre Tous / Reçus / Envoyés, et « Voir plus » par 10 (tous les dons sont déjà lus, le bouton ne fait qu'en afficher davantage).
- Les dons sont publics : n'importe qui peut lire ces événements, les cacher dans le front ne protégerait rien. Le bloc le dit (« Les dons sont publics, comme tout ce qui est sur la blockchain »).
- Sur le profil de quelqu'un d'autre, si le compte connecté est inscrit : un champ montant en SOC (point ou virgule, 3 décimales maximum) et un bouton « Faire un don ». Sous le champ, l'aperçu « 5 % brûlés : @x reçoit N SOC », calculé comme le contrat avec le taux lu dans `donationFeeBps`. Le bouton n'est actif que sur le bon réseau, avec un montant valide et inférieur au solde SOC ; sinon un lien mène à la page Portefeuille.
- Au-dessus du champ, ce que le compte connecté a déjà donné à cette personne (commission comprise), lu dans `donated(moi, destinataire)`.
- Le don se fait en une signature (`permit` sur les SOC, spender `Donations`) puis une transaction (`donateWithPermit`). Après confirmation : message de remerciement, puis rechargement des soldes, du total reçu et de « déjà donné ».

### Messagerie privée

Messages entre deux personnes, chiffrés de bout en bout dans le navigateur : la blockchain ne voit que du texte chiffré. Page `/messages`, lien « Messages » dans le header. Dans une conversation, le pseudo de l'interlocuteur mène à son profil.

**Chiffrement**
- Algorithme : `crypto_box` de libsodium = échange de clés X25519 + chiffrement authentifié XSalsa20-Poly1305.
- **Clés dérivées du wallet** : l'utilisateur signe un texte fixe (`KEY_DERIVATION_MESSAGE` dans `src/lib/messagingRules.ts`). `seed = crypto_generichash(32, signature)` puis `crypto_box_seed_keypair(seed)` donne la paire de clés. Même wallet + même texte = même signature = mêmes clés, sur n'importe quel navigateur : il n'y a rien à sauvegarder.
- Le texte signé ne doit **jamais** changer : un autre texte donnerait d'autres clés et rendrait tout l'historique illisible.
- La signature est gratuite (pas de transaction). Seule la clé **publique** part on-chain, via `setPubKey`.
- **Envoi** (`src/lib/encryptMessage.ts`) : nonce aléatoire de 24 octets, `crypto_box_easy(texte, nonce, cléPubliqueDestinataire, maCléPrivée)`. Payload on-chain = `nonce (24 o) ‖ texte chiffré + MAC (16 o)`, soit 40 octets de surcoût : le texte chiffré tient au plus dans 4096 − 40 = 4056 octets.
- **Lecture** (`src/lib/decryptMessage.ts`) : `crypto_box_open_easy` avec la clé publique de l'interlocuteur et sa propre clé privée. Le même secret partagé (ECDH) est recalculé des deux côtés, ce qui permet aussi à l'expéditeur de relire ses propres messages. Un payload invalide ou chiffré pour quelqu'un d'autre s'affiche « Message illisible ».
- Pas de forward secrecy : une clé privée qui fuite expose tout l'historique de ce compte.

**Déverrouillage et conservation de la clé privée**
- À l'arrivée sur `/messages`, si la clé publique est déjà publiée, bouton « Déverrouiller ma messagerie » qui demande la signature.
- La paire de clés est gardée dans le `sessionStorage` (`tweetchain:messaging-keys`) : elle survit à un rechargement et à la navigation, elle est effacée à la fermeture de l'onglet et à la déconnexion du wallet, et elle est ignorée si un autre compte est connecté. Jamais de `localStorage`.
- Si le stockage est indisponible, la clé reste en mémoire seulement.

**Activation**
- Si le compte n'a pas encore de clé publique on-chain, un seul bouton « Activer la messagerie » enchaîne la signature puis la transaction `setPubKey` (une fois pour toutes) : l'une sans l'autre ne sert à rien. Si la transaction est refusée, un nouveau clic la relance sans redemander la signature.
- Le front ne remplace jamais une clé existante. Si la clé publiée ne correspond pas à celle dérivée de la signature (wallet à signature non déterministe), un avertissement bloque la messagerie.
- Accès réservé aux comptes inscrits sur Social, connectés sur le bon réseau.

**Pages**
- `/messages` : bloc « Nouveau message » (saisie d'une adresse, puis « Écrire » ouvre la conversation) et liste des conversations, de la plus récente à la plus ancienne. Chaque ligne affiche `@pseudo`, l'adresse raccourcie, la date et l'aperçu du dernier message (préfixé « Toi : » si on l'a envoyé).
- `/messages?to=0x…` : une seule conversation, avec lien « ← Conversations », en-tête `@pseudo` + adresse, fil des messages (les miens à droite), puis formulaire d'envoi avec compteur de caractères : 1024 caractères maximum (`MAX_MESSAGE_TEXT_LENGTH`), la saisie s'arrête à cette limite (un texte collé trop long est coupé). La limite de 4056 octets reste vérifiée, elle ne bloque qu'un texte presque entièrement fait d'emojis.
- Dans le fil d'actualité, un lien ✉️ sur chaque post (sauf les siens, et seulement si connecté) ouvre `/messages?to=<auteur>`.
- Sous le destinataire, son état est affiché : messagerie activée, pas encore activée, aucun compte Social, ou adresse invalide. L'envoi n'est possible que si le destinataire a publié une clé.

**Lecture de l'historique**
- Events `Message` filtrés sur `to = moi` et `from = moi` depuis le bloc de déploiement de `DM` (`dmDeployBlock`), dédoublonnés (message à soi-même), triés par bloc puis index de log.
- Pour chaque interlocuteur : clé publique lue dans `pubKeys`, pseudo actuel lu via `authors(address)`.
- Rafraîchissement automatique toutes les 15 secondes, dès l'activation de la messagerie (y compris après un changement de compte) et après confirmation d'un envoi.

### Pas encore dans le front

- Chargement automatique au défilement : « Voir plus » reste un bouton, pour ne pas multiplier les lectures RPC sans action de l'utilisateur.
- Fil : sauter les réponses demande de lire `getPost` des derniers ids par paquets ; si les réponses deviennent très majoritaires, un index on-chain des posts autonomes serait plus efficace.
- Tendances : un appel par hashtag ; avec beaucoup de hashtags, il faudra regrouper les lectures (Multicall3, absent de la chaîne Hardhat locale) ou les mettre en cache.
- Annulation d'un retweet, retweet avec commentaire.
- Lecture des retweets par plages de blocs : le fil lit aujourd'hui tous les `PostReposted` depuis le déploiement.
- Messagerie : temps réel par écoute des events (aujourd'hui rafraîchissement toutes les 15 s), pagination de l'historique, cache local des messages, recherche d'un destinataire par pseudo.

---

## Token SOC et trésorerie

> Implémenté et testé en local les 2026-11-29 et 2026-12-01 : `SocialToken`, `Boosts`, les dons en SOC (`Donations`), la page Portefeuille, le 🚀, la section « Mis en avant », le bloc « Dons » et la trésorerie de l'owner (voir le [README](README.md#le-token-soc-dans-le-front)). Reste à faire : le déploiement sur Base Sepolia.

### Objectif

Donner à Social sa propre monnaie, **SOC**, achetée en **USDC** à prix fixe et remboursable au même prix. Les SOC servent à **mettre un tweet en avant** et à **faire des dons entre utilisateurs**.

```
            ┌──── USDC ────► achat (mint) ────► SOC ──┬──► mise en avant : 100 % brûlés
utilisateur ┤                                         │
            └◄─── USDC ◄─── rachat (burn) ◄──── SOC ──┴──► don : 5 % brûlés, le reste au destinataire

USDC détenu par le contrat = réserve (due aux détenteurs de SOC) + excédent (trésorerie, retirable par l'owner)
```

L'ETH ne sert plus qu'à payer le gas. Tout ce qui existe déjà reste inchangé et gratuit, à part le gas : s'inscrire, publier, liker, retweeter, envoyer des DM, faire des dons (désormais en SOC, voir plus bas).

### Principes

- **Chaque SOC est garanti par de l'USDC** : le contrat détient toujours au moins `SOC en circulation × prix` en USDC. N'importe qui peut le vérifier on-chain.
- **Pas de supply fixe** : les SOC sont créés à l'achat (mint) et détruits au rachat ou à la dépense (burn). Aucun SOC n'existe sans l'USDC correspondant, et aucun n'est distribué gratuitement : créer plusieurs comptes ne rapporte rien.
- **Prix fixe, sans frais de rachat** : on rachète au prix d'achat.
- **La trésorerie vit des SOC brûlés** : quand des SOC sont brûlés par une mise en avant ou une commission, l'USDC qui les garantissait reste dans le contrat sans être dû à personne. Cet **excédent** est le seul USDC que l'owner peut retirer.
- **L'owner ne peut ni créer de SOC ni toucher à la réserve** des utilisateurs.
- **Aucun coût de fonctionnement pour l'owner** : chaque utilisateur paie son gas, il n'y a ni tour ni tâche automatique à déclencher. Les coûts de l'owner sont hors chaîne (hébergement, RPC).

### Contrat `SocialToken` (SOC)

Un seul contrat est à la fois le token et sa réserve. ERC-20 OpenZeppelin v5 : `ERC20`, `ERC20Burnable`, `ERC20Permit`, `Ownable`, avec `SafeERC20` pour manipuler l'USDC.

| Constante | Valeur | Rôle |
|---|---|---|
| Nom / symbole | `Social` / `SOC`, 18 décimales | |
| `SOC_PRICE` | 1 000 | Prix d'un SOC en unités USDC (6 décimales) : 1 SOC = 0,001 USDC, soit 1 USDC = 1 000 SOC |

| Élément | Contenu |
|---|---|
| `usdc` | Adresse du token USDC (`immutable`), passée au constructeur : mock en local, USDC de Circle sur Base Sepolia et Base |

| Fonction | Accès | Description |
|---|---|---|
| `buy(usdcAmount)` | Tout le monde | Prélève `usdcAmount` USDC (`safeTransferFrom`, après `approve`) et crée `usdcAmount × 10¹⁸ / SOC_PRICE` SOC pour l'appelant |
| `buyWithPermit(usdcAmount, deadline, v, r, s)` | Tout le monde | Même chose avec une signature `permit` de l'USDC : une seule transaction |
| `redeem(socAmount)` | Détenteur | Brûle `socAmount` SOC de l'appelant et lui envoie `socAmount × SOC_PRICE / 10¹⁸` USDC |
| `reserve()` | Lecture | USDC dû aux détenteurs : `totalSupply × SOC_PRICE / 10¹⁸`, arrondi au supérieur |
| `surplus()` | Lecture | `usdc.balanceOf(this) − reserve()` : l'excédent de la trésorerie |
| `withdrawSurplus(to, amount)` | Owner | Envoie `amount` USDC de l'excédent à `to`, adresse choisie à chaque retrait |
| `burn` / `burnFrom` | Détenteur / approuvé | Brûle des SOC (utilisé par `Boosts`) |
| `permit(...)` | Tout le monde | Autorisation par signature (EIP-2612) pour dépenser des SOC en une seule transaction |

**Règles d'achat**
- Montant non nul. Aucune condition d'inscription : n'importe qui peut acheter et racheter, il faut en revanche être inscrit sur Social pour dépenser (mise en avant, don).
- Calcul exact : 10¹⁸ étant divisible par `SOC_PRICE`, chaque unité d'USDC (un millionième) donne exactement 10¹⁵ unités de SOC (0,001 SOC), sans arrondi.
- `buyWithPermit` appelle `permit` dans un `try/catch` : si quelqu'un a déjà utilisé la signature (front-running), l'achat continue tant que l'autorisation est en place.

**Règles de rachat**
- Montant non nul, et donnant au moins 1 unité d'USDC (un millionième d'USDC, soit 0,001 SOC) : un rachat plus petit est refusé.
- Arrondi en faveur du contrat : l'USDC envoyé est arrondi à l'inférieur, la réserve au supérieur. Les poussières vont à l'excédent, la réserve n'est jamais en déficit.
- Ordre checks-effects-interactions : les SOC sont brûlés avant l'envoi de l'USDC.

**Règles de la trésorerie**
- `withdrawSurplus` : seul l'owner, `to` non nul, `amount ≤ surplus()`. Il est impossible de descendre sous la réserve.
- De l'USDC envoyé directement au contrat, sans passer par `buy`, n'est dû à personne : il compte dans l'excédent.
- Le contrat n'a pas de fonction `payable` : il refuse l'ETH.

**Événements** : `Bought(buyer indexed, usdcAmount, socAmount)`, `Redeemed(holder indexed, socAmount, usdcAmount)`, `SurplusWithdrawn(to indexed, amount)`.

**Erreurs** : `EmptyPurchase`, `EmptyRedemption`, `RedemptionTooSmall(socAmount)`, `InsufficientSurplus(requested, available)`, `ZeroAddress`. Les échecs de transfert d'USDC remontent par les erreurs de `SafeERC20`.

### Contrat `Boosts` (mise en avant d'un tweet)

On brûle des SOC pour afficher un tweet en haut du fil pendant une durée donnée. Le prix et la durée sont réglables par l'owner (`Ownable`, le déployeur), dans des bornes fixes. **3 tweets au plus sont en avant en même temps** : un boost payé est toujours affiché.

| Constante | Valeur |
|---|---|
| `MIN_BOOST_PRICE` / `MAX_BOOST_PRICE` | 100 SOC / 5 000 SOC |
| `MIN_BOOST_DURATION` / `MAX_BOOST_DURATION` | 12 h / 7 jours |
| `MAX_ACTIVE_BOOSTS` | 3 : places en tête du fil |

| Élément | Contenu |
|---|---|
| `token`, `social` | Adresses de `SocialToken` et `Social` (`immutable`) |
| `boostPrice` | Prix d'une mise en avant, 100 SOC (0,10 USDC) au déploiement |
| `boostDuration` | Durée d'une mise en avant, 24 h au déploiement |
| `boostedUntil` | `postId → timestamp` (public) : fin de la mise en avant |
| `slots` | Tableau fixe de 3 `Boost { uint64 postId; uint64 until }` (un slot de storage chacun) : les places en tête du fil |

| Fonction | Accès | Description |
|---|---|---|
| `boost(postId)` | Inscrit sur Social | Brûle `boostPrice` SOC de l'appelant (`burnFrom`, après `approve`) et prolonge la mise en avant |
| `boostWithPermit(postId, deadline, v, r, s)` | Inscrit sur Social | Même chose avec une signature `permit` du SOC : une seule transaction (`permit` dans un `try/catch`, contre le front-running) |
| `getActiveBoosts()` | Lecture | Les tweets en avant (3 au plus), sans les expirés ni les masqués, celui qui finit le plus tard d'abord |
| `nextFreeSlotAt()` | Lecture | 0 si une place est libre, sinon la date où la première se libère |
| `setBoostPrice(price)` | Owner | Change le prix, entre 100 et 5 000 SOC |
| `setBoostDuration(duration)` | Owner | Change la durée, entre 12 h et 7 jours |

**Règles**
- Le tweet doit exister et ne pas être masqué. On peut mettre en avant le tweet de quelqu'un d'autre, ou le sien.
- **100 % des SOC sont brûlés, rien ne va à l'auteur du tweet.** L'USDC qui les garantissait devient de l'excédent : c'est le revenu de la trésorerie.
- `boostedUntil = max(maintenant, boostedUntil) + boostDuration` : remettre en avant un tweet déjà en avant prolonge sa durée.
- **Places limitées** : un tweet déjà en avant garde sa place et peut toujours être prolongé. Sinon il prend la première place libre ; une place est libre quand sa mise en avant a expiré ou que son tweet a été masqué. Si les 3 places sont prises, `BoostSlotsFull(availableAt)` donne la date où la première se libère, et rien n'est prélevé.
- Ordre checks-effects-interactions : `boostedUntil`, la place et l'event sont écrits avant `burnFrom`. Sans autorisation ou sans assez de SOC, `burnFrom` revert et tout est annulé.

**Réglages de l'owner**
- Les bornes protègent d'une erreur de saisie : un prix sous 100 SOC rendrait le spam de mises en avant trop bon marché, une durée sous 12 h n'aurait pas d'intérêt.
- Pas d'effet rétroactif : la fin d'une mise en avant est calculée et enregistrée au moment du boost. Changer la durée ne touche pas les mises en avant en cours.
- L'utilisateur ne paie jamais plus que prévu : le `permit` qu'il signe porte sur le prix affiché. Si l'owner change le prix entre la signature et la transaction, la signature ne correspond plus, `burnFrom` échoue faute d'autorisation et rien n'est prélevé ; il suffit de recommencer. Avec `boost`, c'est le montant de son `approve` qui fixe la limite.
- Piste écartée pour l'instant : des mises en avant aux enchères (plus on brûle, plus on passe devant), qui remplaceraient le « premier arrivé, premier servi » des 3 places.

**Lecture des mises en avant actives**
- Un `mapping` ne se parcourt pas : le tableau fixe `slots` permet à `getActiveBoosts` de lister les tweets en avant, sans que le front ait à lire les events. Avec 3 places, chaque boucle fait 3 tours : le coût ne grandit jamais avec l'historique (l'ancienne version gardait toutes les mises en avant et bornait la recherche à 100 entrées).
- Une place compte si sa mise en avant n'a pas expiré (`until > block.timestamp`) et si son tweet n'est pas masqué (`Social.isPostHidden`). Tri par insertion sur la fin, la plus lointaine d'abord.
- Gas mesuré dans les tests : `boost` de ~78 000 à ~127 000 selon les places déjà occupées (~118 000 en médiane), `boostWithPermit` ~140 000 en moyenne, `permit` compris.

**Événements** : `PostBoosted(postId indexed, by indexed, until)`, `BoostPriceChanged(oldPrice, newPrice)`, `BoostDurationChanged(oldDuration, newDuration)`.

**Erreurs** : `NotRegistered(user)`, `PostNotFound(id)`, `CannotBoostHiddenPost(id)`, `BoostPriceOutOfRange(price, min, max)`, `BoostDurationOutOfRange(duration, min, max)`, `OwnableUnauthorizedAccount(account)`. Autorisation ou solde insuffisants : erreurs `ERC20InsufficientAllowance` / `ERC20InsufficientBalance` du SOC.

### Dons en SOC

Fait le 2026-12-01 : le contrat `Donations` a été réécrit pour transférer des SOC au lieu d'ETH, avec 5 % brûlés. Voir [Contrat `Donations`](#contrat-donations-dons-en-soc).

### Déploiement

- `contracts/mocks/MockUSDC.sol` : ERC-20 à 6 décimales avec `permit` et un `mint` libre, pour les tests et le local.
- Module Ignition `ignition/modules/Token.ts`, qui réutilise `SocialModule` : déploie `SocialToken(usdc)` puis `Boosts(token, social)` ; `Donations.ts` s'appuie dessus pour `Donations(token, social)`. L'adresse de l'USDC est un paramètre du module : celle du mock en local, celle de l'USDC de Circle sur Base Sepolia et sur Base (à reprendre de la documentation de Circle au moment du déploiement).
- Le déployeur devient owner de `SocialToken`. Pour une vraie production, l'owner devrait être un multisig.
- Le seed local distribue du faux USDC aux comptes de test.

### Front

Les adresses de l'USDC (le mock en local, celui de Circle ailleurs), de `SocialToken` et de `Boosts` viennent de `src/config/deployments.ts`, généré par `npm run sync-deployments` (voir les variables d'environnement du front).

- **Header** : solde en SOC.
- **Page portefeuille** : soldes USDC et SOC, achat (montant en USDC, équivalent en SOC affiché, via `permit`) et rachat (montant en SOC, équivalent en USDC affiché).
- **Fil** : les tweets renvoyés par `getActiveBoosts()` (contenu lu dans `Social`) s'affichent en tête avec un badge « Mis en avant » et un fond teinté. Au clic sur 🚀, avant toute signature, le front lit `nextFreeSlotAt` et `boostedUntil` : si les 3 places sont prises et que le tweet n'est pas déjà en avant, il refuse et donne la date où une place se libère (« réessaie plus tard » s'il ne la connaît pas). Sur chaque tweet, un bouton 🚀 via `permit` : une signature, puis une transaction. Le prix et la durée affichés sont lus dans `Boosts` (`useBoostSettings`).
- **Administration** (`/admin`, owner seulement) : bloc « Mises en avant » qui affiche le prix et la durée, avec un champ et un bouton pour chacun (prix en SOC entiers, durée en heures entières), bornes vérifiées avant l'envoi.
- **Trésorerie** (owner seulement) : réserve, excédent et formulaire de retrait.

### Limites connues

- **Réglementation** : un token remboursable à prix fixe en une monnaie officielle (le dollar, via l'USDC) ressemble à un jeton de monnaie électronique au sens de MiCA, ce qui demanderait un agrément pour une vraie mise en production. Sans objet pour un projet de formation, à vérifier sinon.
- **Deux actifs nécessaires** : de l'USDC pour acheter et de l'ETH pour le gas.
- **Dépendance à Circle** : Circle peut geler l'USDC d'une adresse. Si l'adresse du contrat était gelée, plus aucun rachat ne serait possible.
- **La visibilité s'achète** : un utilisateur riche peut garder ses tweets en tête du fil. C'est assumé, comme une publicité, et cela finance la trésorerie.
- **Clé de l'owner** : si elle est volée, l'attaquant ne peut prendre que l'excédent, jamais la réserve des utilisateurs.
- **Pourquoi un SOC plutôt que l'USDC directement** : une monnaie propre à l'application avec des prix lisibles, une trésorerie financée par les SOC brûlés, des dons entre utilisateurs sans `approve` d'USDC à chaque fois, et de la place pour les évolutions ci-dessous.

### Idées non retenues pour l'instant

Conception précédente, écrite quand les SOC s'achetaient en ETH : à revoir avant toute reprise (montants en USDC, articulation avec la trésorerie).

#### Cagnotte hebdomadaire et votes payants (contrat `Contest`)

Le contrat vend les SOC, enregistre les votes et répartit l'ETH. Le temps est découpé en **tours** d'une semaine.

| Constante | Valeur | Rôle |
|---|---|---|
| `SOC_PER_ETH` | 10 000 | Prix fixe : 1 SOC = 0,0001 ETH |
| `ROUND_DURATION` | 7 jours | Durée d'un tour |

| Élément | Contenu |
|---|---|
| `token`, `social` | Adresses de `SocialToken` et `Social` (`immutable`) |
| `boostPrice` | Prix d'une mise en avant, 100 SOC (0,10 USDC) au déploiement |
| `boostDuration` | Durée d'une mise en avant, 24 h au déploiement |
| `start` | Timestamp du déploiement : le tour `n` va de `start + n × 7 j` à `start + (n + 1) × 7 j` |
| `pools` | `round → ETH` (public) : cagnotte du tour |
| `votes` | `round → postId → SOC reçus` (public) |
| `totalVotes` | `round → SOC dépensés en votes sur le tour` (public) |
| `claimed` | `round → postId → bool` (public) : part déjà retirée |

| Fonction | Accès | Description |
|---|---|---|
| `currentRound()` | Lecture | Numéro du tour en cours |
| `buyTokens()` (`payable`) | Tout le monde | Crée `msg.value × SOC_PER_ETH` SOC pour l'appelant, ajoute `msg.value` à la cagnotte du tour en cours |
| `fund()` (`payable`) | Tout le monde | Ajoute `msg.value` à la cagnotte du tour en cours, sans recevoir de SOC |
| `vote(postId, amount)` | Inscrit sur Social | Brûle `amount` SOC de l'appelant (`burnFrom`, après `approve`) et les ajoute au score du post pour le tour en cours |
| `voteWithPermit(postId, amount, deadline, v, r, s)` | Inscrit sur Social | Même chose avec une signature `permit` : une seule transaction |
| `claimable(round, postId)` | Lecture | Part d'ETH du post sur ce tour, 0 si déjà retirée ou tour pas terminé |
| `claim(round, postId)` | Auteur du post | Envoie à l'auteur la part d'ETH de son post |
| `rollover(round)` | Tout le monde | Reporte la cagnotte d'un tour terminé sans aucun vote sur le tour en cours |

**Règles d'achat**
- Montant non nul. Aucune condition d'inscription : n'importe qui peut acheter, il faut en revanche être inscrit pour dépenser.
- L'ETH reste dans `Contest`, affecté à la cagnotte du tour en cours.
- Pour amorcer un tour, n'importe qui peut aussi l'alimenter sans recevoir de SOC, via `fund()` (`payable`).

**Règles de vote**
- Montant non nul. Le post doit exister et ne pas être masqué. On ne vote pas pour son propre post.
- Pas de limite : on peut voter plusieurs fois, pour plusieurs posts, avec n'importe quel montant. Un vote ne s'annule pas, les SOC sont brûlés.
- Tout post peut recevoir des votes, quelle que soit sa date : Social ne stocke pas la date d'un post, seul l'event `PostCreated` la contient.

**Règles de retrait (pattern pull)**
- Possible une fois le tour terminé, une seule fois par post et par tour.
- Part du post = `pools[round] × votes[round][postId] / totalVotes[round]`. L'arrondi de la division laisse quelques wei dans le contrat.
- Seul l'auteur du post, lu dans `social.getPost(id)` au moment du retrait, peut retirer. Un post masqué après avoir reçu des votes garde sa part : le masquage modère le contenu, pas les gains déjà acquis.
- Ordre checks-effects-interactions : `claimed` passe à `true` avant l'envoi de l'ETH. Si l'envoi échoue, la transaction revert et l'auteur pourra réessayer.
- **Pourquoi pull et pas push** (contrairement à l'ancien `Donations` en ETH, qui envoyait directement) : un tour compte plusieurs gagnants. Un envoi automatique à tous ferait échouer toute la distribution dès qu'un seul refuse l'ETH. Ici, chacun ne bloque que sa propre part.

**Tour sans vote** : sa cagnotte ne peut revenir à personne. `rollover(round)` la reporte sur le tour en cours, une seule fois.

**Événements** : `TokensBought(buyer indexed, ethAmount, socAmount, round indexed)`, `PoolFunded(from indexed, amount, round indexed)`, `Voted(round indexed, postId indexed, voter indexed, amount)`, `Claimed(round indexed, postId indexed, author indexed, amount)`, `RolledOver(fromRound indexed, toRound indexed, amount)`.

**Erreurs** : `NotRegistered(user)`, `EmptyPurchase`, `EmptyVote`, `CannotVoteForOwnPost`, `PostHidden(id)`, `RoundNotOver(round)`, `NotPostAuthor(id, caller)`, `AlreadyClaimed(round, id)`, `NothingToClaim(round, id)`, `RoundHasVotes(round)`, `TransferFailed(to, amount)`.

#### Filtre anti-inconnus dans `DM`

Chaque utilisateur peut activer un filtre : les inconnus doivent alors payer `CONTACT_FEE` (1 SOC) pour lui envoyer un premier message, et ces SOC lui sont **versés**.

- Opt-in : `setContactFilter(bool)`. Sans filtre, rien ne change, écrire reste gratuit.
- Le paiement n'est demandé qu'au premier message. Ensuite, ou dès que le destinataire vous a écrit, la conversation est gratuite dans les deux sens : mapping `canWrite[from][to]`.
- Les SOC sont transférés, pas créés : multiplier les comptes pour s'envoyer des messages ne fait que déplacer ses propres SOC.
- Cette évolution impose de redéployer `DM`.
