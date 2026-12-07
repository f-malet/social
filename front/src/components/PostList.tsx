"use client";

import type { InfiniteData, UseInfiniteQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { dedupeFeedItems, FeedItemCard, getFeedItemKey } from "@/components/FeedItemCard";
import { FeedSkeleton } from "@/components/FeedSkeleton";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { RefreshErrorNotice } from "@/components/RefreshErrorNotice";
import { getReadErrorMessage } from "@/lib/getReadErrorMessage";
import type { FeedItem } from "@/types/FeedItem";

type PostPagesQuery = UseInfiniteQueryResult<InfiniteData<{ items: FeedItem[] }>>;

// Une liste de posts page par page : chargement, erreur, liste vide et « Voir plus ». Sert aux
// onglets du profil (Posts, Mentions) et au fil Abonnements.
export function PostList({ posts, empty }: { posts: PostPagesQuery; empty: ReactNode }) {
  if (posts.isPending) {
    return <FeedSkeleton />;
  }

  if (posts.data === undefined) {
    return <p className="text-danger">{getReadErrorMessage(posts.error)}</p>;
  }

  const items = dedupeFeedItems(posts.data.pages.flatMap((page) => page.items));

  if (items.length === 0 && !posts.hasNextPage) {
    return <p className="text-muted">{empty}</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <RefreshErrorNotice error={posts.isFetchNextPageError ? null : posts.error} />
      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li key={getFeedItemKey(item)}>
            <FeedItemCard item={item} />
          </li>
        ))}
      </ul>
      <LoadMoreButton
        hasNextPage={posts.hasNextPage}
        isFetchingNextPage={posts.isFetchingNextPage}
        isFetchNextPageError={posts.isFetchNextPageError}
        error={posts.error}
        fetchNextPage={() => posts.fetchNextPage()}
      />
    </div>
  );
}
