"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { isAddress } from "viem";
import { ConversationList } from "@/components/ConversationList";
import { ConversationThread } from "@/components/ConversationThread";
import { NewMessageForm } from "@/components/NewMessageForm";

// The URL picks the view: /messages lists the conversations, /messages?to=0x… opens one.
export function Inbox() {
  const to = useSearchParams().get("to");

  if (to !== null) {
    if (!isAddress(to)) {
      return (
        <p className="text-red-600">
          Adresse invalide.{" "}
          <Link href="/messages" className="font-medium underline">
            Retour aux conversations
          </Link>
        </p>
      );
    }
    // The key resets the message being typed when switching conversations.
    return <ConversationThread key={to} counterpart={to} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <NewMessageForm />
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500">
          Conversations
        </h2>
        <ConversationList />
      </section>
    </div>
  );
}
