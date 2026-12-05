import Link from "next/link";
import { AdminLink } from "@/components/AdminLink";
import { ConnectButton } from "@/components/ConnectButton";
import { MyProfileLink } from "@/components/MyProfileLink";
import { SocBalanceLink } from "@/components/SocBalanceLink";

export function AppHeader() {
  return (
    <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-4 px-4 py-3">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50"
          >
            Social
          </Link>
          <Link
            href="/trends"
            className="text-sm font-medium text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-50"
          >
            Tendances
          </Link>
          <Link
            href="/messages"
            className="text-sm font-medium text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-50"
          >
            Messages
          </Link>
          <MyProfileLink />
          <SocBalanceLink />
          <AdminLink />
        </div>
        <ConnectButton />
      </div>
    </header>
  );
}
