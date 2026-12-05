import { Suspense } from "react";
import { PostThread } from "@/components/PostThread";

async function PostFromParams({ params }: { params: PageProps<"/post/[id]">["params"] }) {
  const { id } = await params;
  return <PostThread id={id} />;
}

// cacheComponents : params sont des données d'exécution, donc lues sous une frontière Suspense.
export default function PostPage({ params }: PageProps<"/post/[id]">) {
  return (
    <Suspense>
      <PostFromParams params={params} />
    </Suspense>
  );
}
