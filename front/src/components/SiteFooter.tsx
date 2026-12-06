import { MessagesSquare } from "lucide-react";
import Link from "next/link";

const REPO_URL = "https://github.com/f-malet/social";

// Pied de page sous les trois colonnes : logo et présentation (technologies à droite), puis juste
// en dessous l'année, le projet et le code source.
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="mx-auto flex w-full max-w-310 flex-col gap-1 px-4 py-5 text-xs text-muted">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Link href="/" className="flex items-center gap-1.5 text-sm font-bold text-accent">
              <MessagesSquare className="size-4 shrink-0" aria-hidden />
              Social
            </Link>
            <span>
              Le réseau social on-chain : posts, votes, dons et messages chiffrés, enregistrés sur
              la blockchain.
            </span>
          </p>
          <p>Solidity · Hardhat · Next.js · wagmi</p>
        </div>
        <p className="text-center">
          © 2026 · Projet de soutenance Alyra ·{" "}
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="footer-link text-xs">
            Code source sur GitHub
          </a>
        </p>
      </div>
    </footer>
  );
}
