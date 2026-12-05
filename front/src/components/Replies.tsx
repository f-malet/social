"use client";

import { PostCard } from "@/components/PostCard";
import { ReplyForm } from "@/components/ReplyForm";
import { useReplies } from "@/hooks/useReplies";
import { REPLIES_LIMIT } from "@/lib/fetchReplies";
import { getReadErrorMessage } from "@/lib/getReadErrorMessage";

// Les réponses d'un post autonome, lues à l'ouverture, puis le formulaire pour répondre.
export function Replies({ parentId, total }: { parentId: bigint; total: bigint }) {
  const replies = useReplies(parentId);

  let list;
  if (replies.isPending) {
    list = <p className="text-sm text-zinc-500">Chargement des réponses…</p>;
  } else if (replies.data === undefined) {
    list = <p className="text-sm text-red-600">{getReadErrorMessage(replies.error)}</p>;
  } else if (replies.data.length === 0) {
    list = <p className="text-sm text-zinc-500">Aucune réponse pour l&apos;instant.</p>;
  } else {
    list = (
      <ul className="flex flex-col gap-3">
        {replies.data.map((reply) => (
          <li key={reply.id.toString()}>
            <PostCard post={reply} inThread />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="flex flex-col gap-3 border-l-2 border-zinc-200 pl-4 dark:border-zinc-800">
      {list}
      {total > BigInt(REPLIES_LIMIT) ? (
        <p className="text-sm text-zinc-500">Seules les {REPLIES_LIMIT} premières réponses sont affichées.</p>
      ) : null}
      <ReplyForm parentId={parentId} />
    </div>
  );
}
