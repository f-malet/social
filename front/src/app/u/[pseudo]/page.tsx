import { ProfilePanel } from "@/components/ProfilePanel";

export default async function ProfilePage({ params }: PageProps<"/u/[pseudo]">) {
  const { pseudo } = await params;
  return <ProfilePanel pseudo={decodeURIComponent(pseudo)} />;
}
