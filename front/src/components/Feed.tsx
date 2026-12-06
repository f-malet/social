"use client";

import { dedupeFeedItems, FeedItemCard, getFeedItemKey } from "@/components/FeedItemCard";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { RefreshErrorNotice } from "@/components/RefreshErrorNotice";
import { useFeed } from "@/hooks/useFeed";
import { useMyReposts } from "@/hooks/useMyReposts";
import { useMyVotes } from "@/hooks/useMyVotes";
import { getReadErrorMessage } from "@/lib/getReadErrorMessage";
import { FeedSkeleton } from "@/components/FeedSkeleton";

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
    return <FeedSkeleton />;
  }

  // Sans données du tout, l'erreur prend la place du fil ; sinon on garde les posts déjà lus.
  if (feed.data === undefined) {
    return <p className="text-danger">{getReadErrorMessage(feed.error)}</p>;
  }

  const items = dedupeFeedItems(feed.data.pages.flatMap((page) => page.items));

  if (items.length === 0 && !feed.hasNextPage) {
    return <p className="text-muted">Aucun post pour l&apos;instant.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <RefreshErrorNotice error={feed.isFetchNextPageError ? null : feed.error} />
      {myActivityError ? (
        <p className="text-danger">
          Impossible de lire tes votes et retweets. {getReadErrorMessage(myActivityError)}
        </p>
      ) : null}
      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li key={getFeedItemKey(item)}>
            <FeedItemCard item={item} />
          </li>
        ))}
      </ul>
      <LoadMoreButton
        hasNextPage={feed.hasNextPage}
        isFetchingNextPage={feed.isFetchingNextPage}
        isFetchNextPageError={feed.isFetchNextPageError}
        error={feed.error}
        fetchNextPage={() => feed.fetchNextPage()}
      />
    </div>
  );
}
