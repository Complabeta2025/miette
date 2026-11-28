"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export interface NavItem {
  href: string;
  label: string;
}

/** Liens de navigation avec soulignement de la page active */
export function NavLinks({ items, plain = false, root }: { items: NavItem[]; plain?: boolean; root: string }) {
  const pathname = usePathname();
  return (
    <>
      {items.map((n) => {
        const active = n.href === root ? pathname === root : pathname === n.href || pathname.startsWith(n.href + "/");
        const cls = cn(
          "whitespace-nowrap border-b-[1.5px] pb-2 pt-1 text-[13px] font-medium transition-colors duration-300 sm:text-sm",
          active ? "border-ink text-ink" : "border-transparent text-mute hover:text-ink",
        );
        return plain ? (
          <a key={n.href} href={n.href} className={cls} aria-current={active ? "page" : undefined}>
            {n.label}
          </a>
        ) : (
          <Link key={n.href} href={n.href} className={cls} aria-current={active ? "page" : undefined}>
            {n.label}
          </Link>
        );
      })}
    </>
  );
}
