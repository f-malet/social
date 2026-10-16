import { AppHeader } from "@/components/AppHeader";
import { MessagingKeysProvider } from "@/components/MessagingKeysProvider";

export default function MessagesLayout({ children }: LayoutProps<"/messages">) {
  return (
    <div className="flex flex-1 flex-col bg-zinc-50 font-sans dark:bg-black">
      <AppHeader />
      <MessagingKeysProvider>
        <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-6">
          {children}
        </main>
      </MessagingKeysProvider>
    </div>
  );
}
