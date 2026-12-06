"use client";

import { Rocket } from "lucide-react";
import { PostCard } from "@/components/PostCard";
import { RefreshErrorNotice } from "@/components/RefreshErrorNotice";
import { useActiveBoosts } from "@/hooks/useActiveBoosts";
import { getReadErrorMessage } from "@/lib/getReadErrorMessage";

function formatDate(timestamp: bigint): string {
  return new Date(Number(timestamp) * 1000).toLocaleString("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

// Rien ne s'affiche si aucun tweet n'est en avant. Un tweet mis en avant garde aussi sa place dans le fil.
export function BoostedPosts() {
  const boosts = useActiveBoosts();

  if (boosts.isError && boosts.data === undefined) {
    return (
      <p className="text-danger">
        Impossible de lire les tweets mis en avant. {getReadErrorMessage(boosts.error)}
      </p>
    );
  }

  if (boosts.data === undefined || boosts.data.length === 0) {
    return null;
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-medium uppercase tracking-wide text-muted">Mis en avant</h2>
      <RefreshErrorNotice error={boosts.error} />
      <ul className="flex flex-col gap-3">
        {boosts.data.map(({ post, until }) => (
          <li key={`boost-${post.id}`} className="flex flex-col gap-1">
            <p className="px-4">
              <span className="badge-soc">
                <Rocket className="size-3.5" aria-hidden />
                Mis en avant jusqu&apos;au <time>{formatDate(until)}</time>
              </span>
            </p>
            <PostCard post={post} />
          </li>
        ))}
      </ul>
    </section>
  );
}
