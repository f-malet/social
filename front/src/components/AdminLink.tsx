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
      className="text-sm font-medium text-muted hover:text-fg"
    >
      Admin
    </Link>
  );
}
