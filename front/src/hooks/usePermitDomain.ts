"use client";

import { parseAbi } from "viem";
import type { Address } from "viem";
import { useReadContracts } from "wagmi";
import type { PermitDomain } from "@/lib/permit";

// eip712Domain() existe sur les tokens OpenZeppelin (MockUSDC, SocialToken) ; l'USDC de Circle
// n'a que name() et version(). Les deux sont lus ; une fonction absente échoue simplement.
const DOMAIN_ABI = parseAbi([
  "function eip712Domain() view returns (bytes1 fields, string name, string version, uint256 chainId, address verifyingContract, bytes32 salt, uint256[] extensions)",
  "function name() view returns (string)",
  "function version() view returns (string)",
]);

export function usePermitDomain(token: { address: Address; chainId: number }) {
  const reads = useReadContracts({
    contracts: [
      { address: token.address, abi: DOMAIN_ABI, functionName: "eip712Domain", chainId: token.chainId },
      { address: token.address, abi: DOMAIN_ABI, functionName: "name", chainId: token.chainId },
      { address: token.address, abi: DOMAIN_ABI, functionName: "version", chainId: token.chainId },
    ],
    allowFailure: true,
  });

  const [domainRead, nameRead, versionRead] = reads.data ?? [];
  let nameAndVersion: { name: string; version: string } | undefined;
  if (domainRead?.status === "success") {
    nameAndVersion = { name: domainRead.result[1], version: domainRead.result[2] };
  } else if (nameRead?.status === "success" && versionRead?.status === "success") {
    nameAndVersion = { name: nameRead.result, version: versionRead.result };
  }

  const domain: PermitDomain | undefined = nameAndVersion
    ? { ...nameAndVersion, chainId: token.chainId, verifyingContract: token.address }
    : undefined;

  return { domain, isPending: reads.isPending };
}
