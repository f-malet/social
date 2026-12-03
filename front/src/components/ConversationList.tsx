"use client";

import Link from "next/link";
import { RefreshErrorNotice } from "@/components/RefreshErrorNotice";
import { useConversations } from "@/hooks/useConversations";
import { shortAddress } from "@/lib/shortAddress";
import { getReadErrorMessage } from "@/lib/getReadErrorMessage";

function formatDate(timestamp: bigint): string {
  return new Date(Number(timestamp) * 1000).toLocaleString("fr-FR", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

export function ConversationList() {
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

  if (conversations.data.length === 0) {
    return <p className="text-zinc-500">Aucun message pour l&apos;instant.</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      <RefreshErrorNotice error={conversations.error} />
      <ul className="flex flex-col gap-2">
        {conversations.data.map((conversation) => {
          const lastMessage = conversation.messages[conversation.messages.length - 1];
          const preview = lastMessage.text ?? "Message illisible";

          return (
            <li key={conversation.counterpart}>
              <Link
                href={`/messages?to=${conversation.counterpart}`}
                className="flex flex-col gap-1 rounded-xl border border-zinc-200 bg-white p-4 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex min-w-0 items-baseline gap-2">
                    <span className="font-semibold text-zinc-950 dark:text-zinc-50">
                      {conversation.pseudo ? `@${conversation.pseudo}` : "Inconnu"}
                    </span>
                    <span
                      className="font-mono text-xs text-zinc-500"
                      title={conversation.counterpart}
                    >
                      {shortAddress(conversation.counterpart)}
                    </span>
                  </div>
                  <time className="shrink-0 text-xs text-zinc-500">
                    {formatDate(lastMessage.timestamp)}
                  </time>
                </div>
                <p className="truncate text-sm text-zinc-600 dark:text-zinc-400">
                  {lastMessage.isMine ? "Toi : " : ""}
                  {preview}
                </p>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
