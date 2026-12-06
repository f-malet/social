import Link from "next/link";
import { AdminLink } from "@/components/AdminLink";
import { ConnectButton } from "@/components/ConnectButton";
import { MyProfileLink } from "@/components/MyProfileLink";
import { SocBalanceLink } from "@/components/SocBalanceLink";

export function AppHeader() {
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-4 px-4 py-3">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="text-xl font-semibold tracking-tight text-fg"
          >
            Social
          </Link>
          <Link
            href="/trends"
            className="text-sm font-medium text-muted hover:text-fg"
          >
            Tendances
          </Link>
          <Link
            href="/messages"
            className="text-sm font-medium text-muted hover:text-fg"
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
