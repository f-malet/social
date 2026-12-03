import Link from "next/link";
import type { FeedPost } from "@/types/FeedPost";
import { BoostButton } from "@/components/BoostButton";
import { MessageAuthorLink } from "@/components/MessageAuthorLink";
import { PostContent } from "@/components/PostContent";
import { RepostButton } from "@/components/RepostButton";
import { VoteButtons } from "@/components/VoteButtons";
import { shortAddress } from "@/lib/shortAddress";

function formatDate(timestamp: bigint): string {
  return new Date(Number(timestamp) * 1000).toLocaleString("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function PostCard({ post }: { post: FeedPost }) {
  return (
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
          <span>#{post.id.toString()}</span>
          <time>{formatDate(post.timestamp)}</time>
        </div>
      </header>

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
        </footer>
      ) : (
        <footer className="mt-3 flex flex-wrap items-start gap-2">
          <VoteButtons post={post} />
          <RepostButton post={post} />
          <BoostButton post={post} />
        </footer>
      )}
    </article>
  );
}
