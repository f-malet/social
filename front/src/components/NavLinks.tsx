"use client";

import { Hash, House, Mail, Shield, User, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { zeroAddress } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { socialContract } from "@/config/socialContract";
import { useIsOwner } from "@/hooks/useIsOwner";
import { useSocBalances } from "@/hooks/useSocBalances";
import { formatTokenAmount } from "@/lib/formatTokenAmount";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  // Précision sous le libellé, dans le menu large seulement (par exemple le solde SOC).
  detail?: string;
};

function useNavItems(): NavItem[] {
  const { address } = useAccount();
  const author = useReadContract({
    ...socialContract,
    functionName: "authors",
    args: [address ?? zeroAddress],
    query: { enabled: address !== undefined },
  });
  const { isOwner } = useIsOwner();
  const { soc } = useSocBalances();
  const [pseudo, exists] = author.data ?? ["", false];

  const items: NavItem[] = [
    { href: "/", label: "Accueil", icon: House },
    { href: "/trends", label: "Tendances", icon: Hash },
    { href: "/messages", label: "Messages", icon: Mail },
    {
      href: "/wallet",
      label: "Portefeuille",
      icon: Wallet,
      detail: soc === undefined ? undefined : `${formatTokenAmount(soc, 18)} SOC`,
    },
  ];
  // Un profil s'ouvre par son pseudo : le lien n'existe qu'une fois inscrit.
  if (address && exists) {
    items.push({ href: `/u/${pseudo}`, label: "Profil", icon: User });
  }
  if (isOwner) {
    items.push({ href: "/admin", label: "Admin", icon: Shield });
  }
  return items;
}

function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

// Menu latéral : icônes seules sur tablette, icônes et libellés sur grand écran.
export function SideNavLinks() {
  const pathname = usePathname();
  const items = useNavItems();

  return (
    <ul className="flex flex-col gap-1">
      {items.map(({ href, label, icon: Icon, detail }) => (
        <li key={href}>
          <Link
            href={href}
            title={label}
            aria-current={isActive(pathname, href) ? "page" : undefined}
            className="nav-link"
          >
            <Icon className="size-6 shrink-0" aria-hidden />
            <span className="hidden flex-col xl:flex">
              <span>{label}</span>
              {detail ? <span className="text-xs font-normal text-soc">{detail}</span> : null}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// Barre du bas sur mobile : icônes seules.
export function TabBarLinks() {
  const pathname = usePathname();
  const items = useNavItems();

  return (
    <ul className="flex justify-around">
      {items.map(({ href, label, icon: Icon }) => (
        <li key={href}>
          <Link
            href={href}
            aria-label={label}
            aria-current={isActive(pathname, href) ? "page" : undefined}
            className="tab-link"
          >
            <Icon className="size-6" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}
