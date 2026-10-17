import { AppHeader } from "@/components/AppHeader";

export default function ProfileLayout({ children }: LayoutProps<"/u/[pseudo]">) {
  return (
    <div className="flex flex-1 flex-col bg-zinc-50 font-sans dark:bg-black">
      <AppHeader />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-6">
        {children}
      </main>
    </div>
  );
}
