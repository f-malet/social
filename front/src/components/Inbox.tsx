"use client";

import { SendMessageForm } from "@/components/SendMessageForm";

export function Inbox() {
  return (
    <div className="flex flex-col gap-6">
      <SendMessageForm />
    </div>
  );
}
