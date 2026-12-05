"use client";

import { LoadMoreButton } from "@/components/LoadMoreButton";
import { PostCard } from "@/components/PostCard";
import { ReplyForm } from "@/components/ReplyForm";
import { useReplies } from "@/hooks/useReplies";
import { getReadErrorMessage } from "@/lib/getReadErrorMessage";

// Les réponses d'un post autonome, lues à l'ouverture, puis le formulaire pour répondre.
export function Replies({ parentId }: { parentId: bigint }) {
  const replies = useReplies(parentId);
  // Une réponse à cheval sur deux pages n'est montrée qu'une fois.
  const shown = (replies.data?.pages ?? [])
    .flatMap((page) => page.replies)
    .filter((reply, index, all) => all.findIndex((other) => other.id === reply.id) === index);

  let list;
  if (replies.isPending) {
    list = <p className="text-sm text-zinc-500">Chargement des réponses…</p>;
  } else if (replies.data === undefined) {
    list = <p className="text-sm text-red-600">{getReadErrorMessage(replies.error)}</p>;
  } else if (shown.length === 0 && !replies.hasNextPage) {
    list = <p className="text-sm text-zinc-500">Aucune réponse pour l&apos;instant.</p>;
  } else {
    list = (
      <ul className="flex flex-col gap-3">
        {shown.map((reply) => (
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
      {/* Pas de « Tu as tout vu » ici : le formulaire de réponse suit directement. */}
      {replies.hasNextPage ? (
        <LoadMoreButton
          hasNextPage
          isFetchingNextPage={replies.isFetchingNextPage}
          isFetchNextPageError={replies.isFetchNextPageError}
          error={replies.error}
          fetchNextPage={() => replies.fetchNextPage()}
        />
      ) : null}
      <ReplyForm parentId={parentId} />
    </div>
  );
}
