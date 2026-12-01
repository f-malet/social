"use client";

import { parseAbi, parseSignature } from "viem";
import type { Address, PublicClient } from "viem";
import { useAccount, usePublicClient, useSignTypedData } from "wagmi";
import { usePermitDomain } from "@/hooks/usePermitDomain";
import { buildPermitTypedData, PERMIT_VALIDITY_SECONDS } from "@/lib/permit";

const NONCES_ABI = parseAbi(["function nonces(address owner) view returns (uint256)"]);

// Signe un permit EIP-2612 sur `token` : « spender peut prendre `value` de mes tokens ».
// Sert pour l'USDC (achat de SOC) et pour les SOC (mise en avant, dons).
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
    // Lus au moment du clic, pour que le nonce et la deadline soient à jour. Le temps de la
    // chaîne, pas celui de l'ordinateur : l'horloge du nœud local a pu être avancée.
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
    // Les contrats reçoivent la signature en trois morceaux.
    const { v, r, s, yParity } = parseSignature(signature);
    return { deadline, v: Number(v ?? BigInt(yParity) + 27n), r, s };
  }

  return { signPermit, isReady: address !== undefined && domain !== undefined };
}
