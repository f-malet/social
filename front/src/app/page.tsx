import { AccountPanel } from "@/components/AccountPanel";
import { BoostedPosts } from "@/components/BoostedPosts";
import { HomeFeed } from "@/components/HomeFeed";

export default function Home() {
  return (
    <>
      <AccountPanel />
      <BoostedPosts />
      <HomeFeed />
    </>
  );
}
