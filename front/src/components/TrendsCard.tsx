"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTrendingHashtags } from "@/hooks/useTrendingHashtags";
import { TRENDS_WINDOW_DAYS } from "@/lib/fetchTrendingHashtags";

const MAX_TRENDS = 5;

// Version courte des tendances, pour la colonne de droite.
export function TrendsCard() {
  const pathname = usePathname();
  // Sur /trends, la page montre déjà la liste complète.
  return pathname === "/trends" ? null : <TrendsSummary />;
}

function TrendsSummary() {
  const trends = useTrendingHashtags();

  return (
    <section className="panel flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-fg">Tendances</h2>
      {trends.data === undefined ? (
        <p className="text-sm">
          {trends.isPending ? "Chargement…" : "Tendances indisponibles pour le moment."}
        </p>
      ) : trends.data.length === 0 ? (
        <p className="text-sm">Aucun hashtag ces {TRENDS_WINDOW_DAYS} derniers jours.</p>
      ) : (
        <ol className="flex flex-col">
          {trends.data.slice(0, MAX_TRENDS).map(({ name, count }) => (
            <li key={name}>
              <Link
                href={`/tag/${name}`}
                className="-mx-2 flex flex-col rounded-lg px-2 py-1.5 hover:bg-surface-hover"
              >
                <span className="font-semibold text-accent">#{name}</span>
                <span className="text-xs">
                  {count.toString()} post{count > 1n ? "s" : ""}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
      <Link href="/trends" className="link text-sm">
        Voir toutes les tendances
      </Link>
    </section>
  );
}
