"use client";

import { FeedItemCard, getFeedItemKey } from "@/components/FeedItemCard";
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

  if (posts.data.items.length === 0) {
    return <p className="text-zinc-500">Aucun post avec #{name} pour l&apos;instant.</p>;
  }

  const total = Number(posts.data.total);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-zinc-500">
        {total} post{total > 1 ? "s" : ""}
        {total > posts.data.items.length ? `, les ${posts.data.items.length} plus récents` : ""}
      </p>
      <RefreshErrorNotice error={posts.error} />
      <ul className="flex flex-col gap-3">
        {posts.data.items.map((item) => (
          <li key={getFeedItemKey(item)}>
            <FeedItemCard item={item} />
          </li>
        ))}
      </ul>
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
