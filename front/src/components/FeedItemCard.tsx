import Link from "next/link";
import { PostCard } from "@/components/PostCard";
import type { FeedItem } from "@/types/FeedItem";

export function getFeedItemKey(item: FeedItem): string {
  if (item.kind === "post") {
    return `post-${item.post.id}`;
  }
  return `repost-${item.post.id}-${item.reposter}`;
}

export function FeedItemCard({ item }: { item: FeedItem }) {
  if (item.kind === "post") {
    return <PostCard post={item.post} />;
  }

  return (
    <div className="flex flex-col gap-1">
      <p className="px-4 text-sm text-zinc-500">
        🔁{" "}
        <Link href={`/u/${item.reposterPseudo}`} className="font-medium hover:underline">
          @{item.reposterPseudo}
        </Link>{" "}
        a retweeté
      </p>
      <PostCard post={item.post} />
    </div>
  );
}
