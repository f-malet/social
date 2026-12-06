"use client";

import Link from "next/link";
import { isAddressEqual } from "viem";
import type { Address } from "viem";
import { RecipientHint } from "@/components/RecipientHint";
import { RefreshErrorNotice } from "@/components/RefreshErrorNotice";
import { SendMessageForm } from "@/components/SendMessageForm";
import { useConversations } from "@/hooks/useConversations";
import { useRecipientStatus } from "@/hooks/useRecipientStatus";
import { shortAddress } from "@/lib/shortAddress";
import { getReadErrorMessage } from "@/lib/getReadErrorMessage";

function formatDate(timestamp: bigint): string {
  return new Date(Number(timestamp) * 1000).toLocaleString("fr-FR", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function ThreadMessages({ counterpart }: { counterpart: Address }) {
  const conversations = useConversations();

  if (conversations.isPending) {
    return <p className="text-muted">Déchiffrement de tes messages…</p>;
  }

  if (conversations.data === undefined) {
    return (
      <p className="text-danger">
        Impossible de lire tes messages. {getReadErrorMessage(conversations.error)}
      </p>
    );
  }

  const conversation = conversations.data.find((candidate) =>
    isAddressEqual(candidate.counterpart, counterpart),
  );

  if (!conversation) {
    return <p className="text-muted">Aucun message pour l&apos;instant, écris le premier !</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      <RefreshErrorNotice error={conversations.error} />
      <ol className="flex flex-col gap-2">
        {conversation.messages.map((message) => (
          <li
            key={message.id}
            className={`max-w-[80%] rounded-2xl px-3 py-2 ${
              message.isMine
                ? "self-end bg-accent text-on-accent"
                : "self-start bg-surface-hover text-fg"
            }`}
          >
            {message.text === null ? (
              <p className="italic opacity-70">Message illisible</p>
            ) : (
              <p className="whitespace-pre-wrap break-words">{message.text}</p>
            )}
            <time className="mt-1 block text-right text-xs opacity-60">
              {formatDate(message.timestamp)}
            </time>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function ConversationThread({ counterpart }: { counterpart: Address }) {
  const status = useRecipientStatus(counterpart);
  const pseudo = status.kind === "ready" || status.kind === "inactive" ? status.pseudo : null;

  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/messages"
        className="self-start text-sm font-medium text-muted hover:text-fg"
      >
        ← Conversations
      </Link>
      <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
        <header className="flex flex-col gap-1">
          <div className="flex items-baseline gap-2">
            {pseudo ? (
              <Link
                href={`/u/${pseudo}`}
                className="font-semibold text-fg hover:underline"
              >
                @{pseudo}
              </Link>
            ) : (
              <span className="font-semibold text-fg">Inconnu</span>
            )}
            <span className="font-mono text-xs text-muted" title={counterpart}>
              {shortAddress(counterpart)}
            </span>
          </div>
          {status.kind !== "ready" && <RecipientHint status={status} />}
        </header>
        <ThreadMessages counterpart={counterpart} />
      </section>
      <SendMessageForm recipient={counterpart} />
    </div>
  );
}
