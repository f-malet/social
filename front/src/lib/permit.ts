import type { Address } from "viem";

// EIP-2612 : le message que le token reconstruit pour vérifier que `owner` a signé le permit.
export const PERMIT_TYPES = {
  Permit: [
    { name: "owner", type: "address" },
    { name: "spender", type: "address" },
    { name: "value", type: "uint256" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" },
  ],
} as const;

// Une signature est valable 1 heure : assez pour confirmer, assez court pour ne pas traîner.
export const PERMIT_VALIDITY_SECONDS = 3600n;

// Lie la signature à un contrat de token sur une chaîne, pour qu'elle ne puisse pas être rejouée ailleurs.
export type PermitDomain = {
  name: string;
  version: string;
  chainId: number;
  verifyingContract: Address;
};

export function buildPermitTypedData({
  domain,
  owner,
  spender,
  value,
  nonce,
  deadline,
}: {
  domain: PermitDomain;
  owner: Address;
  spender: Address;
  value: bigint;
  nonce: bigint;
  deadline: bigint;
}) {
  return {
    domain,
    types: PERMIT_TYPES,
    primaryType: "Permit",
    message: { owner, spender, value, nonce, deadline },
  } as const;
}
