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
      {/* Un seul bloc centré : logo, présentation, puis la chaîne et le contrat sur une ligne. */}
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-3 px-4 py-8 text-center">
        <Link href="/" className="logo w-fit px-0">
          <MessagesSquare className="size-6 shrink-0" aria-hidden />
          Social
        </Link>
        <p className="text-sm text-balance text-muted">
          Le réseau social on-chain : posts, votes, dons et messages chiffrés, enregistrés sur la
          blockchain.
        </p>
        <p className="flex flex-wrap justify-center gap-x-2 text-sm text-muted">
          <span>{appChain.name}</span>
          <span aria-hidden>·</span>
          <span>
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
          </span>
        </p>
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
