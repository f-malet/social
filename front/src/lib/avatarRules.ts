import type { Address } from "viem";

// Règles des photos de profil, communes au navigateur et à la route API (src/app/api/avatar).

// Le navigateur réduit la photo en 256 × 256 WebP (quelques dizaines de Ko) avant l'envoi ;
// la route refuse tout fichier plus gros que cette limite.
export const AVATAR_SIZE_PX = 256;
export const AVATAR_MAX_BYTES = 512 * 1024;
export const AVATAR_TYPES = ["image/webp", "image/png", "image/jpeg"];

// Durée de validité d'une signature d'envoi : au-delà, il faut signer à nouveau.
export const AVATAR_SIGNATURE_TTL_SECONDS = 5 * 60;

// Même règle que Social.setAvatar : lettres et chiffres, 100 caractères au plus.
const CID_PATTERN = /^[A-Za-z0-9]{1,100}$/;

export function isValidCid(cid: string): boolean {
  return CID_PATTERN.test(cid);
}

// Le message que le wallet signe pour prouver à la route qu'il demande l'envoi lui-même.
export function buildAvatarMessage(address: Address, issuedAt: number): string {
  return [
    "Social : envoyer ma photo de profil sur IPFS",
    `Adresse : ${address}`,
    `Date : ${issuedAt}`,
  ].join("\n");
}

// Passerelle IPFS qui affiche les photos. Une passerelle dédiée Pinata (https://<nom>.mypinata.cloud)
// est bien plus rapide que la passerelle publique par défaut.
const IPFS_GATEWAY = (process.env.NEXT_PUBLIC_IPFS_GATEWAY || "https://ipfs.io").replace(/\/$/, "");

export function avatarUrl(cid: string): string {
  return `${IPFS_GATEWAY}/ipfs/${cid}`;
}
