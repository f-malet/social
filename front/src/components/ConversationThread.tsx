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
    return <p className="text-zinc-500">Déchiffrement de tes messages…</p>;
  }

  if (conversations.data === undefined) {
    return (
      <p className="text-red-600">
        Impossible de lire tes messages. {getReadErrorMessage(conversations.error)}
      </p>
    );
  }

  const conversation = conversations.data.find((candidate) =>
    isAddressEqual(candidate.counterpart, counterpart),
  );

  if (!conversation) {
    return <p className="text-zinc-500">Aucun message pour l&apos;instant, écris le premier !</p>;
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
                ? "self-end bg-zinc-950 text-white dark:bg-zinc-50 dark:text-zinc-950"
                : "self-start bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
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
        className="self-start text-sm font-medium text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-50"
      >
        ← Conversations
      </Link>
      <section className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <header className="flex flex-col gap-1">
          <div className="flex items-baseline gap-2">
            {pseudo ? (
              <Link
                href={`/u/${pseudo}`}
                className="font-semibold text-zinc-950 hover:underline dark:text-zinc-50"
              >
                @{pseudo}
              </Link>
            ) : (
              <span className="font-semibold text-zinc-950 dark:text-zinc-50">Inconnu</span>
            )}
            <span className="font-mono text-xs text-zinc-500" title={counterpart}>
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
