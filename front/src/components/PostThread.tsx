"use client";

import { PostCard } from "@/components/PostCard";
import { RefreshErrorNotice } from "@/components/RefreshErrorNotice";
import { Replies } from "@/components/Replies";
import { usePostThread } from "@/hooks/usePostThread";
import { getReadErrorMessage } from "@/lib/getReadErrorMessage";

function Thread({ id }: { id: bigint }) {
  const thread = usePostThread(id);

  if (thread.isPending) {
    return <p className="text-zinc-500">Chargement du post…</p>;
  }

  if (thread.data === undefined) {
    return <p className="text-red-600">{getReadErrorMessage(thread.error)}</p>;
  }

  if (thread.data === null) {
    return <p className="text-zinc-500">Post introuvable.</p>;
  }

  const root = thread.data;
  return (
    <div className="flex flex-col gap-4">
      <RefreshErrorNotice error={thread.error} />
      <PostCard post={root} inThread />
      {root.hidden ? null : <Replies parentId={root.id} total={root.nbReplies} />}
    </div>
  );
}

// Page d'un post (lien permanent, via son id #n) : le post et ses réponses toujours dépliées.
export function PostThread({ id }: { id: string }) {
  // Un id d'URL qui n'est pas un entier positif ne mène à aucun post.
  if (!/^\d+$/.test(id)) {
    return <p className="text-zinc-500">Post introuvable.</p>;
  }
  return <Thread id={BigInt(id)} />;
}
