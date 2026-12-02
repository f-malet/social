import { isAddressEqual } from "viem";
import type { Address, Hex, PublicClient } from "viem";
import { socialContract } from "@/config/socialContract";
import { dmContract, dmDeployBlock } from "@/config/dmContract";
import { decryptMessage } from "@/lib/decryptMessage";
import type { Conversation } from "@/types/Conversation";
import type { DirectMessage } from "@/types/DirectMessage";
import { getLogsInRanges } from "@/lib/getLogsInRanges";

type MessageLog = {
  id: string;
  blockNumber: bigint;
  logIndex: number;
  from: Address;
  to: Address;
  data: Hex;
  timestamp: bigint;
};

type Counterpart = {
  pubKey: Hex;
  pseudo: string;
};

async function fetchMessageLogs(publicClient: PublicClient, me: Address): Promise<MessageLog[]> {
  const [received, sent] = await Promise.all([
    getLogsInRanges(publicClient, dmDeployBlock, (fromBlock, toBlock) =>
      publicClient.getContractEvents({
        ...dmContract,
        eventName: "Message",
        args: { to: me },
        fromBlock,
        toBlock,
      }),
    ),
    getLogsInRanges(publicClient, dmDeployBlock, (fromBlock, toBlock) =>
      publicClient.getContractEvents({
        ...dmContract,
        eventName: "Message",
        args: { from: me },
        fromBlock,
        toBlock,
      }),
    ),
  ]);

  // Un message envoyé à soi-même revient dans les deux requêtes.
  const logsById = new Map<string, MessageLog>();
  for (const log of [...received, ...sent]) {
    const id = `${log.transactionHash}-${log.logIndex}`;
    logsById.set(id, {
      id,
      blockNumber: log.blockNumber,
      logIndex: log.logIndex,
      from: log.args.from as Address,
      to: log.args.to as Address,
      data: log.args.data as Hex,
      timestamp: log.args.timestamp ?? 0n,
    });
  }

  return [...logsById.values()].sort((a, b) => {
    if (a.blockNumber !== b.blockNumber) {
      return a.blockNumber < b.blockNumber ? -1 : 1;
    }
    return a.logIndex - b.logIndex;
  });
}

function getCounterpart(log: MessageLog, me: Address): Address {
  return isAddressEqual(log.from, me) ? log.to : log.from;
}

async function fetchCounterpart(publicClient: PublicClient, address: Address): Promise<Counterpart> {
  const [pubKey, [pseudo]] = await Promise.all([
    publicClient.readContract({
      ...dmContract,
      functionName: "pubKeys",
      args: [address],
    }),
    publicClient.readContract({
      ...socialContract,
      functionName: "authors",
      args: [address],
    }),
  ]);
  return { pubKey, pseudo };
}

// Conversations triées par message le plus récent d'abord, messages du plus ancien au plus récent.
export async function fetchConversations(
  publicClient: PublicClient,
  me: Address,
  privateKey: Uint8Array,
): Promise<Conversation[]> {
  const logs = await fetchMessageLogs(publicClient, me);

  const addresses = [...new Set(logs.map((log) => getCounterpart(log, me)))];
  const counterpartEntries = await Promise.all(
    addresses.map(async (address): Promise<[Address, Counterpart]> => {
      return [address, await fetchCounterpart(publicClient, address)];
    }),
  );
  const counterparts = new Map(counterpartEntries);

  const messages = await Promise.all(
    logs.map(async (log): Promise<DirectMessage> => {
      const counterpart = counterparts.get(getCounterpart(log, me)) as Counterpart;
      return {
        id: log.id,
        from: log.from,
        to: log.to,
        text: await decryptMessage(log.data, counterpart.pubKey, privateKey),
        timestamp: log.timestamp,
        isMine: isAddressEqual(log.from, me),
      };
    }),
  );

  const conversations = new Map<Address, Conversation>();
  const lastIndexes = new Map<Address, number>();
  for (const [index, message] of messages.entries()) {
    const address = getCounterpart(logs[index], me);
    const conversation = conversations.get(address) ?? {
      counterpart: address,
      pseudo: counterparts.get(address)?.pseudo ?? "",
      messages: [],
    };
    conversation.messages.push(message);
    conversations.set(address, conversation);
    lastIndexes.set(address, index);
  }

  return [...conversations.values()].sort((a, b) => {
    return (lastIndexes.get(b.counterpart) ?? 0) - (lastIndexes.get(a.counterpart) ?? 0);
  });
}
