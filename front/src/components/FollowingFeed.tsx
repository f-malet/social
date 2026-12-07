"use client";

import { useAccount } from "wagmi";
import { PostList } from "@/components/PostList";
import { useFollowingFeed } from "@/hooks/useFollowingFeed";

// Le fil Abonnements : les posts et retweets des comptes suivis par le wallet connecté.
export function FollowingFeed() {
  const { address } = useAccount();
  const feed = useFollowingFeed(address);

  if (address === undefined) {
    return <p className="text-muted">Connecte ton wallet pour voir les posts des comptes que tu suis.</p>;
  }

  const followsNobody = feed.data?.pages[0]?.followsNobody ?? false;

  return (
    <PostList
      posts={feed}
      empty={
        followsNobody
          ? "Tu ne suis encore personne. Va sur un profil et clique Suivre."
          : "Les comptes que tu suis n'ont encore rien publié."
      }
    />
  );
}
