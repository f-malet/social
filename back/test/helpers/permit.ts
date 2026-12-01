import { Signature } from "ethers";
import type { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/types";
import type { SocialToken } from "../../types/ethers-contracts/index.js";

// Signature EIP-2612 qui autorise `spender` à utiliser `value` SOC de `owner`, comme la signerait un wallet.
// Partagée par les tests de Boosts et de Donations.
export async function signSocPermit(
  token: SocialToken,
  owner: HardhatEthersSigner,
  spender: string,
  value: bigint,
  deadline: bigint,
) {
  // Lu sur le token lui-même (EIP-5267), comme le fait le front.
  const { name, version, chainId, verifyingContract } = await token.eip712Domain();
  const domain = { name, version, chainId, verifyingContract };
  const types = {
    Permit: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
      { name: "value", type: "uint256" },
      { name: "nonce", type: "uint256" },
      { name: "deadline", type: "uint256" },
    ],
  };
  const message = { owner: owner.address, spender, value, nonce: await token.nonces(owner.address), deadline };
  return Signature.from(await owner.signTypedData(domain, types, message));
}
