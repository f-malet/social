import { CircleCheck } from "lucide-react";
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
    return (
      <p className="list-end">
        <CircleCheck className="size-4 text-accent" aria-hidden />
        Tu as tout vu
      </p>
    );
  }

  return (
    <div className="flex flex-col items-center gap-2 py-2">
      <button
        type="button"
        onClick={fetchNextPage}
        disabled={isFetchingNextPage}
        className="btn-secondary px-4 font-medium"
      >
        {isFetchingNextPage ? "Chargement…" : "Voir plus"}
      </button>
      {isFetchNextPageError ? (
        <p className="text-sm text-danger">{getReadErrorMessage(error)}</p>
      ) : null}
    </div>
  );
}
