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
    return <p className="py-2 text-center text-sm text-zinc-500">Tu as tout vu.</p>;
  }

  return (
    <div className="flex flex-col items-center gap-2 py-2">
      <button
        type="button"
        onClick={fetchNextPage}
        disabled={isFetchingNextPage}
        className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
      >
        {isFetchingNextPage ? "Chargement…" : "Voir plus"}
      </button>
      {isFetchNextPageError ? (
        <p className="text-sm text-red-600">{getReadErrorMessage(error)}</p>
      ) : null}
    </div>
  );
}
