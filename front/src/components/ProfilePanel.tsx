"use client";

import Link from "next/link";
import { isAddressEqual, zeroAddress } from "viem";
import type { Address } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { DonationPanel } from "@/components/DonationPanel";
import { dedupeFeedItems, FeedItemCard, getFeedItemKey } from "@/components/FeedItemCard";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { RefreshErrorNotice } from "@/components/RefreshErrorNotice";
import { socialContract } from "@/config/socialContract";
import { useAuthorPosts } from "@/hooks/useAuthorPosts";
import { PSEUDO_PATTERN } from "@/lib/pseudoRules";
import { shortAddress } from "@/lib/shortAddress";
import { getReadErrorMessage } from "@/lib/getReadErrorMessage";

const PANEL_CLASSES =
  "rounded-xl border border-zinc-200 bg-white p-4 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400";

function AuthorPosts({ author, pseudo }: { author: Address; pseudo: string }) {
  const posts = useAuthorPosts(author, pseudo);

  if (posts.isPending) {
    return <p className="text-zinc-500">Chargement des posts…</p>;
  }

  if (posts.data === undefined) {
    return <p className="text-red-600">{getReadErrorMessage(posts.error)}</p>;
  }

  const items = dedupeFeedItems(posts.data.pages.flatMap((page) => page.items));

  if (items.length === 0 && !posts.hasNextPage) {
    return <p className="text-zinc-500">Aucun post pour l&apos;instant.</p>;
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

function NotFound() {
  return (
    <p className={PANEL_CLASSES}>
      Profil introuvable.{" "}
      <Link href="/" className="font-medium underline">
        Retour à l&apos;accueil
      </Link>
    </p>
  );
}

// Le contrat compare le pseudo de l'URL sans tenir compte de la casse.
export function ProfilePanel({ pseudo }: { pseudo: string }) {
  const { address } = useAccount();
  const isValidPseudo = PSEUDO_PATTERN.test(pseudo);
  const owner = useReadContract({
    ...socialContract,
    functionName: "getAuthorByPseudo",
    args: [pseudo],
    query: { enabled: isValidPseudo },
  });
  const ownerAddress = owner.data && owner.data !== zeroAddress ? owner.data : null;
  const author = useReadContract({
    ...socialContract,
    functionName: "authors",
    args: [ownerAddress ?? zeroAddress],
    query: { enabled: ownerAddress !== null },
  });

  if (!isValidPseudo) {
    return <NotFound />;
  }

  if (owner.isError || author.isError) {
    return (
      <p className={`${PANEL_CLASSES} text-red-600`}>
        {getReadErrorMessage(owner.error ?? author.error)}
      </p>
    );
  }

  if (owner.isPending) {
    return <p className={PANEL_CLASSES}>Chargement du profil…</p>;
  }

  if (!ownerAddress) {
    return <NotFound />;
  }

  if (author.isPending) {
    return <p className={PANEL_CLASSES}>Chargement du profil…</p>;
  }

  const [currentPseudo, , nbPosts] = author.data;
  const isMe = address !== undefined && isAddressEqual(address, ownerAddress);

  return (
    <div className="flex flex-col gap-6">
      <section className={`${PANEL_CLASSES} flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold text-zinc-950 dark:text-zinc-50">
            @{currentPseudo}
          </h1>
          <p className="flex items-baseline gap-2 text-sm text-zinc-500">
            <span className="font-mono" title={ownerAddress}>
              {shortAddress(ownerAddress)}
            </span>
            <span>
              · {nbPosts.toString()} post{nbPosts > 1n ? "s" : ""}
            </span>
          </p>
        </div>
        {address && !isMe ? (
          <Link
            href={`/messages?to=${ownerAddress}`}
            className="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white dark:bg-zinc-50 dark:text-zinc-950"
          >
            Envoyer un message
          </Link>
        ) : null}
      </section>
      <DonationPanel recipient={ownerAddress} pseudo={currentPseudo} isMe={isMe} />
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500">
          Posts et retweets
        </h2>
        <AuthorPosts author={ownerAddress} pseudo={currentPseudo} />
      </section>
    </div>
  );
}
