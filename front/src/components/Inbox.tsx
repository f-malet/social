"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { isAddress } from "viem";
import { ConversationList } from "@/components/ConversationList";
import { ConversationThread } from "@/components/ConversationThread";
import { NewMessageForm } from "@/components/NewMessageForm";

// L'URL choisit la vue : /messages liste les conversations, /messages?to=0x… en ouvre une.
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
    // La key réinitialise le message en cours de saisie quand on change de conversation.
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
