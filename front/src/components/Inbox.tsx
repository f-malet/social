"use client";

import { Suspense } from "react";
import { ConversationList } from "@/components/ConversationList";
import { SendMessageForm } from "@/components/SendMessageForm";

export function Inbox() {
  return (
    <div className="flex flex-col gap-6">
      {/* SendMessageForm reads ?to= with useSearchParams, which needs a Suspense boundary. */}
      <Suspense>
        <SendMessageForm />
      </Suspense>
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500">
          Conversations
        </h2>
        <ConversationList />
      </section>
    </div>
  );
}
