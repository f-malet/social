"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { isAddress } from "viem";
import { RecipientHint } from "@/components/RecipientHint";
import { useRecipientStatus } from "@/hooks/useRecipientStatus";

// Ouvre la conversation avec une adresse ; le message lui-même s'écrit là-bas.
export function NewMessageForm() {
  const router = useRouter();
  const [recipient, setRecipient] = useState("");
  const recipientAddress = isAddress(recipient) ? recipient : null;
  const recipientStatus = useRecipientStatus(recipientAddress);
  const canOpen = recipientStatus.kind === "ready" || recipientStatus.kind === "inactive";

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (recipientAddress && canOpen) {
      router.push(`/messages?to=${recipientAddress}`);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4"
    >
      <label htmlFor="recipient" className="text-sm font-medium text-muted">
        Nouveau message
      </label>
      <div className="flex gap-2">
        <input
          id="recipient"
          value={recipient}
          onChange={(event) => setRecipient(event.target.value.trim())}
          placeholder="Adresse du destinataire (0x…)"
          className="min-w-0 flex-1 rounded-lg border border-line bg-transparent px-3 py-2 font-mono text-sm"
        />
        <button
          type="submit"
          disabled={!canOpen}
          className="btn-primary"
        >
          Écrire
        </button>
      </div>
      {recipientAddress ? (
        <RecipientHint status={recipientStatus} />
      ) : recipient.length > 0 ? (
        <p className="text-sm text-danger">Adresse invalide.</p>
      ) : null}
    </form>
  );
}
