import type { Address } from "viem";

// EIP-2612: the message the token rebuilds to check that `owner` signed the permit.
export const PERMIT_TYPES = {
  Permit: [
    { name: "owner", type: "address" },
    { name: "spender", type: "address" },
    { name: "value", type: "uint256" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" },
  ],
} as const;

// A signature is valid for 1 hour: long enough to confirm, short enough not to linger.
export const PERMIT_VALIDITY_SECONDS = 3600n;

// Ties the signature to one token contract on one chain, so it cannot be replayed elsewhere.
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
