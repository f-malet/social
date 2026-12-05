"use client";

import Link from "next/link";
import { useIsOwner } from "@/hooks/useIsOwner";

// Le lien vers la page d'administration n'apparaît que pour l'owner.
export function AdminLink() {
  const { isOwner } = useIsOwner();
  if (!isOwner) {
    return null;
  }
  return (
    <Link
      href="/admin"
      className="text-sm font-medium text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-50"
    >
      Admin
    </Link>
  );
}
