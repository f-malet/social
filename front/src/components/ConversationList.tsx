"use client";

import { useConversations } from "@/hooks/useConversations";
import { shortAddress } from "@/lib/shortAddress";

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

  if (conversations.isError) {
    return (
      <p className="text-red-600">
        Impossible de lire tes messages. Le nœud local est-il démarré ?
      </p>
    );
  }

  if (conversations.data.length === 0) {
    return <p className="text-zinc-500">Aucun message pour l&apos;instant.</p>;
  }

  return (
    <ul className="flex flex-col gap-4">
      {conversations.data.map((conversation) => (
        <li
          key={conversation.counterpart}
          className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <header className="flex items-baseline gap-2">
            <span className="font-semibold text-zinc-950 dark:text-zinc-50">
              {conversation.pseudo ? `@${conversation.pseudo}` : "Inconnu"}
            </span>
            <span className="font-mono text-xs text-zinc-500" title={conversation.counterpart}>
              {shortAddress(conversation.counterpart)}
            </span>
          </header>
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
        </li>
      ))}
    </ul>
  );
}
