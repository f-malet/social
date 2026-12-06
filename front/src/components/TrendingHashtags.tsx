"use client";

import Link from "next/link";
import { RefreshErrorNotice } from "@/components/RefreshErrorNotice";
import { useTrendingHashtags } from "@/hooks/useTrendingHashtags";
import { TRENDS_WINDOW_DAYS } from "@/lib/fetchTrendingHashtags";
import { getReadErrorMessage } from "@/lib/getReadErrorMessage";

function TrendingList() {
  const trends = useTrendingHashtags();

  if (trends.isPending) {
    return <p className="text-muted">Chargement des tendances…</p>;
  }

  if (trends.data === undefined) {
    return <p className="text-danger">{getReadErrorMessage(trends.error)}</p>;
  }

  if (trends.data.length === 0) {
    return (
      <p className="text-muted">Aucun hashtag ces {TRENDS_WINDOW_DAYS} derniers jours.</p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <RefreshErrorNotice error={trends.error} />
      <ol className="flex flex-col gap-2">
        {trends.data.map(({ name, count }, index) => (
          <li key={name}>
            <Link
              href={`/tag/${name}`}
              className="flex items-baseline gap-3 rounded-xl border border-line bg-surface p-4 hover:bg-surface-hover"
            >
              <span className="w-5 text-sm text-muted">{index + 1}.</span>
              <span className="font-semibold text-accent">#{name}</span>
              <span className="text-sm text-muted">
                {count.toString()} post{count > 1n ? "s" : ""}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function TrendingHashtags() {
  return (
    <section className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold text-fg">Tendances</h1>
        <p className="text-sm text-muted">
          Les hashtags les plus utilisés ces {TRENDS_WINDOW_DAYS} derniers jours.
        </p>
      </div>
      <TrendingList />
    </section>
  );
}
