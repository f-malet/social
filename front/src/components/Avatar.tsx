"use client";

import Image from "next/image";
import { useState } from "react";
import type { Address } from "viem";
import { useAvatarCid } from "@/hooks/useAvatarCid";
import { avatarUrl, isValidCid } from "@/lib/avatarRules";

const AVATAR_STYLES = 6;

const SIZES = {
  sm: { className: "size-8 text-sm", pixels: 32 },
  md: { className: "size-11 text-lg", pixels: 44 },
  lg: { className: "size-24 text-4xl", pixels: 96 },
};

// La photo IPFS du compte s'il en a une (Social.avatars), sinon un rond en dégradé avec l'initiale
// du pseudo. Le dégradé (avatar-1 à avatar-6, définis dans le thème) dépend de l'adresse, donc un
// compte garde toujours le même. Si la passerelle IPFS ne répond pas, on revient à l'initiale.
export function Avatar({
  address,
  pseudo,
  size = "md",
}: {
  address: Address;
  pseudo: string;
  size?: keyof typeof SIZES;
}) {
  const cid = useAvatarCid(address).data ?? "";
  const [failedCid, setFailedCid] = useState<string | null>(null);
  const { className, pixels } = SIZES[size];

  const style = (parseInt(address.slice(-4), 16) % AVATAR_STYLES) + 1;
  const showPhoto = cid !== "" && isValidCid(cid) && failedCid !== cid;

  // L'initiale reste dessous : elle s'affiche pendant le chargement de la photo, qui la recouvre ensuite.
  return (
    <span aria-hidden="true" className={`avatar avatar-${style} relative overflow-hidden ${className}`}>
      {pseudo.charAt(0) || "?"}
      {showPhoto ? (
        <Image
          src={avatarUrl(cid)}
          alt=""
          width={pixels}
          height={pixels}
          // Déjà réduite à 256 px à l'envoi : pas besoin de l'optimiseur d'images de Next.
          unoptimized
          onError={() => setFailedCid(cid)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : null}
    </span>
  );
}
