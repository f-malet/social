import { MessagingKeysProvider } from "@/components/MessagingKeysProvider";

export default function MessagesLayout({ children }: LayoutProps<"/messages">) {
  return <MessagingKeysProvider>{children}</MessagingKeysProvider>;
}
