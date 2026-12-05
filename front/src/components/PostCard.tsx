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

  return (
    <div className="flex flex-col gap-3">
      <article className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <header className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <Link
              href={`/u/${post.pseudo}`}
              className="font-semibold text-zinc-950 hover:underline dark:text-zinc-50"
            >
              @{post.pseudo}
            </Link>
            <span
              className="font-mono text-xs text-zinc-500"
              title={post.author}
            >
              {shortAddress(post.author)}
            </span>
            <MessageAuthorLink author={post.author} pseudo={post.pseudo} />
          </div>
          <div className="flex items-baseline gap-2 text-xs text-zinc-500">
            <Link href={`/post/${post.id}`} className="hover:underline">
              #{post.id.toString()}
            </Link>
            <time>{formatDate(post.timestamp)}</time>
          </div>
        </header>

        {post.isReply ? (
          <p className="mt-2 text-sm text-zinc-500">
            En réponse à{" "}
            <Link href={`/post/${post.parentId}`} className="font-medium hover:underline">
              @{post.parentPseudo}
            </Link>
          </p>
        ) : null}

        {post.hidden ? (
          <p className="mt-3 text-sm italic text-zinc-500">
            Ce post a été masqué.
          </p>
        ) : (
          <p className="mt-3 whitespace-pre-wrap break-words text-zinc-800 dark:text-zinc-200">
            <PostContent content={post.content} />
          </p>
        )}

        {post.hidden ? (
          <footer className="mt-3 flex gap-4 text-sm text-zinc-500">
            <span>👍 {post.nbLikes.toString()}</span>
            <span>👎 {post.nbDislikes.toString()}</span>
            <span>🔁 {post.nbReposts.toString()}</span>
            {post.isReply ? null : <span>💬 {post.nbReplies.toString()}</span>}
          </footer>
        ) : (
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
                    ? "border-zinc-950 font-semibold text-zinc-950 dark:border-zinc-50 dark:text-zinc-50"
                    : "border-zinc-200 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                }`}
              >
                💬{post.isReply ? null : <span>{post.nbReplies.toString()}</span>}
              </button>
            )}
            <BoostButton post={post} />
            <HideButton post={post} />
          </footer>
        )}
      </article>
      {showReplies && !post.hidden ? (
        <Replies parentId={rootId} total={post.isReply ? 0n : post.nbReplies} />
      ) : null}
    </div>
  );
}
