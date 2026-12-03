"use client";

import { FeedItemCard, getFeedItemKey } from "@/components/FeedItemCard";
import { RefreshErrorNotice } from "@/components/RefreshErrorNotice";
import { useFeed } from "@/hooks/useFeed";
import { useMyReposts } from "@/hooks/useMyReposts";
import { useMyVotes } from "@/hooks/useMyVotes";
import { getReadErrorMessage } from "@/lib/getReadErrorMessage";

export function Feed() {
  const feed = useFeed();
  // Sans eux, les boutons de vote et de retweet restent grisés : on dit pourquoi, une seule fois.
  const myVotes = useMyVotes();
  const myReposts = useMyReposts();
  // Une relecture ratée garde les votes déjà lus : on ne signale que ce qui manque vraiment.
  const myActivityError =
    (myVotes.data === undefined ? myVotes.error : null) ??
    (myReposts.data === undefined ? myReposts.error : null);

  if (feed.isPending) {
    return <p className="text-zinc-500">Chargement des posts…</p>;
  }

  // Sans données du tout, l'erreur prend la place du fil ; sinon on garde les posts déjà lus.
  if (feed.data === undefined) {
    return <p className="text-red-600">{getReadErrorMessage(feed.error)}</p>;
  }

  if (feed.data.length === 0) {
    return <p className="text-zinc-500">Aucun post pour l&apos;instant.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <RefreshErrorNotice error={feed.error} />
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
