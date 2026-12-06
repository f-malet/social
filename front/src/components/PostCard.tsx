"use client";

import Link from "next/link";
import { useState } from "react";
import type { FeedPost } from "@/types/FeedPost";
import { BoostButton } from "@/components/BoostButton";
import { HideButton } from "@/components/HideButton";
import { MessageAuthorLink } from "@/components/MessageAuthorLink";
import { PostContent } from "@/components/PostContent";
import { Replies } from "@/components/Replies";
import { RepostButton } from "@/components/RepostButton";
import { VoteButtons } from "@/components/VoteButtons";
import { shortAddress } from "@/lib/shortAddress";

function formatDate(timestamp: bigint): string {
  return new Date(Number(timestamp) * 1000).toLocaleString("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

// inThread : la carte est déjà dans un fil de réponses (sous son parent, ou page /post), donc
// sans bouton 💬 pour ne pas déplier le même fil une seconde fois.
export function PostCard({ post, inThread = false }: { post: FeedPost; inThread?: boolean }) {
  const [showReplies, setShowReplies] = useState(false);
  // Un seul niveau : déplier une réponse montre le fil de son parent.
  const rootId = post.isReply ? post.parentId : post.id;

  // Un post masqué (ou une réponse sous un parent masqué) n'est plus affiché du tout.
  if (post.hidden) {
    return null;
  }

  return (
    <div className="flex flex-col gap-3">
      <article className="rounded-xl border border-line bg-surface p-4">
        <header className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <Link
              href={`/u/${post.pseudo}`}
              className="font-semibold text-fg hover:underline"
            >
              @{post.pseudo}
            </Link>
            <span
              className="font-mono text-xs text-muted"
              title={post.author}
            >
              {shortAddress(post.author)}
            </span>
            <MessageAuthorLink author={post.author} pseudo={post.pseudo} />
          </div>
          <div className="flex items-baseline gap-2 text-xs text-muted">
            <Link href={`/post/${post.id}`} className="hover:underline">
              #{post.id.toString()}
            </Link>
            <time>{formatDate(post.timestamp)}</time>
          </div>
        </header>

        {post.isReply ? (
          <p className="mt-2 text-sm text-muted">
            En réponse à{" "}
            <Link href={`/post/${post.parentId}`} className="font-medium hover:underline">
              @{post.parentPseudo}
            </Link>
          </p>
        ) : null}

        <p className="mt-3 whitespace-pre-wrap break-words text-fg">
          <PostContent content={post.content} />
        </p>

        <footer className="mt-3 flex flex-wrap items-start gap-2">
          <VoteButtons post={post} />
          <RepostButton post={post} />
          {inThread ? null : (
            <button
              type="button"
              onClick={() => setShowReplies((shown) => !shown)}
              aria-expanded={showReplies}
              title={post.isReply ? "Voir la conversation" : "Voir les réponses et répondre"}
              className={`flex items-center gap-1 rounded-lg border px-2 py-1 ${
                showReplies
                  ? "border-accent font-semibold text-fg"
                  : "border-line hover:bg-surface-hover"
              }`}
            >
              💬{post.isReply ? null : <span>{post.nbReplies.toString()}</span>}
            </button>
          )}
          <BoostButton post={post} />
          <HideButton post={post} />
        </footer>
      </article>
      {showReplies ? (
        <Replies parentId={rootId} />
      ) : null}
    </div>
  );
}
