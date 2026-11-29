# Social — Spécifications

Réseau social type Twitter dont la source de vérité est la blockchain.

Ce document décrit ce qui est réellement implémenté, séparé entre le back (contrat) et le front. Les idées non implémentées sont dans [`idée en cours.md`](idée%20en%20cours.md).

---

## Vue d'ensemble

- L'utilisateur se connecte avec son wallet et **envoie lui-même ses transactions** (il paie son gas).
- Aucun serveur ni base de données : le front lit directement la blockchain via RPC.
- Réseaux configurés : Hardhat (local, utilisé pour les tests manuels) et Sepolia.

## Back (`back/`)

### Stack

- Hardhat 3, Solidity ^0.8.34, OpenZeppelin v5 (`Ownable`).
- Trois contrats : `contracts/Social.sol` (profils, posts, votes, retweets, modération), `contracts/DM.sol` (messagerie privée chiffrée, voir [Contrat `DM`](#contrat-dm-messagerie-privée)) et `contracts/Donations.sol` (dons en ETH, voir [Contrat `Donations`](#contrat-donations-dons-en-eth)). `contracts/mocks/` contient des contrats utilisés seulement par les tests.
- Tests d'intégration TypeScript dans `test/Social.ts` (81 tests), `test/DM.ts` (15 tests) et `test/Donations.ts` (13 tests), fixtures `loadFixture`.
- Déploiement Ignition : `ignition/modules/DM.ts` déploie Social puis DM (il réutilise `SocialModule`) ; `ignition/modules/Donations.ts` déploie Donations en réutilisant le même Social ; `ignition/modules/Social.ts` ne déploie que Social. `npm run chain` lance DM puis Donations en deux déploiements successifs, pour que les adresses restent fixes sur un nœud neuf.
- Développement en TDD strict : test rouge d'abord, puis le minimum de code, puis refactor.

### Constantes

| Constante | Valeur | Rôle |
|---|---|---|
| `MAX_PSEUDO_LENGTH` | 12 | Longueur maximale d'un pseudo |
| `MAX_POST_BYTES` | 640 | Plafond de sécurité d'un post, en octets |

### Données

| Élément | Contenu |
|---|---|
| `Post` | `author`, `hidden`, `nbReposts` (`uint64`), `nbLikes`, `nbDislikes` |
| `Author` | `pseudo`, `exists`, `nbPosts` |
| `posts` | Tableau de `Post` ; l'id d'un post est son index |
| `authors` | `address → Author` (public) |
| `isAdmin` | `address → bool` (public) |
| `hasReposted` | `id → address → bool` (public) : qui a retweeté quel post |
| `pseudoOwners` | `hash du pseudo normalisé → address` (privé) : propriétaire de chaque pseudo, `address(0)` si libre |

Le **texte d'un post n'est pas stocké** : il n'existe que dans l'événement `PostCreated`.

### Fonctions

| Fonction | Accès | Description |
|---|---|---|
| `register(pseudo)` | Tout le monde | Inscrit l'appelant avec un pseudo |
| `changePseudo(pseudo)` | Inscrit | Change le pseudo, libère l'ancien |
| `createPost(content)` | Inscrit | Publie un post |
| `likePost(id)` | Inscrit | Like un post |
| `dislikePost(id)` | Inscrit | Dislike un post |
| `repostPost(id)` | Inscrit | Retweete le post d'un autre |
| `hidePost(id)` | Auteur du post ou admin | Masque un post |
| `promoteAdmin(user)` | Owner | Donne le rôle admin |
| `revokeAdmin(user)` | Owner | Retire le rôle admin |
| `getPostsCount()` | Lecture | Nombre total de posts |
| `getPost(id)` | Lecture | Données d'un post |
| `getAuthorByPseudo(pseudo)` | Lecture | Adresse qui possède ce pseudo (insensible à la casse), `address(0)` si libre ; revert si le pseudo est mal formé |

### Règles de gestion

**Pseudos**
- Caractères autorisés : `a-z`, `A-Z`, `0-9`, `_`.
- De 1 à 12 caractères.
- Insensible à la casse : l'unicité repose sur le hash du pseudo normalisé en minuscules.
- Une seule inscription par adresse.
- `changePseudo` libère l'ancien pseudo et accepte un changement de casse seul.
- Chaque pseudo pris enregistre l'adresse de son propriétaire (`pseudoOwners`) : c'est ce qui permet `getAuthorByPseudo`. Le slot de stockage est le même qu'avec un simple booléen, donc pas de gas en plus à l'inscription. Après un changement de pseudo, l'ancien ne mène plus à personne et peut être repris.

**Posts**
- Non vide, 640 octets maximum côté contrat (la limite de 160 caractères est imposée par le front).
- Le texte est émis dans `PostCreated(id, author, content, timestamp)`, jamais stocké.
- Seuls les utilisateurs inscrits peuvent publier.

**Votes**
- Un seul vote par adresse et par post, like ou dislike.
- Le vote est définitif : pas de retrait ni de changement.
- Le post doit exister.

**Retweets**
- Retweet simple : pas de texte ajouté. Un retweet n'est pas un nouveau post (pas d'entrée dans `posts`, pas d'id) : c'est l'événement `PostReposted(id, reposter, timestamp)` qui pointe vers l'original. Le contenu, les votes et le masquage restent ceux de l'original.
- On ne retweete pas son propre post, ni un post masqué, et une seule fois par post.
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

`AuthorRegistered`, `PostCreated`, `PostLiked`, `PostDisliked`, `PostReposted`, `PostHidden`, `AdminPromoted`, `AdminRevoked`.

`changePseudo` n'émet pas d'événement.

### Erreurs personnalisées

`NotRegistered`, `AlreadyRegistered`, `EmptyPseudo`, `PseudoTaken`, `InvalidPseudoCharacter`, `PseudoTooLong`, `EmptyPost`, `PostTooLong`, `PostNotFound`, `AlreadyVoted`, `CannotRepostOwnPost`, `CannotRepostHiddenPost`, `AlreadyReposted`, `NotPostAuthorOrAdmin`, `AlreadyAdmin`, `NotAdmin`, `AlreadyHidden`.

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

### Contrat `Donations` (dons en ETH)

Un auteur inscrit envoie de l'ETH à un autre. L'ETH va directement au destinataire, mais chaque don est enregistré dans le contrat pour que d'autres fonctionnalités puissent s'appuyer dessus (par exemple, réserver quelque chose aux donateurs).

| Élément | Contenu |
|---|---|
| `social` | Adresse du contrat Social, fixée au déploiement (`immutable`), lue via `authors(address)` |
| `donated` | `donateur → destinataire → total en wei` (public) : cumul de tous les dons de l'un à l'autre |

| Fonction | Accès | Description |
|---|---|---|
| `donate(to)` (`payable`) | Donateur et destinataire inscrits sur Social | Enregistre le don, émet `Donation`, puis envoie `msg.value` à `to` |

**Règles**
- Montant non nul, pas de don à soi-même, donateur **et** destinataire inscrits sur Social.
- Envoi direct (push) : la transaction transfère l'ETH au destinataire avec `call{value: …}`. Le contrat ne garde jamais de fonds : il n'a pas de `receive`, un envoi d'ETH direct au contrat est refusé.
- Ordre checks-effects-interactions : `donated` et l'event sont écrits avant l'envoi. Si le destinataire refuse l'ETH (contrat sans `receive`), `call` renvoie `false` et le contrat revert `DonationTransferFailed` : tout est annulé (enregistrement, event, ETH rendu au donateur), seul le gas est perdu.
- Pas de commission, pas de message joint, dons à une personne (pas à un post).
- Gas mesuré : ~78 600 pour le premier don à une personne (nouveau slot dans `donated`), ~61 500 pour les suivants.

**Événement** : `Donation(from indexed, to indexed, amount, timestamp)`.

**Erreurs** : `NotRegistered(user)` (donateur ou destinataire), `EmptyDonation`, `CannotDonateToSelf`, `DonationTransferFailed(to, amount)`.

**Public par nature** : qui donne à qui, combien et quand est visible on-chain. Réserver du contenu aux donateurs ne peut se faire que dans le front, ou en chiffrant ce contenu : le texte des posts est lisible par tous dans les events.

### Conventions de code et de test

- Custom errors, events et structs déclarés au niveau du fichier.
- Fonctions publiques en haut du contrat, helpers privés en bas.
- Tests rangés en `checks` puis `effects`, plus `interactions` quand la fonction appelle l'extérieur (envoi d'ETH dans `Donations`).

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
| `NEXT_PUBLIC_SOCIAL_ADDRESS` | Adresse du contrat `Social` déployé |
| `NEXT_PUBLIC_REOWN_PROJECT_ID` | Identifiant de projet Reown |
| `NEXT_PUBLIC_SOCIAL_DEPLOY_BLOCK` | Bloc de déploiement de `Social` (défaut `0`), point de départ de la lecture des événements |
| `NEXT_PUBLIC_DM_ADDRESS` | Adresse du contrat `DM` déployé |
| `NEXT_PUBLIC_DM_DEPLOY_BLOCK` | Bloc de déploiement de `DM` (défaut `0`), point de départ de la lecture des messages |
| `NEXT_PUBLIC_DONATIONS_ADDRESS` | Adresse du contrat `Donations` déployé |
| `NEXT_PUBLIC_DONATIONS_DEPLOY_BLOCK` | Bloc de déploiement de `Donations` (défaut `0`), point de départ de la lecture des dons |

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
- Les erreurs du contrat sont traduites en messages lisibles.

**Fil d'actualité**
- Affiche les 10 dernières entrées, posts et retweets mélangés, du plus récent au plus ancien (ordre des blocs puis des logs).
- Rafraîchissement automatique toutes les 15 secondes.
- Lecture : `getPostsCount` donne les 10 derniers ids, dont on lit les événements `PostCreated` ; tous les événements `PostReposted` depuis le déploiement sont lus aussi. On garde les 10 plus récents, puis on lit les posts concernés (`getPost` pour les votes et le masquage, `PostCreated` pour le texte et la date) : un retweet peut pointer vers un post plus ancien que les 10 derniers. Pseudos lus via `authors(address)`.
- Chaque post affiche le pseudo (lien vers le profil), l'adresse raccourcie, l'id, la date (locale `fr-FR`), le texte et les compteurs 👍 / 👎 / 🔁.
- Un retweet affiche le post d'origine sous une ligne « 🔁 @pseudo a retweeté » (lien vers le profil). Un même post peut apparaître deux fois, comme post et comme retweet.
- Un post masqué affiche « Ce post a été masqué. » à la place du texte.
- États gérés : chargement, erreur de lecture (nœud local arrêté ?), fil vide.

**Votes**
- Chaque post visible affiche deux boutons 👍 / 👎 avec leurs compteurs.
- Les boutons ne sont actifs que si le wallet est connecté, sur le bon réseau, inscrit, et n'a pas encore voté sur ce post.
- Les votes de l'utilisateur sont lus dans les événements `PostLiked` / `PostDisliked` filtrés sur son adresse (`voter` est indexé) ; le vote déjà émis est mis en évidence.
- Après confirmation de la transaction, le fil et les votes sont rechargés.
- Un post masqué affiche les compteurs sans boutons.

**Retweets**
- Bouton 🔁 avec le compteur, à côté des votes.
- Actif seulement si le wallet est connecté, sur le bon réseau, inscrit, que le post n'est pas le sien et qu'il ne l'a pas déjà retweeté.
- Les retweets de l'utilisateur sont lus dans les événements `PostReposted` filtrés sur son adresse (`reposter` est indexé) ; un post déjà retweeté a son bouton mis en évidence.
- Après confirmation, le fil, les profils et les retweets de l'utilisateur sont rechargés.

**Profil**
- Page `/u/<pseudo>`, insensible à la casse : le pseudo de l'URL est résolu avec `getAuthorByPseudo`. Pseudo mal formé ou libre : « Profil introuvable ».
- En-tête : pseudo (avec sa casse réelle, lu via `authors`), adresse raccourcie, nombre de posts, et bouton « Envoyer un message » (`/messages?to=…`) sauf sur son propre profil.
- Section « Posts et retweets » : les 10 dernières entrées de l'auteur, du plus récent au plus ancien : événements `PostCreated` filtrés sur `author` et `PostReposted` filtrés sur `reposter` (tous deux indexés), puis lecture des posts concernés. Mêmes cartes que le fil (votes, retweet, lien ✉️), rafraîchissement toutes les 15 secondes.
- Lien « Mon profil » dans le header, visible quand le compte connecté est inscrit.

**Dons**
- Sur chaque profil, un bloc « Dons » affiche le nombre de dons reçus et leur total en ETH : événements `Donation` filtrés sur `to` (indexé), rafraîchissement toutes les 15 secondes.
- Sur le profil de quelqu'un d'autre, si le compte connecté est inscrit : un champ montant (en ETH, point ou virgule, 18 décimales maximum) et un bouton « Faire un don ». Le bouton n'est actif que sur le bon réseau, avec un montant valide et inférieur au solde du wallet.
- Au-dessus du champ, ce que le compte connecté a déjà donné à cette personne, lu dans `donated(moi, destinataire)`.
- Après confirmation : message de remerciement, puis rechargement du total reçu, de « déjà donné » et du solde.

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
- À l'arrivée sur `/messages`, bouton « Déverrouiller ma messagerie » qui demande la signature.
- La paire de clés est gardée dans le `sessionStorage` (`tweetchain:messaging-keys`) : elle survit à un rechargement et à la navigation, elle est effacée à la fermeture de l'onglet et à la déconnexion du wallet, et elle est ignorée si un autre compte est connecté. Jamais de `localStorage`.
- Si le stockage est indisponible, la clé reste en mémoire seulement.

**Activation**
- Si le compte n'a pas encore de clé publique on-chain, bouton « Activer la messagerie » (`setPubKey`, une transaction une fois pour toutes).
- Le front ne remplace jamais une clé existante. Si la clé publiée ne correspond pas à celle dérivée de la signature (wallet à signature non déterministe), un avertissement bloque la messagerie.
- Accès réservé aux comptes inscrits sur Social, connectés sur le bon réseau.

**Pages**
- `/messages` : bloc « Nouveau message » (saisie d'une adresse, puis « Écrire » ouvre la conversation) et liste des conversations, de la plus récente à la plus ancienne. Chaque ligne affiche `@pseudo`, l'adresse raccourcie, la date et l'aperçu du dernier message (préfixé « Toi : » si on l'a envoyé).
- `/messages?to=0x…` : une seule conversation, avec lien « ← Conversations », en-tête `@pseudo` + adresse, fil des messages (les miens à droite), puis formulaire d'envoi avec compteur de caractères : 1024 caractères maximum (`MAX_MESSAGE_TEXT_LENGTH`), la saisie s'arrête à cette limite (un texte collé trop long est coupé). La limite de 4056 octets reste vérifiée, elle ne bloque qu'un texte presque entièrement fait d'emojis.
- Dans le fil d'actualité, un lien ✉️ sur chaque post (sauf les siens, et seulement si connecté) ouvre `/messages?to=<auteur>`.
- Sous le destinataire, son état est affiché : messagerie activée, pas encore activée, aucun compte Social, ou adresse invalide. L'envoi n'est possible que si le destinataire a publié une clé.

**Lecture de l'historique**
- Events `Message` filtrés sur `to = moi` et `from = moi` depuis `NEXT_PUBLIC_DM_DEPLOY_BLOCK`, dédoublonnés (message à soi-même), triés par bloc puis index de log.
- Pour chaque interlocuteur : clé publique lue dans `pubKeys`, pseudo actuel lu via `authors(address)`.
- Rafraîchissement automatique toutes les 15 secondes, et après confirmation d'un envoi.

### Pas encore dans le front

- Changement de pseudo, masquage de post, administration des rôles.
- Pagination du fil au-delà de 10 entrées.
- Annulation d'un retweet, retweet avec commentaire.
- Lecture des retweets par plages de blocs : le fil lit aujourd'hui tous les `PostReposted` depuis le déploiement.
- Messagerie : temps réel par écoute des events (aujourd'hui rafraîchissement toutes les 15 s), pagination de l'historique, cache local des messages, recherche d'un destinataire par pseudo.

---

## Token SOC et trésorerie

> Implémenté et testé en local le 2026-11-29 : `SocialToken`, `Boosts`, la page Portefeuille, le 🚀, la section « Mis en avant » et la trésorerie de l'owner (voir le [README](README.md#le-token-soc-dans-le-front)). Reste à faire : les dons en SOC (phase 2) et le déploiement sur Base Sepolia. Les valeurs marquées *provisoire* sont à confirmer avant le déploiement.

### Objectif

Donner à Social sa propre monnaie, **SOC**, achetée en **USDC** à prix fixe et remboursable au même prix. Dans un premier temps, les SOC servent à **mettre un tweet en avant** ; ensuite, à **faire des dons entre utilisateurs**.

```
            ┌──── USDC ────► achat (mint) ────► SOC ──┬──► mise en avant : 100 % brûlés
utilisateur ┤                                         │
            └◄─── USDC ◄─── rachat (burn) ◄──── SOC ──┴──► don (phase 2) : FEE % brûlés, le reste au destinataire

USDC détenu par le contrat = réserve (due aux détenteurs de SOC) + excédent (trésorerie, retirable par l'owner)
```

L'ETH ne sert plus qu'à payer le gas. Tout ce qui existe déjà reste inchangé et gratuit, à part le gas : s'inscrire, publier, liker, retweeter, envoyer des DM, faire des dons en ETH (`Donations`).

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

On brûle des SOC pour afficher un tweet en haut du fil pendant 24 h.

| Constante | Valeur |
|---|---|
| `BOOST_PRICE` | 100 SOC, soit 0,10 USDC |
| `BOOST_DURATION` | 24 h (*provisoire*) |
| `MAX_SCAN` | 100 : entrées examinées au plus par `getActiveBoosts` |

| Élément | Contenu |
|---|---|
| `token`, `social` | Adresses de `SocialToken` et `Social` (`immutable`) |
| `boostedUntil` | `postId → timestamp` (public) : fin de la mise en avant |
| `boosts` | Tableau de `Boost { uint64 postId; uint64 until }` (un seul slot par entrée) : une entrée par mise en avant, jamais supprimée |

| Fonction | Accès | Description |
|---|---|---|
| `boost(postId)` | Inscrit sur Social | Brûle `BOOST_PRICE` SOC de l'appelant (`burnFrom`, après `approve`) et prolonge la mise en avant |
| `boostWithPermit(postId, deadline, v, r, s)` | Inscrit sur Social | Même chose avec une signature `permit` du SOC : une seule transaction (`permit` dans un `try/catch`, contre le front-running) |
| `getActiveBoosts(max)` | Lecture | Les mises en avant encore actives, de la plus récente à la plus ancienne, `max` au plus |

**Règles**
- Le tweet doit exister et ne pas être masqué. On peut mettre en avant le tweet de quelqu'un d'autre, ou le sien.
- **100 % des SOC sont brûlés, rien ne va à l'auteur du tweet.** L'USDC qui les garantissait devient de l'excédent : c'est le revenu de la trésorerie.
- `boostedUntil = max(maintenant, boostedUntil) + BOOST_DURATION` : remettre en avant un tweet déjà en avant prolonge sa durée.
- Ordre checks-effects-interactions : `boostedUntil`, la nouvelle entrée de `boosts` et l'event sont écrits avant `burnFrom`. Sans autorisation ou sans 100 SOC, `burnFrom` revert et tout est annulé.

**Lecture des mises en avant actives**
- Un `mapping` ne se parcourt pas : le tableau `boosts` permet à `getActiveBoosts` de lister les tweets en avant, sans que le front ait à lire les events.
- Parcours depuis la fin du tableau (les plus récentes). Une entrée est gardée si elle n'a pas expiré (`until > block.timestamp`) et si c'est la dernière de son tweet (`until == boostedUntil[postId]`) : un tweet prolongé n'apparaît qu'une fois.
- La boucle s'arrête à `max` résultats ou après `MAX_SCAN` entrées : son coût ne grandit pas avec l'historique. Si plus de 100 mises en avant ont eu lieu depuis, une mise en avant plus ancienne mais encore active n'est plus vue ; sans importance pour afficher les 3 premières.
- Un tweet masqué après sa mise en avant reste listé : le front, qui lit chaque tweet dans `Social`, l'écarte.
- Gas mesuré : `boost` ~101 000 (~135 000 pour la première entrée du tableau), `boostWithPermit` ~160 000.

**Événement** : `PostBoosted(postId indexed, by indexed, until)`.

**Erreurs** : `NotRegistered(user)`, `PostNotFound(id)`, `CannotBoostHiddenPost(id)`. Autorisation ou solde insuffisants : erreurs `ERC20InsufficientAllowance` / `ERC20InsufficientBalance` du SOC.

### Dons en SOC (phase 2)

Envoyer des SOC à un autre utilisateur, en prélevant une commission pour la trésorerie.

| Constante | Valeur |
|---|---|
| `DONATION_FEE_BPS` | 500, soit 5 % |

- `donate(to, amount)` (et sa variante `permit`) : donateur et destinataire inscrits sur Social, pas de don à soi-même, montant non nul.
- `amount × DONATION_FEE_BPS / 10 000` SOC sont brûlés (excédent de la trésorerie), le reste est transféré au destinataire. Arrondi de la commission en faveur de la trésorerie.
- Le destinataire peut garder ses SOC ou les racheter contre de l'USDC.
- Envoi direct (push) : un transfert d'ERC-20 n'appelle pas le destinataire, rien ne peut bloquer le don.
- Event `SocDonation(from indexed, to indexed, amount, fee, timestamp)`.
- Emplacement à trancher : dans `Donations` (redéploiement) ou dans un nouveau contrat.

### Déploiement

- `contracts/mocks/MockUSDC.sol` : ERC-20 à 6 décimales avec `permit` et un `mint` libre, pour les tests et le local.
- Nouveau module Ignition `ignition/modules/Token.ts`, qui réutilise `SocialModule` : déploie `SocialToken(usdc)` puis `Boosts(token, social)`. L'adresse de l'USDC est un paramètre du module : celle du mock en local, celle de l'USDC de Circle sur Base Sepolia et sur Base (à reprendre de la documentation de Circle au moment du déploiement).
- Le déployeur devient owner de `SocialToken`. Pour une vraie production, l'owner devrait être un multisig.
- Le seed local distribue du faux USDC aux comptes de test.

### Front

| Variable | Rôle |
|---|---|
| `NEXT_PUBLIC_USDC_ADDRESS` | Adresse du token USDC (mock en local) |
| `NEXT_PUBLIC_SOC_ADDRESS` | Adresse de `SocialToken` |
| `NEXT_PUBLIC_BOOSTS_ADDRESS` | Adresse de `Boosts` |

- **Header** : solde en SOC.
- **Page portefeuille** : soldes USDC et SOC, achat (montant en USDC, équivalent en SOC affiché, via `permit`) et rachat (montant en SOC, équivalent en USDC affiché).
- **Fil** : les tweets renvoyés par `getActiveBoosts(3)` (contenu lu dans `Social`, tweets masqués écartés) s'affichent en tête avec un badge « Mis en avant ». Sur chaque tweet, un bouton 🚀 « Mettre en avant (100 SOC) » via `permit` : une signature, puis une transaction.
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
- **Pourquoi pull et pas push** (contrairement à `Donations`) : un tour compte plusieurs gagnants. Un envoi automatique à tous ferait échouer toute la distribution dès qu'un seul refuse l'ETH. Ici, chacun ne bloque que sa propre part.

**Tour sans vote** : sa cagnotte ne peut revenir à personne. `rollover(round)` la reporte sur le tour en cours, une seule fois.

**Événements** : `TokensBought(buyer indexed, ethAmount, socAmount, round indexed)`, `PoolFunded(from indexed, amount, round indexed)`, `Voted(round indexed, postId indexed, voter indexed, amount)`, `Claimed(round indexed, postId indexed, author indexed, amount)`, `RolledOver(fromRound indexed, toRound indexed, amount)`.

**Erreurs** : `NotRegistered(user)`, `EmptyPurchase`, `EmptyVote`, `CannotVoteForOwnPost`, `PostHidden(id)`, `RoundNotOver(round)`, `NotPostAuthor(id, caller)`, `AlreadyClaimed(round, id)`, `NothingToClaim(round, id)`, `RoundHasVotes(round)`, `TransferFailed(to, amount)`.

#### Filtre anti-inconnus dans `DM`

Chaque utilisateur peut activer un filtre : les inconnus doivent alors payer `CONTACT_FEE` (1 SOC) pour lui envoyer un premier message, et ces SOC lui sont **versés**.

- Opt-in : `setContactFilter(bool)`. Sans filtre, rien ne change, écrire reste gratuit.
- Le paiement n'est demandé qu'au premier message. Ensuite, ou dès que le destinataire vous a écrit, la conversation est gratuite dans les deux sens : mapping `canWrite[from][to]`.
- Les SOC sont transférés, pas créés : multiplier les comptes pour s'envoyer des messages ne fait que déplacer ses propres SOC.
- Cette évolution impose de redéployer `DM`.
