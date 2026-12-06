import { MessagesSquare } from "lucide-react";
import Link from "next/link";
import { appChain } from "@/config/chain";
import { appDeployment } from "@/config/deployment";
import { shortAddress } from "@/lib/shortAddress";

const REPO_URL = "https://github.com/f-malet/social";

// Pied de page sous les trois colonnes : présentation et réseau, puis année, projet et code source.
export function SiteFooter() {
  const contract = appDeployment.social.address;
  // La chaîne locale Hardhat n'a pas d'explorateur : on affiche alors l'adresse sans lien.
  const explorer = appChain.blockExplorers?.default.url;

  return (
    <footer className="site-footer">
      <div className="mx-auto flex w-full max-w-310 flex-wrap justify-between gap-8 px-4 py-10">
        <div className="flex max-w-sm flex-col gap-3">
          <Link href="/" className="logo w-fit justify-start px-0">
            <MessagesSquare className="size-6 shrink-0" aria-hidden />
            Social
          </Link>
          <p className="text-sm text-muted">
            Le réseau social on-chain : posts, votes, dons et messages chiffrés, enregistrés sur la
            blockchain.
          </p>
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
          <span>
            © 2026 Social · Projet de soutenance Alyra ·{" "}
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="footer-link text-xs">
              Code source sur GitHub
            </a>
          </span>
          <span>Solidity · Hardhat · Next.js · wagmi</span>
        </p>
      </div>
    </footer>
  );
}
