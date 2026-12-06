"use client";

import Link from "next/link";
import { useState } from "react";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import type { DonationEntry, DonationHistory as History } from "@/lib/fetchDonationHistory";
import { formatTokenAmount } from "@/lib/formatTokenAmount";

const PAGE_SIZE = 10;

type Filter = "all" | "received" | "sent";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "Tous" },
  { value: "received", label: "Reçus" },
  { value: "sent", label: "Envoyés" },
];

function formatDate(timestamp: bigint): string {
  return new Date(Number(timestamp) * 1000).toLocaleString("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function soc(amount: bigint): string {
  return `${formatTokenAmount(amount, 18)} SOC`;
}

// Du point de vue du profil : un don reçu compte pour ce qui est arrivé (net, en vert), un don
// envoyé pour ce qui est sorti du compte (brut, en rouge).
function DonationRow({ entry }: { entry: DonationEntry }) {
  const isReceived = entry.direction === "received";
  const net = entry.amount - entry.fee;
  const who = (
    <Link href={`/u/${entry.counterpartyPseudo}`} className="font-medium hover:underline">
      @{entry.counterpartyPseudo}
    </Link>
  );

  return (
    <li className="flex items-start justify-between gap-3 py-2">
      <div className="flex flex-col">
        <span className="text-sm text-muted">
          {isReceived ? <>Don de {who}</> : <>Don à {who}</>}
        </span>
        <span className="text-xs text-muted">
          {isReceived
            ? `Don de ${soc(entry.amount)}, ${soc(entry.fee)} brûlés`
            : `@${entry.counterpartyPseudo} a reçu ${soc(net)}, ${soc(entry.fee)} brûlés`}{" "}
          · <time>{formatDate(entry.timestamp)}</time>
        </span>
      </div>
      <span
        className={`whitespace-nowrap font-semibold ${
          isReceived ? "text-success" : "text-danger"
        }`}
      >
        {isReceived ? `+${soc(net)}` : `−${soc(entry.amount)}`}
      </span>
    </li>
  );
}

export function DonationHistory({ history }: { history: History }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [visible, setVisible] = useState(PAGE_SIZE);

  if (history.entries.length === 0) {
    return <p className="text-sm text-muted">Aucun don reçu ni envoyé pour l&apos;instant.</p>;
  }

  const filtered = history.entries.filter(
    (entry) => filter === "all" || entry.direction === filter,
  );

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm">
        Reçu : {history.receivedCount} don{history.receivedCount > 1 ? "s" : ""},{" "}
        <span className="font-semibold text-success">
          +{soc(history.receivedNet)}
        </span>
        {" · "}Envoyé : {history.sentCount} don{history.sentCount > 1 ? "s" : ""},{" "}
        <span className="font-semibold text-danger">
          −{soc(history.sentGross)}
        </span>
      </p>
      <div className="flex gap-2" role="group" aria-label="Filtrer les dons">
        {FILTERS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => {
              setFilter(value);
              setVisible(PAGE_SIZE);
            }}
            className={`rounded-full border px-3 py-1 text-sm ${
              filter === value
                ? "border-accent font-semibold text-fg"
                : "border-line text-muted hover:bg-surface-hover"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {filtered.length === 0 ? (
        <p className="text-sm text-muted">
          {filter === "received" ? "Aucun don reçu." : "Aucun don envoyé."}
        </p>
      ) : (
        <>
          <ul className="flex flex-col divide-y divide-line">
            {filtered.slice(0, visible).map((entry) => (
              <DonationRow key={entry.key} entry={entry} />
            ))}
          </ul>
          {/* Tous les dons sont déjà lus : « Voir plus » ne fait qu'en afficher davantage. */}
          {filtered.length > visible ? (
            <LoadMoreButton
              hasNextPage
              isFetchingNextPage={false}
              isFetchNextPageError={false}
              error={null}
              fetchNextPage={() => setVisible((count) => count + PAGE_SIZE)}
            />
          ) : null}
        </>
      )}
      <p className="text-xs text-muted">
        Les dons sont publics, comme tout ce qui est sur la blockchain.
      </p>
    </div>
  );
}
