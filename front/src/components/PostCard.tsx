"use client";

import { MessageCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { FeedPost } from "@/types/FeedPost";
import { Avatar } from "@/components/Avatar";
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
// boosted : fond teinté de la couleur SOC, pour la section « Mis en avant ».
export function PostCard({
  post,
  inThread = false,
  boosted = false,
}: {
  post: FeedPost;
  inThread?: boolean;
  boosted?: boolean;
}) {
  const [showReplies, setShowReplies] = useState(false);
  // Un seul niveau : déplier une réponse montre le fil de son parent.
  const rootId = post.isReply ? post.parentId : post.id;

  // Un post masqué (ou une réponse sous un parent masqué) n'est plus affiché du tout.
  if (post.hidden) {
    return null;
  }

  return (
    <div className="flex flex-col gap-3">
      <article className={`panel flex gap-3 text-fg ${boosted ? "panel-boosted" : ""}`}>
        <Link href={`/u/${post.pseudo}`} className="shrink-0" tabIndex={-1}>
          <Avatar address={post.author} pseudo={post.pseudo} />
        </Link>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex flex-wrap items-baseline gap-x-2">
            <Link href={`/u/${post.pseudo}`} className="font-semibold hover:underline">
              @{post.pseudo}
            </Link>
            <span className="font-mono text-xs text-muted" title={post.author}>
              {shortAddress(post.author)}
            </span>
            <span className="text-xs text-muted">·</span>
            <Link href={`/post/${post.id}`} className="text-xs text-muted hover:underline">
              <time>{formatDate(post.timestamp)}</time>
            </Link>
            <span className="ml-auto flex items-center gap-1">
              <Link href={`/post/${post.id}`} className="text-xs text-muted hover:underline">
                #{post.id.toString()}
              </Link>
              <MessageAuthorLink author={post.author} pseudo={post.pseudo} />
            </span>
          </header>

          {post.isReply ? (
            <p className="text-sm text-muted">
              En réponse à{" "}
              <Link href={`/post/${post.parentId}`} className="link">
                @{post.parentPseudo}
              </Link>
            </p>
          ) : null}

          <p className="mt-1 whitespace-pre-wrap break-words">
            <PostContent content={post.content} />
          </p>

          <footer className="-ml-2 mt-2 flex flex-wrap items-start gap-1">
            <VoteButtons post={post} />
            <RepostButton post={post} />
            {inThread ? null : (
              <button
                type="button"
                onClick={() => setShowReplies((shown) => !shown)}
                aria-expanded={showReplies}
                title={post.isReply ? "Voir la conversation" : "Voir les réponses et répondre"}
                className="action action-reply"
              >
                <MessageCircle className="size-4" aria-hidden />
                {post.isReply ? null : <span>{post.nbReplies.toString()}</span>}
              </button>
            )}
            <BoostButton post={post} />
            <HideButton post={post} />
          </footer>
        </div>
      </article>
      {showReplies ? (
        <Replies parentId={rootId} />
      ) : null}
    </div>
  );
}
