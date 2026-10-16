import { createContext } from "react";
import type { MessagingKeysState } from "@/types/MessagingKeysState";

export const MessagingKeysContext = createContext<MessagingKeysState | null>(null);
