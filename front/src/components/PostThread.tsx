"use client";

import { PostCard } from "@/components/PostCard";
import { RefreshErrorNotice } from "@/components/RefreshErrorNotice";
import { Replies } from "@/components/Replies";
import { usePostThread } from "@/hooks/usePostThread";
import { getReadErrorMessage } from "@/lib/getReadErrorMessage";
import { FeedSkeleton } from "@/components/FeedSkeleton";

function Thread({ id }: { id: bigint }) {
  const thread = usePostThread(id);

  if (thread.isPending) {
    return <FeedSkeleton count={1} />;
  }

  if (thread.data === undefined) {
    return <p className="text-danger">{getReadErrorMessage(thread.error)}</p>;
  }

  if (thread.data === null) {
    return <p className="text-muted">Post introuvable.</p>;
  }

  const root = thread.data;
  if (root.hidden) {
    return <p className="text-muted">Ce post a été masqué.</p>;
  }
  return (
    <div className="flex flex-col gap-4">
      <RefreshErrorNotice error={thread.error} />
      <PostCard post={root} inThread />
      <Replies parentId={root.id} />
    </div>
  );
}

// Page d'un post (lien permanent, via son id #n) : le post et ses réponses toujours dépliées.
export function PostThread({ id }: { id: string }) {
  // Un id d'URL qui n'est pas un entier positif ne mène à aucun post.
  if (!/^\d+$/.test(id)) {
    return <p className="text-muted">Post introuvable.</p>;
  }
  return <Thread id={BigInt(id)} />;
}
