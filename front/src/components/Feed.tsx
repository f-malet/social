"use client";

import { FeedItemCard, getFeedItemKey } from "@/components/FeedItemCard";
import { useFeed } from "@/hooks/useFeed";
import { useMyReposts } from "@/hooks/useMyReposts";
import { useMyVotes } from "@/hooks/useMyVotes";
import { getReadErrorMessage } from "@/lib/getReadErrorMessage";

export function Feed() {
  const feed = useFeed();
  // Sans eux, les boutons de vote et de retweet restent grisés : on dit pourquoi, une seule fois.
  const myVotes = useMyVotes();
  const myReposts = useMyReposts();
  const myActivityError = myVotes.error ?? myReposts.error;

  if (feed.isPending) {
    return <p className="text-zinc-500">Chargement des posts…</p>;
  }

  if (feed.isError) {
    return (
      <p className="text-red-600">{getReadErrorMessage(feed.error)}</p>
    );
  }

  if (feed.data.length === 0) {
    return <p className="text-zinc-500">Aucun post pour l&apos;instant.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      {myActivityError ? (
        <p className="text-red-600">
          Impossible de lire tes votes et retweets. {getReadErrorMessage(myActivityError)}
        </p>
      ) : null}
      <ul className="flex flex-col gap-3">
        {feed.data.map((item) => (
          <li key={getFeedItemKey(item)}>
            <FeedItemCard item={item} />
          </li>
        ))}
      </ul>
    </div>
  );
}
