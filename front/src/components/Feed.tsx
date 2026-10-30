"use client";

import { FeedItemCard, getFeedItemKey } from "@/components/FeedItemCard";
import { useFeed } from "@/hooks/useFeed";

export function Feed() {
  const feed = useFeed();

  if (feed.isPending) {
    return <p className="text-zinc-500">Chargement des posts…</p>;
  }

  if (feed.isError) {
    return (
      <p className="text-red-600">
        Impossible de lire la blockchain. Le nœud local est-il démarré ?
      </p>
    );
  }

  if (feed.data.length === 0) {
    return <p className="text-zinc-500">Aucun post pour l&apos;instant.</p>;
  }

  return (
    <ul className="flex flex-col gap-3">
      {feed.data.map((item) => (
        <li key={getFeedItemKey(item)}>
          <FeedItemCard item={item} />
        </li>
      ))}
    </ul>
  );
}
