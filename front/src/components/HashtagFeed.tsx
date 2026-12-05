"use client";

import { dedupeFeedItems, FeedItemCard, getFeedItemKey } from "@/components/FeedItemCard";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { RefreshErrorNotice } from "@/components/RefreshErrorNotice";
import { useHashtagPosts } from "@/hooks/useHashtagPosts";
import { getReadErrorMessage } from "@/lib/getReadErrorMessage";
import { isValidHashtagName } from "@/lib/hashtags";

function HashtagPosts({ name }: { name: string }) {
  const posts = useHashtagPosts(name);

  if (posts.isPending) {
    return <p className="text-zinc-500">Chargement des posts…</p>;
  }

  if (posts.data === undefined) {
    return <p className="text-red-600">{getReadErrorMessage(posts.error)}</p>;
  }

  const items = dedupeFeedItems(posts.data.pages.flatMap((page) => page.items));

  if (items.length === 0 && !posts.hasNextPage) {
    return <p className="text-zinc-500">Aucun post avec #{name} pour l&apos;instant.</p>;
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
      <h1 className="text-2xl font-semibold text-zinc-950 dark:text-zinc-50">#{name}</h1>
      {isValidHashtagName(name) ? (
        <HashtagPosts name={name} />
      ) : (
        <p className="text-red-600">
          Hashtag invalide : lettres sans accent, chiffres et _ uniquement, avec au moins une lettre.
        </p>
      )}
    </section>
  );
}
