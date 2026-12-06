import { createPublicClient, http, isAddress, isHex, verifyMessage } from "viem";
import type { Address, Hex } from "viem";
import { baseSepolia, hardhat } from "viem/chains";
import { appChainId, rpcUrl } from "@/config/chain";
import { socialContract } from "@/config/socialContract";
import {
  AVATAR_MAX_BYTES,
  AVATAR_SIGNATURE_TTL_SECONDS,
  AVATAR_TYPES,
  buildAvatarMessage,
} from "@/lib/avatarRules";

const PINATA_UPLOAD_URL = "https://uploads.pinata.cloud/v3/files";

// Lecture de la chaîne côté serveur. RPC_URL_SERVER (secret, sans NEXT_PUBLIC_) : une clé Alchemy
// réservée au serveur, car celle du front est limitée aux domaines du site et Alchemy refuse alors
// toute requête sans en-tête Origin, ce qui est le cas d'un serveur. À défaut, le RPC du front
// (suffisant en local avec Hardhat). Les chaînes de viem (et non celles de Reown, dont l'id peut être
// une chaîne de caractères) : celles de src/config/chain.ts.
const SERVER_CHAINS = { [hardhat.id]: hardhat, [baseSepolia.id]: baseSepolia };
const publicClient = createPublicClient({
  chain: SERVER_CHAINS[appChainId as keyof typeof SERVER_CHAINS],
  transport: http(process.env.RPC_URL_SERVER || rpcUrl),
});

// Un wallet classique (clé privée : MetaMask, Rabby…) se vérifie par un simple calcul, sans appel
// réseau. Seul un smart wallet (ERC-1271) demande de lire la chaîne : le verifyMessage du client fait
// alors un eth_call sans adresse de contrat, qu'un filtre Alchemy par adresses pourrait refuser.
async function isSignatureValid(address: Address, message: string, signature: Hex) {
  try {
    if (await verifyMessage({ address, message, signature })) {
      return true;
    }
  } catch {
    // Signature d'une autre forme (smart wallet) : on passe à la vérification sur la chaîne.
  }
  return publicClient.verifyMessage({ address, message, signature });
}

function fail(status: number, error: string) {
  return Response.json({ error }, { status });
}

// Dépose une photo de profil sur IPFS (Pinata) et renvoie son CID ; le navigateur l'enregistre
// ensuite dans Social avec setAvatar. La clé Pinata (PINATA_JWT, sans NEXT_PUBLIC_) ne quitte
// jamais le serveur. Pour que la route ne serve pas à n'importe qui, l'envoi doit être signé
// par un wallet inscrit sur Social, depuis moins de 5 minutes.
export async function POST(request: Request) {
  const jwt = process.env.PINATA_JWT;
  if (!jwt) {
    return fail(503, "L'envoi de photos n'est pas configuré sur ce site (PINATA_JWT manquant).");
  }

  const form = await request.formData();
  const file = form.get("file");
  const address = form.get("address");
  const signature = form.get("signature");
  const issuedAt = Number(form.get("issuedAt"));

  if (!(file instanceof File) || typeof address !== "string" || typeof signature !== "string") {
    return fail(400, "Requête incomplète.");
  }
  if (!isAddress(address) || !isHex(signature) || !Number.isInteger(issuedAt)) {
    return fail(400, "Requête invalide.");
  }
  if (!AVATAR_TYPES.includes(file.type)) {
    return fail(415, "Format refusé : PNG, JPEG ou WebP seulement.");
  }
  if (file.size > AVATAR_MAX_BYTES) {
    return fail(413, "Image trop lourde.");
  }

  const age = Math.floor(Date.now() / 1000) - issuedAt;
  if (age < -60 || age > AVATAR_SIGNATURE_TTL_SECONDS) {
    return fail(401, "Signature expirée, recommence.");
  }

  try {
    if (!(await isSignatureValid(address, buildAvatarMessage(address, issuedAt), signature))) {
      return fail(401, "Signature invalide.");
    }
    const [, exists] = await publicClient.readContract({
      ...socialContract,
      functionName: "authors",
      args: [address],
    });
    if (!exists) {
      return fail(403, "Inscris-toi d'abord sur Social.");
    }
  } catch {
    return fail(502, "Impossible de lire la blockchain, réessaie plus tard.");
  }

  const upload = new FormData();
  const extension = file.type.split("/")[1];
  upload.append("file", file, `avatar-${address}.${extension}`);
  upload.append("network", "public");
  upload.append("name", `social-avatar-${address}`);

  const response = await fetch(PINATA_UPLOAD_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${jwt}` },
    body: upload,
  });
  if (!response.ok) {
    console.error("Pinata upload failed", response.status, await response.text());
    return fail(502, "Le dépôt sur IPFS a échoué, réessaie plus tard.");
  }
  const { data } = (await response.json()) as { data: { cid: string } };
  return Response.json({ cid: data.cid });
}
