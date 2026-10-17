"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { isAddress } from "viem";
import type { PublicClient } from "viem";
import { usePublicClient, useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { dmContract } from "@/config/dmContract";
import { useMessagingKeys } from "@/hooks/useMessagingKeys";
import { useRecipientStatus } from "@/hooks/useRecipientStatus";
import type { RecipientStatus } from "@/hooks/useRecipientStatus";
import { buildMessagePayload } from "@/lib/buildMessagePayload";
import { getByteLength } from "@/lib/getByteLength";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";
import { MAX_MESSAGE_TEXT_BYTES } from "@/lib/messagingRules";

function RecipientHint({ status }: { status: RecipientStatus }) {
  switch (status.kind) {
    case "loading":
      return <p className="text-sm text-zinc-500">Recherche du destinataire…</p>;
    case "error":
      return <p className="text-sm text-red-600">Impossible de vérifier ce destinataire.</p>;
    case "unknown":
      return <p className="text-sm text-red-600">Aucun compte Tweetchain à cette adresse.</p>;
    case "inactive":
      return (
        <p className="text-sm text-amber-600">
          ⚠️ @{status.pseudo} n&apos;a pas encore activé sa messagerie.
        </p>
      );
    case "ready":
      return (
        <p className="text-sm text-emerald-600">✓ @{status.pseudo} — messagerie activée</p>
      );
  }
}

// The recipient can be prefilled with /messages?to=0x… (link from a post).
export function SendMessageForm() {
  const searchParams = useSearchParams();
  const [recipient, setRecipient] = useState(() => searchParams.get("to")?.trim() ?? "");
  const [text, setText] = useState("");
  const [isEncrypting, setIsEncrypting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const { keys } = useMessagingKeys();
  const publicClient = usePublicClient({ chainId: dmContract.chainId });
  const queryClient = useQueryClient();
  const { mutate, data: hash, isPending, error } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash });

  useEffect(() => {
    if (receipt.isSuccess) {
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
    }
  }, [receipt.isSuccess, queryClient]);

  const recipientAddress = isAddress(recipient) ? recipient : null;
  const recipientStatus = useRecipientStatus(recipientAddress);
  const byteLength = getByteLength(text);
  const isValid =
    recipientStatus.kind === "ready" &&
    text.trim().length > 0 &&
    byteLength <= MAX_MESSAGE_TEXT_BYTES;
  const isBusy = isEncrypting || isPending || receipt.isLoading;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isValid || !keys || !publicClient || !recipientAddress) {
      return;
    }
    setFormError(null);
    setIsEncrypting(true);
    try {
      const payload = await buildMessagePayload(
        publicClient as PublicClient,
        recipientAddress,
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
          args: [recipientAddress, payload],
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
      <label htmlFor="recipient" className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
        Destinataire
      </label>
      <input
        id="recipient"
        value={recipient}
        onChange={(event) => setRecipient(event.target.value.trim())}
        placeholder="0x…"
        className="rounded-lg border border-zinc-300 bg-transparent px-3 py-2 font-mono text-sm dark:border-zinc-700"
      />
      {recipientAddress ? (
        <RecipientHint status={recipientStatus} />
      ) : recipient.length > 0 ? (
        <p className="text-sm text-red-600">Adresse invalide.</p>
      ) : null}
      <label htmlFor="message" className="sr-only">
        Ton message
      </label>
      <textarea
        id="message"
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={3}
        placeholder="Ton message, chiffré de bout en bout"
        className="resize-none rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
      />
      <div className="flex items-center justify-between">
        <span
          className={
            byteLength > MAX_MESSAGE_TEXT_BYTES ? "text-sm text-red-600" : "text-sm text-zinc-500"
          }
        >
          {byteLength}/{MAX_MESSAGE_TEXT_BYTES} octets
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
