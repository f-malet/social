"use client";

import { Mail } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { ReactNode } from "react";
import { isAddressEqual, zeroAddress } from "viem";
import type { Address } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { Avatar } from "@/components/Avatar";
import { AvatarEditor } from "@/components/AvatarEditor";
import { DonationPanel } from "@/components/DonationPanel";
import { FollowButton } from "@/components/FollowButton";
import { dedupeFeedItems, FeedItemCard, getFeedItemKey } from "@/components/FeedItemCard";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { RefreshErrorNotice } from "@/components/RefreshErrorNotice";
import { followsContract } from "@/config/followsContract";
import { socialContract } from "@/config/socialContract";
import { useAuthorPosts } from "@/hooks/useAuthorPosts";
import { useMentionPosts } from "@/hooks/useMentionPosts";
import { PSEUDO_PATTERN } from "@/lib/pseudoRules";
import { shortAddress } from "@/lib/shortAddress";
import { getReadErrorMessage } from "@/lib/getReadErrorMessage";
import { FeedSkeleton } from "@/components/FeedSkeleton";

type FeedQuery = ReturnType<typeof useAuthorPosts> | ReturnType<typeof useMentionPosts>;

// Le rendu commun aux onglets Posts et Mentions : chargement, erreur, liste et « Voir plus ».
function PostList({ posts, emptyText }: { posts: FeedQuery; emptyText: string }) {
  if (posts.isPending) {
    return <FeedSkeleton />;
  }

  if (posts.data === undefined) {
    return <p className="text-danger">{getReadErrorMessage(posts.error)}</p>;
  }

  const items = dedupeFeedItems(posts.data.pages.flatMap((page) => page.items));

  if (items.length === 0 && !posts.hasNextPage) {
    return <p className="text-muted">{emptyText}</p>;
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

function AuthorPosts({ author, pseudo }: { author: Address; pseudo: string }) {
  const posts = useAuthorPosts(author, pseudo);
  return <PostList posts={posts} emptyText="Aucun post pour l'instant." />;
}

function MentionPosts({ user, pseudo }: { user: Address; pseudo: string }) {
  const posts = useMentionPosts(user);
  return <PostList posts={posts} emptyText={`Personne n'a encore mentionné @${pseudo}.`} />;
}

type Tab = "posts" | "mentions";

function TabButton({
  isActive,
  onClick,
  children,
}: {
  isActive: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" role="tab" aria-selected={isActive} onClick={onClick} className="tab">
      {children}
    </button>
  );
}

// Un compteur d'abonnés ou d'abonnements ; un tiret tant qu'il n'est pas lu.
function FollowCount({
  count,
  singular,
  plural,
}: {
  count: bigint | undefined;
  singular: string;
  plural: string;
}) {
  return (
    <span>
      <span className="font-semibold text-fg">{count === undefined ? "–" : count.toString()}</span>{" "}
      {count !== undefined && count > 1n ? plural : singular}
    </span>
  );
}

function NotFound() {
  return (
    <p className="panel">
      Profil introuvable.{" "}
      <Link href="/" className="link">
        Retour à l&apos;accueil
      </Link>
    </p>
  );
}

// Le contrat compare le pseudo de l'URL sans tenir compte de la casse.
export function ProfilePanel({ pseudo }: { pseudo: string }) {
  const { address } = useAccount();
  const [tab, setTab] = useState<Tab>("posts");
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
  const followersCount = useReadContract({
    ...followsContract,
    functionName: "followersCount",
    args: [ownerAddress ?? zeroAddress],
    query: { enabled: ownerAddress !== null },
  });
  const followingCount = useReadContract({
    ...followsContract,
    functionName: "followingCount",
    args: [ownerAddress ?? zeroAddress],
    query: { enabled: ownerAddress !== null },
  });

  if (!isValidPseudo) {
    return <NotFound />;
  }

  if (owner.isError || author.isError) {
    return <p className="panel text-danger">{getReadErrorMessage(owner.error ?? author.error)}</p>;
  }

  if (owner.isPending) {
    return <p className="panel">Chargement du profil…</p>;
  }

  if (!ownerAddress) {
    return <NotFound />;
  }

  if (author.isPending) {
    return <p className="panel">Chargement du profil…</p>;
  }

  const [currentPseudo, , nbPosts] = author.data;
  const isMe = address !== undefined && isAddressEqual(address, ownerAddress);

  return (
    <div className="flex flex-col gap-6">
      <section className="profile-header">
        <div className="profile-banner" />
        <div className="flex flex-wrap items-end justify-between gap-3 px-4 pb-4">
          <div className="-mt-12 flex flex-col gap-3">
            <span className="w-fit rounded-full ring-4 ring-surface">
              <Avatar address={ownerAddress} pseudo={currentPseudo} size="lg" />
            </span>
            <div className="flex flex-col gap-1">
              <h1 className="text-2xl font-bold text-fg">@{currentPseudo}</h1>
              <p className="flex items-baseline gap-2 text-sm text-muted">
                <span className="font-mono" title={ownerAddress}>
                  {shortAddress(ownerAddress)}
                </span>
                <span>
                  · <span className="font-semibold text-fg">{nbPosts.toString()}</span> post
                  {nbPosts > 1n ? "s" : ""}
                </span>
              </p>
              <p className="flex gap-4 text-sm text-muted">
                <FollowCount count={followersCount.data} singular="abonné" plural="abonnés" />
                <FollowCount count={followingCount.data} singular="abonnement" plural="abonnements" />
              </p>
            </div>
          </div>
          {address && !isMe ? (
            <div className="flex items-start gap-2">
              <FollowButton user={ownerAddress} />
              <Link
                href={`/messages?to=${ownerAddress}`}
                className="btn-secondary flex items-center gap-2"
              >
                <Mail className="size-4" aria-hidden />
                Message
              </Link>
            </div>
          ) : null}
          {isMe ? <AvatarEditor address={ownerAddress} /> : null}
        </div>
      </section>
      <DonationPanel recipient={ownerAddress} pseudo={currentPseudo} isMe={isMe} />
      <section className="flex flex-col gap-3">
        <div role="tablist" className="flex border-b border-line">
          <TabButton isActive={tab === "posts"} onClick={() => setTab("posts")}>
            Posts et retweets
          </TabButton>
          <TabButton isActive={tab === "mentions"} onClick={() => setTab("mentions")}>
            Mentions
          </TabButton>
        </div>
        {tab === "posts" ? (
          <AuthorPosts author={ownerAddress} pseudo={currentPseudo} />
        ) : (
          <MentionPosts user={ownerAddress} pseudo={currentPseudo} />
        )}
      </section>
    </div>
  );
}
