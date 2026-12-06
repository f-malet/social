import { GraduationCap, MessagesSquare } from "lucide-react";
import Link from "next/link";
import { appChain } from "@/config/chain";
import { appDeployment } from "@/config/deployment";
import { shortAddress } from "@/lib/shortAddress";

const REPO_URL = "https://github.com/f-malet/social";

const NAV_LINKS = [
  { href: "/", label: "Accueil" },
  { href: "/trends", label: "Tendances" },
  { href: "/messages", label: "Messages" },
  { href: "/wallet", label: "Portefeuille" },
];

// Pied de page classique, sous les trois colonnes : présentation, liens, projet et réseau.
export function SiteFooter() {
  const contract = appDeployment.social.address;
  // La chaîne locale Hardhat n'a pas d'explorateur : on affiche alors l'adresse sans lien.
  const explorer = appChain.blockExplorers?.default.url;

  return (
    <footer className="site-footer">
      <div className="mx-auto grid w-full max-w-310 gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-3">
          <Link href="/" className="logo w-fit justify-start px-0">
            <MessagesSquare className="size-6 shrink-0" aria-hidden />
            Social
          </Link>
          <p className="text-sm text-muted">
            Le réseau social on-chain : posts, votes, dons et messages chiffrés, enregistrés sur la
            blockchain.
          </p>
        </div>

        <nav aria-label="Liens du pied de page" className="flex flex-col gap-3">
          <h2 className="footer-title">Explorer</h2>
          <ul className="flex flex-col gap-2">
            {NAV_LINKS.map(({ href, label }) => (
              <li key={href}>
                <Link href={href} className="footer-link">
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex flex-col gap-3">
          <h2 className="footer-title">Le projet</h2>
          <p className="flex items-start gap-2 text-sm text-muted">
            <GraduationCap className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
            Projet de soutenance de la formation Alyra, certification RS6515.
          </p>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="footer-link">
            Code source sur GitHub
          </a>
        </div>

        <div className="flex flex-col gap-3">
          <h2 className="footer-title">Réseau</h2>
          <p className="text-sm text-muted">{appChain.name}</p>
          <p className="text-sm text-muted">
            Contrat Social :{" "}
            {explorer ? (
              <a
                href={`${explorer}/address/${contract}`}
                target="_blank"
                rel="noreferrer"
                className="footer-link font-mono"
              >
                {shortAddress(contract)}
              </a>
            ) : (
              <span className="font-mono">{shortAddress(contract)}</span>
            )}
          </p>
        </div>
      </div>

      <div className="border-t border-line">
        <p className="mx-auto flex w-full max-w-310 flex-wrap justify-between gap-2 px-4 py-4 text-xs text-muted">
          <span>© 2026 Social · Projet de soutenance Alyra</span>
          <span>Solidity · Hardhat · Next.js · wagmi</span>
        </p>
      </div>
    </footer>
  );
}
