"use client";

import { useContext } from "react";
import { MessagingKeysContext } from "@/contexts/MessagingKeysContext";
import type { MessagingKeysState } from "@/types/MessagingKeysState";

export function useMessagingKeys(): MessagingKeysState {
  const state = useContext(MessagingKeysContext);
  if (!state) {
    throw new Error("useMessagingKeys must be used inside MessagingKeysProvider");
  }
  return state;
}
