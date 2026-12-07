"use client";

import { useState } from "react";
import { Feed } from "@/components/Feed";
import { FollowingFeed } from "@/components/FollowingFeed";

type Tab = "all" | "following";

// Le fil de l'accueil : Tous (chronologique, le même pour tout le monde) ou Abonnements.
export function HomeFeed() {
  const [tab, setTab] = useState<Tab>("all");

  return (
    <section className="flex flex-col gap-3">
      <div role="tablist" className="flex border-b border-line">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "all"}
          onClick={() => setTab("all")}
          className="tab"
        >
          Tous
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "following"}
          onClick={() => setTab("following")}
          className="tab"
        >
          Abonnements
        </button>
      </div>
      {tab === "all" ? <Feed /> : <FollowingFeed />}
    </section>
  );
}
