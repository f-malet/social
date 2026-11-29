"use client";

import { parseAbi, parseSignature } from "viem";
import type { Address, PublicClient } from "viem";
import { useAccount, usePublicClient, useSignTypedData } from "wagmi";
import { usePermitDomain } from "@/hooks/usePermitDomain";
import { buildPermitTypedData, PERMIT_VALIDITY_SECONDS } from "@/lib/permit";

const NONCES_ABI = parseAbi(["function nonces(address owner) view returns (uint256)"]);

// Signs an EIP-2612 permit on `token`: "spender may take `value` of my tokens".
// Used for USDC (buying SOC) and for SOC (boosting a tweet).
export function useSignPermit(token: { address: Address; chainId: number }) {
  const { address } = useAccount();
  const publicClient = usePublicClient({ chainId: token.chainId });
  const { domain } = usePermitDomain(token);
  const { mutateAsync: signTypedData } = useSignTypedData();

  async function signPermit(spender: Address, value: bigint) {
    if (!address || !domain || !publicClient) {
      throw new Error("Wallet ou contrat pas encore prêt.");
    }
    const client = publicClient as PublicClient;
    // Read at click time, so the nonce and the deadline are up to date. The chain's
    // time, not the computer's: the local node's clock may have been moved forward.
    const nonce = await client.readContract({
      address: token.address,
      abi: NONCES_ABI,
      functionName: "nonces",
      args: [address],
    });
    const latestBlock = await client.getBlock();
    const deadline = latestBlock.timestamp + PERMIT_VALIDITY_SECONDS;

    const signature = await signTypedData(
      buildPermitTypedData({ domain, owner: address, spender, value, nonce, deadline }),
    );
    // The contracts take the signature in its three parts.
    const { v, r, s, yParity } = parseSignature(signature);
    return { deadline, v: Number(v ?? BigInt(yParity) + 27n), r, s };
  }

  return { signPermit, isReady: address !== undefined && domain !== undefined };
}
