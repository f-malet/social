import { Repeat2 } from "lucide-react";
import Link from "next/link";
import { PostCard } from "@/components/PostCard";
import type { FeedItem } from "@/types/FeedItem";

function formatDate(timestamp: bigint): string {
  return new Date(Number(timestamp) * 1000).toLocaleString("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function getFeedItemKey(item: FeedItem): string {
  if (item.kind === "post") {
    return `post-${item.post.id}`;
  }
  return `repost-${item.post.id}-${item.reposter}`;
}

// Les pages d'une liste mises bout à bout. Si la liste a bougé entre deux lectures, une entrée
// peut se retrouver sur deux pages : on ne la montre qu'une fois.
export function dedupeFeedItems(items: FeedItem[]): FeedItem[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = getFeedItemKey(item);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

export function FeedItemCard({ item }: { item: FeedItem }) {
  if (item.kind === "post") {
    return <PostCard post={item.post} />;
  }

  return (
    <div className="flex flex-col gap-1">
      <p className="post-context">
        <Repeat2 className="size-4" aria-hidden />
        <Link href={`/u/${item.reposterPseudo}`} className="font-medium hover:underline">
          @{item.reposterPseudo}
        </Link>{" "}
        a retweeté · <time>{formatDate(item.timestamp)}</time>
      </p>
      <PostCard post={item.post} />
    </div>
  );
}
