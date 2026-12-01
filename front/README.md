# front

Front Next.js de Social (App Router, wagmi + viem, Reown AppKit, TanStack Query, Tailwind).

Installation, configuration de `.env.local` et lancement : voir le [README à la racine du projet](../README.md). Le détail des écrans est dans [`specs.md`](../specs.md).

Commandes utiles depuis ce dossier :

```shell
npm run dev        # serveur de développement sur http://localhost:3000
npm run sync-abi   # recopie les ABI depuis back/artifacts (après npx hardhat compile)
npm run lint       # ESLint
npx tsc --noEmit   # vérification des types
```
