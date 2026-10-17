import { Suspense } from "react";
import { ProfilePanel } from "@/components/ProfilePanel";

async function ProfileFromParams({ params }: { params: PageProps<"/u/[pseudo]">["params"] }) {
  const { pseudo } = await params;
  return <ProfilePanel pseudo={decodeURIComponent(pseudo)} />;
}

// cacheComponents: params are runtime data, so they are read under a Suspense boundary.
export default function ProfilePage({ params }: PageProps<"/u/[pseudo]">) {
  return (
    <Suspense>
      <ProfileFromParams params={params} />
    </Suspense>
  );
}
