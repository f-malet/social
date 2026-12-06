import { getReadErrorMessage } from "@/lib/getReadErrorMessage";

type LoadMoreButtonProps = {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  error: Error | null;
  fetchNextPage: () => void;
};

// Bas d'une liste paginée : « Voir plus » tant qu'il reste des pages, sinon « Tu as tout vu ».
export function LoadMoreButton({
  hasNextPage,
  isFetchingNextPage,
  isFetchNextPageError,
  error,
  fetchNextPage,
}: LoadMoreButtonProps) {
  if (!hasNextPage) {
    return <p className="py-2 text-center text-sm text-muted">Tu as tout vu.</p>;
  }

  return (
    <div className="flex flex-col items-center gap-2 py-2">
      <button
        type="button"
        onClick={fetchNextPage}
        disabled={isFetchingNextPage}
        className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-muted hover:bg-surface-hover disabled:opacity-40"
      >
        {isFetchingNextPage ? "Chargement…" : "Voir plus"}
      </button>
      {isFetchNextPageError ? (
        <p className="text-sm text-danger">{getReadErrorMessage(error)}</p>
      ) : null}
    </div>
  );
}
