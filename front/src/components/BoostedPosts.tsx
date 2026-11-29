"use client";

import { PostCard } from "@/components/PostCard";
import { useActiveBoosts } from "@/hooks/useActiveBoosts";

function formatDate(timestamp: bigint): string {
  return new Date(Number(timestamp) * 1000).toLocaleString("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

// Not shown when no tweet is forward. A boosted tweet also keeps its place in the feed.
export function BoostedPosts() {
  const boosts = useActiveBoosts();

  if (!boosts.isSuccess || boosts.data.length === 0) {
    return null;
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500">Mis en avant</h2>
      <ul className="flex flex-col gap-3">
        {boosts.data.map(({ post, until }) => (
          <li key={`boost-${post.id}`} className="flex flex-col gap-1">
            <p className="px-4 text-sm text-zinc-500">
              🚀 Mis en avant jusqu&apos;au <time>{formatDate(until)}</time>
            </p>
            <PostCard post={post} />
          </li>
        ))}
      </ul>
    </section>
  );
}
