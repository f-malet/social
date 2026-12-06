// Silhouettes de posts affichées pendant le chargement d'une liste, à la place d'un simple texte.
export function FeedSkeleton({ count = 3 }: { count?: number }) {
  return (
    <ul className="flex flex-col gap-3" aria-busy="true" aria-label="Chargement des posts">
      {Array.from({ length: count }, (_, index) => (
        <li key={index} className="panel flex gap-3">
          <span className="skeleton size-11 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2 py-1">
            <span className="skeleton h-3 w-1/3" />
            <span className="skeleton h-3 w-full" />
            <span className="skeleton h-3 w-2/3" />
          </div>
        </li>
      ))}
    </ul>
  );
}
