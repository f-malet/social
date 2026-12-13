# Front de Social

Application Next.js (App Router), avec wagmi et viem, Reown AppKit, TanStack Query et Tailwind. Pour la présentation du projet et le lancement en local, voir le [README principal](../README.md).

## Commandes

| Commande | Effet |
| --- | --- |
| `npm run dev` | Serveur de développement sur http://localhost:3000 |
| `npm run build` | Build de production |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | Vérification des types |
| `npm run sync-abi` | Recopie les ABI des contrats compilés (après un changement de contrat) |
| `npm run sync-deployments` | Recopie les adresses des contrats (après un déploiement) |

## Pages

| Route | Contenu |
| --- | --- |
| `/` | Posts mis en avant, publication, fils « Tous » et « Abonnements » |
| `/u/<pseudo>` | Profil, abonnements, posts, mentions, dons |
| `/post/<id>` | Un post et ses réponses |
| `/tag/<nom>`, `/trends` | Posts d'un hashtag, tendances |
| `/messages` | Messagerie chiffrée |
| `/wallet` | Soldes, achat et revente de SOC, trésorerie (owner) |
| `/admin` | Admins, commission et mises en avant (owner) |

## Configuration

Copier `.env.example` en `.env.local`. Le fichier est commenté en détail ; en résumé :

| Variable | Utilité | En local |
| --- | --- | --- |
| `NEXT_PUBLIC_REOWN_PROJECT_ID` | Connexion du wallet | **Obligatoire** |
| `NEXT_PUBLIC_CHAIN_ID` | `31337` (local) ou `84532` (Base Sepolia) | `31337` par défaut |
| `NEXT_PUBLIC_RPC_URL` | RPC utilisé par le navigateur | Facultatif |
| `NEXT_PUBLIC_LOGS_BLOCK_RANGE` | Nombre de blocs par lecture d'événements | Facultatif |
| `NEXT_PUBLIC_SITE_URL` | Adresse du site, annoncée aux wallets | Facultatif |
| `NEXT_PUBLIC_IPFS_GATEWAY` | Passerelle qui affiche les photos | Facultatif |
| `PINATA_JWT` | Envoi des photos sur IPFS, **secret** | Sans elle, l'envoi est désactivé |
| `RPC_URL_SERVER` | RPC de la route `/api/avatar`, **secret** | Facultatif |

- **Les secrets n'ont jamais de préfixe `NEXT_PUBLIC_`** : avec lui, ils seraient visibles dans le navigateur.
- **Choix du RPC** : beaucoup de fournisseurs gratuits refusent les grandes plages de blocs. Les valeurs mesurées sont dans `.env.example`.
- **Adresses des contrats** : elles ne sont pas ici, mais dans `src/config/deployments.ts`, généré par `npm run sync-deployments`.

## Photos de profil

1. Le navigateur réduit l'image en 256 × 256, puis le wallet signe un message.
2. La route `/api/avatar` vérifie la signature (moins de 5 minutes) et l'inscription du compte, puis dépose l'image sur IPFS. La clé Pinata ne quitte pas le serveur.
3. Une transaction enregistre l'identifiant de l'image (CID) dans `Social`.

## Thème

Les couleurs, en clair et en sombre, sont toutes dans `src/styles/theme.css`. `src/app/globals.css` en fait des classes Tailwind, utilisées par les composants.
