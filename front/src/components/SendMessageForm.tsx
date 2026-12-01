"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Address, PublicClient } from "viem";
import { usePublicClient, useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { dmContract } from "@/config/dmContract";
import { useMessagingKeys } from "@/hooks/useMessagingKeys";
import { useRecipientStatus } from "@/hooks/useRecipientStatus";
import { buildMessagePayload } from "@/lib/buildMessagePayload";
import { getByteLength } from "@/lib/getByteLength";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";
import { MAX_MESSAGE_TEXT_BYTES, MAX_MESSAGE_TEXT_LENGTH } from "@/lib/messagingRules";

// Coupé par points de code, comme le compteur : le maxLength du textarea compte des unités UTF-16,
// un emoji compterait donc deux fois.
function limitLength(value: string): string {
  const characters = [...value];
  return characters.length > MAX_MESSAGE_TEXT_LENGTH
    ? characters.slice(0, MAX_MESSAGE_TEXT_LENGTH).join("")
    : value;
}

export function SendMessageForm({ recipient }: { recipient: Address }) {
  const [text, setText] = useState("");
  const [isEncrypting, setIsEncrypting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const { keys } = useMessagingKeys();
  const publicClient = usePublicClient({ chainId: dmContract.chainId });
  const queryClient = useQueryClient();
  const { mutate, data: hash, isPending, error } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash });
  const recipientStatus = useRecipientStatus(recipient);

  useEffect(() => {
    if (receipt.isSuccess) {
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
    }
  }, [receipt.isSuccess, queryClient]);

  const length = [...text].length;
  const isTooLong = length > MAX_MESSAGE_TEXT_LENGTH || getByteLength(text) > MAX_MESSAGE_TEXT_BYTES;
  const isValid = recipientStatus.kind === "ready" && text.trim().length > 0 && !isTooLong;
  const isBusy = isEncrypting || isPending || receipt.isLoading;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isValid || !keys || !publicClient) {
      return;
    }
    setFormError(null);
    setIsEncrypting(true);
    try {
      const payload = await buildMessagePayload(
        publicClient as PublicClient,
        recipient,
        text,
        keys.privateKey,
      );
      if (!payload) {
        setFormError("Ce compte n'a pas encore activé la messagerie.");
        return;
      }
      mutate(
        {
          ...dmContract,
          functionName: "send",
          args: [recipient, payload],
        },
        { onSuccess: () => setText("") },
      );
    } catch (sendError) {
      setFormError(getContractErrorMessage(sendError as Error));
    } finally {
      setIsEncrypting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <label htmlFor="message" className="sr-only">
        Ton message
      </label>
      <textarea
        id="message"
        value={text}
        onChange={(event) => setText(limitLength(event.target.value))}
        rows={3}
        placeholder="Ton message, chiffré de bout en bout"
        className="resize-none rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
      />
      <div className="flex items-center justify-between">
        <span className={isTooLong ? "text-sm text-red-600" : "text-sm text-zinc-500"}>
          {length}/{MAX_MESSAGE_TEXT_LENGTH}
        </span>
        <button
          type="submit"
          disabled={!isValid || isBusy}
          className="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white disabled:opacity-40 dark:bg-zinc-50 dark:text-zinc-950"
        >
          {isBusy ? "Envoi…" : "Envoyer"}
        </button>
      </div>
      {formError || error ? (
        <p className="text-sm text-red-600">
          {formError ?? getContractErrorMessage(error as Error)}
        </p>
      ) : null}
    </form>
  );
}
