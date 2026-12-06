"use client";

import { dedupeFeedItems, FeedItemCard, getFeedItemKey } from "@/components/FeedItemCard";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { RefreshErrorNotice } from "@/components/RefreshErrorNotice";
import { useHashtagPosts } from "@/hooks/useHashtagPosts";
import { getReadErrorMessage } from "@/lib/getReadErrorMessage";
import { isValidHashtagName } from "@/lib/tags";
import { FeedSkeleton } from "@/components/FeedSkeleton";

function HashtagPosts({ name }: { name: string }) {
  const posts = useHashtagPosts(name);

  if (posts.isPending) {
    return <FeedSkeleton />;
  }

  if (posts.data === undefined) {
    return <p className="text-danger">{getReadErrorMessage(posts.error)}</p>;
  }

  const items = dedupeFeedItems(posts.data.pages.flatMap((page) => page.items));

  if (items.length === 0 && !posts.hasNextPage) {
    return <p className="text-muted">Aucun post avec #{name} pour l&apos;instant.</p>;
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

export function HashtagFeed({ name }: { name: string }) {
  return (
    <section className="flex flex-col gap-4">
      <h1 className="page-title">#{name}</h1>
      {isValidHashtagName(name) ? (
        <HashtagPosts name={name} />
      ) : (
        <p className="text-danger">
          Hashtag invalide : lettres sans accent, chiffres et _ uniquement, avec au moins une lettre.
        </p>
      )}
    </section>
  );
}
