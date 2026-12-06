import { MessagesSquare } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import type { ReactNode } from "react";
import { ConnectButton } from "@/components/ConnectButton";
import { SideNavLinks, TabBarLinks } from "@/components/NavLinks";
import { TrendsCard } from "@/components/TrendsCard";

function Logo({ withName }: { withName: "always" | "wide" }) {
  return (
    <Link href="/" className="logo">
      <MessagesSquare className="size-7 shrink-0" aria-hidden />
      <span className={withName === "always" ? "" : "hidden xl:inline"}>Social</span>
    </Link>
  );
}

// Cadre commun à toutes les pages :
// - mobile (< 768 px) : barre du haut (logo, wallet), une colonne, barre de navigation en bas ;
// - tablette (768 à 1279 px) : menu d'icônes à gauche, barre du haut, une colonne ;
// - grand écran (≥ 1280 px) : menu avec libellés et wallet dessous à gauche, contenu, tendances à droite.
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-310 flex-1">
      <aside className="sticky top-0 hidden h-screen shrink-0 flex-col gap-6 border-r border-line px-3 py-4 md:flex xl:w-64">
        <Logo withName="wide" />
        <nav aria-label="Navigation principale">
          {/* usePathname est une donnée d'exécution : elle doit être lue sous une frontière Suspense. */}
          <Suspense>
            <SideNavLinks />
          </Suspense>
        </nav>
        {/* Juste sous le menu plutôt qu'en bas de l'écran, pour rester à portée de vue. */}
        <div className="hidden px-3 xl:block">
          <ConnectButton />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-line bg-surface/80 px-4 py-3 backdrop-blur xl:hidden">
          <span className="md:hidden">
            <Logo withName="always" />
          </span>
          <span className="ml-auto">
            <ConnectButton />
          </span>
        </header>
        <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-6 pb-24 md:pb-6">
          {children}
        </main>
      </div>

      <aside className="sticky top-0 hidden h-screen w-80 shrink-0 flex-col gap-4 overflow-y-auto border-l border-line px-4 py-6 xl:flex">
        <Suspense>
          <TrendsCard />
        </Suspense>
        <p className="px-1 text-xs text-muted">
          Social · réseau social on-chain. Les posts, votes et dons sont enregistrés sur la blockchain.
        </p>
      </aside>

      <nav
        aria-label="Navigation principale"
        className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface/95 py-2 backdrop-blur md:hidden"
      >
        <Suspense>
          <TabBarLinks />
        </Suspense>
      </nav>
    </div>
  );
}
