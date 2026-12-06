import { AccountPanel } from "@/components/AccountPanel";
import { BoostedPosts } from "@/components/BoostedPosts";
import { Feed } from "@/components/Feed";

export default function Home() {
  return (
    <>
      <AccountPanel />
      <BoostedPosts />
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium uppercase tracking-wide text-muted">Derniers posts</h2>
        <Feed />
      </section>
    </>
  );
}
