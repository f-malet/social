import { Suspense } from "react";
import { HashtagFeed } from "@/components/HashtagFeed";

async function HashtagFromParams({ params }: { params: PageProps<"/tag/[tag]">["params"] }) {
  const { tag } = await params;
  // /tag/Web3 et /tag/web3 mènent au même hashtag, comme dans le contrat.
  return <HashtagFeed name={decodeURIComponent(tag).toLowerCase()} />;
}

// cacheComponents : params sont des données d'exécution, donc lues sous une frontière Suspense.
export default function HashtagPage({ params }: PageProps<"/tag/[tag]">) {
  return (
    <Suspense>
      <HashtagFromParams params={params} />
    </Suspense>
  );
}
