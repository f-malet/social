# Tweetchain — Spécifications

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
- Un seul contrat : `contracts/Tweetchain.sol`.
- Tests d'intégration TypeScript dans `test/Tweetchain.ts` (62 tests, fixtures `loadFixture`).
- Développement en TDD strict : test rouge d'abord, puis le minimum de code, puis refactor.

### Constantes

| Constante | Valeur | Rôle |
|---|---|---|
| `MAX_PSEUDO_LENGTH` | 12 | Longueur maximale d'un pseudo |
| `MAX_POST_BYTES` | 640 | Plafond de sécurité d'un post, en octets |

### Données

| Élément | Contenu |
|---|---|
| `Post` | `author`, `hidden`, `nbLikes`, `nbDislikes` |
| `Author` | `pseudo`, `exists`, `nbPosts` |
| `posts` | Tableau de `Post` ; l'id d'un post est son index |
| `authors` | `address → Author` (public) |
| `isAdmin` | `address → bool` (public) |

Le **texte d'un post n'est pas stocké** : il n'existe que dans l'événement `PostCreated`.

### Fonctions

| Fonction | Accès | Description |
|---|---|---|
| `register(pseudo)` | Tout le monde | Inscrit l'appelant avec un pseudo |
| `changePseudo(pseudo)` | Inscrit | Change le pseudo, libère l'ancien |
| `createPost(content)` | Inscrit | Publie un post |
| `likePost(id)` | Inscrit | Like un post |
| `dislikePost(id)` | Inscrit | Dislike un post |
| `hidePost(id)` | Auteur du post ou admin | Masque un post |
| `promoteAdmin(user)` | Owner | Donne le rôle admin |
| `revokeAdmin(user)` | Owner | Retire le rôle admin |
| `getPostsCount()` | Lecture | Nombre total de posts |
| `getPost(id)` | Lecture | Données d'un post |

### Règles de gestion

**Pseudos**
- Caractères autorisés : `a-z`, `A-Z`, `0-9`, `_`.
- De 1 à 12 caractères.
- Insensible à la casse : l'unicité repose sur le hash du pseudo normalisé en minuscules.
- Une seule inscription par adresse.
- `changePseudo` libère l'ancien pseudo et accepte un changement de casse seul.

**Posts**
- Non vide, 640 octets maximum côté contrat (la limite de 160 caractères est imposée par le front).
- Le texte est émis dans `PostCreated(id, author, content, timestamp)`, jamais stocké.
- Seuls les utilisateurs inscrits peuvent publier.

**Votes**
- Un seul vote par adresse et par post, like ou dislike.
- Le vote est définitif : pas de retrait ni de changement.
- Le post doit exister.

**Modération**
- `hidePost` est réservé à l'auteur du post ou à un admin.
- Un post déjà masqué ne peut pas être masqué à nouveau.
- Masquer ne supprime rien : le drapeau `hidden` est lu par le front, le texte reste dans les logs.

**Rôles**
- L'owner est admin dès le déploiement.
- Seul l'owner promeut ou révoque des admins ; on ne promeut pas un admin existant et on ne révoque pas un non-admin.

### Événements

`AuthorRegistered`, `PostCreated`, `PostLiked`, `PostDisliked`, `PostHidden`, `AdminPromoted`, `AdminRevoked`.

`changePseudo` n'émet pas d'événement.

### Erreurs personnalisées

`NotRegistered`, `AlreadyRegistered`, `EmptyPseudo`, `PseudoTaken`, `InvalidPseudoCharacter`, `PseudoTooLong`, `EmptyPost`, `PostTooLong`, `PostNotFound`, `AlreadyVoted`, `NotPostAuthorOrAdmin`, `AlreadyAdmin`, `NotAdmin`, `AlreadyHidden`.

### Conventions de code et de test

- Custom errors, events et structs déclarés au niveau du fichier.
- Fonctions publiques en haut du contrat, helpers privés en bas.
- Tests rangés en `checks` puis `effects` (pas de groupe `interactions` tant qu'aucune fonction n'appelle l'extérieur).

## Front (`front/`)

### Stack

- Next.js 16 (App Router), React 19, TypeScript, Tailwind 4.
- wagmi 3 + viem pour la lecture et l'écriture on-chain, Reown AppKit pour la connexion du wallet, TanStack Query pour le cache.
- Le script `npm run sync-abi` synchronise l'ABI dans `src/contracts/tweetchainAbi.ts`.

### Configuration

Variables d'environnement requises :

| Variable | Rôle |
|---|---|
| `NEXT_PUBLIC_TWEETCHAIN_ADDRESS` | Adresse du contrat déployé |
| `NEXT_PUBLIC_REOWN_PROJECT_ID` | Identifiant de projet Reown |
| `NEXT_PUBLIC_TWEETCHAIN_DEPLOY_BLOCK` | Bloc de déploiement (défaut `0`), point de départ de la lecture des événements |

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
- Affiche les 10 derniers posts, du plus récent au plus ancien.
- Rafraîchissement automatique toutes les 15 secondes.
- Lecture : `getPostsCount` puis `getPost(id)` pour chaque id, texte et date lus dans les événements `PostCreated`, pseudo lu via `authors(address)`.
- Chaque post affiche le pseudo, l'adresse raccourcie, l'id, la date (locale `fr-FR`), le texte et les compteurs 👍 / 👎.
- Un post masqué affiche « Ce post a été masqué. » à la place du texte.
- États gérés : chargement, erreur de lecture (nœud local arrêté ?), fil vide.

**Votes**
- Chaque post visible affiche deux boutons 👍 / 👎 avec leurs compteurs.
- Les boutons ne sont actifs que si le wallet est connecté, sur le bon réseau, inscrit, et n'a pas encore voté sur ce post.
- Les votes de l'utilisateur sont lus dans les événements `PostLiked` / `PostDisliked` filtrés sur son adresse (`voter` est indexé) ; le vote déjà émis est mis en évidence.
- Après confirmation de la transaction, le fil et les votes sont rechargés.
- Un post masqué affiche les compteurs sans boutons.

### Pas encore dans le front

- Changement de pseudo, masquage de post, administration des rôles.
- Pagination du fil au-delà de 10 posts.
