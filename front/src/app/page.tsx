import { AccountPanel } from "@/components/AccountPanel";
import { AppHeader } from "@/components/AppHeader";
import { BoostedPosts } from "@/components/BoostedPosts";
import { Feed } from "@/components/Feed";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col bg-zinc-50 font-sans dark:bg-black">
      <AppHeader />

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-6">
        <AccountPanel />
        <BoostedPosts />
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500">
            Derniers posts
          </h2>
          <Feed />
        </section>
      </main>
    </div>
  );
}
