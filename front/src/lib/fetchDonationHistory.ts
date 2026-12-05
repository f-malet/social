import type { Address, PublicClient } from "viem";
import { donationsContract, donationsDeployBlock } from "@/config/donationsContract";
import { compareEntries } from "@/lib/feedEntries";
import { fetchPseudos } from "@/lib/fetchPseudos";
import { getLogsInRanges } from "@/lib/getLogsInRanges";

// Un don vu depuis un profil : reçu (de `counterparty`) ou envoyé (à `counterparty`).
export type DonationEntry = {
  direction: "received" | "sent";
  counterparty: Address;
  counterpartyPseudo: string;
  amount: bigint;
  fee: bigint;
  timestamp: bigint;
  key: string;
};

export type DonationHistory = {
  entries: DonationEntry[];
  receivedCount: number;
  // Ce que le profil a vraiment reçu : chaque montant moins sa commission (le taux de chaque don
  // est dans son événement, il peut avoir changé depuis).
  receivedNet: bigint;
  sentCount: number;
  // Ce qui est sorti du compte : les montants donnés, commission comprise.
  sentGross: bigint;
};

// Tous les dons reçus et envoyés par un profil, le plus récent d'abord. `to` et `from` sont
// indexés dans Donation, donc le nœud filtre les logs. Les dons sont publics, comme tout on-chain.
export async function fetchDonationHistory(
  publicClient: PublicClient,
  profile: Address,
): Promise<DonationHistory> {
  const readDonations = (args: { to: Address } | { from: Address }) =>
    getLogsInRanges(publicClient, donationsDeployBlock, (fromBlock, toBlock) =>
      publicClient.getContractEvents({
        ...donationsContract,
        eventName: "Donation",
        args,
        fromBlock,
        toBlock,
      }),
    );
  const [receivedLogs, sentLogs] = await Promise.all([
    readDonations({ to: profile }),
    readDonations({ from: profile }),
  ]);

  const logs = [
    ...receivedLogs.map((log) => ({ log, direction: "received" as const })),
    ...sentLogs.map((log) => ({ log, direction: "sent" as const })),
  ].sort((a, b) =>
    compareEntries(
      { id: 0n, reposter: null, timestamp: 0n, ...a.log },
      { id: 0n, reposter: null, timestamp: 0n, ...b.log },
    ),
  );

  const counterparties = logs.map(({ log, direction }) =>
    direction === "received" ? (log.args.from as Address) : (log.args.to as Address),
  );
  const pseudoByAddress = await fetchPseudos(publicClient, counterparties);

  const entries = logs.map(({ log, direction }, index): DonationEntry => ({
    direction,
    counterparty: counterparties[index],
    counterpartyPseudo: pseudoByAddress.get(counterparties[index]) ?? "",
    amount: log.args.amount ?? 0n,
    fee: log.args.fee ?? 0n,
    timestamp: log.args.timestamp ?? 0n,
    key: `${log.transactionHash}-${log.logIndex}`,
  }));

  const received = entries.filter((entry) => entry.direction === "received");
  const sent = entries.filter((entry) => entry.direction === "sent");
  return {
    entries,
    receivedCount: received.length,
    receivedNet: received.reduce((sum, entry) => sum + entry.amount - entry.fee, 0n),
    sentCount: sent.length,
    sentGross: sent.reduce((sum, entry) => sum + entry.amount, 0n),
  };
}
