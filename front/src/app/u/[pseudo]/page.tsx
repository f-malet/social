import { Suspense } from "react";
import { ProfilePanel } from "@/components/ProfilePanel";

async function ProfileFromParams({ params }: { params: PageProps<"/u/[pseudo]">["params"] }) {
  const { pseudo } = await params;
  return <ProfilePanel pseudo={decodeURIComponent(pseudo)} />;
}

// cacheComponents : params sont des données d'exécution, donc lues sous une frontière Suspense.
export default function ProfilePage({ params }: PageProps<"/u/[pseudo]">) {
  return (
    <Suspense>
      <ProfileFromParams params={params} />
    </Suspense>
  );
}
