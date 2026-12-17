"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({ href, children }: { href: Route; children: React.ReactNode }) {
  return (
    <Link href={href} aria-current={usePathname() === href ? "page" : undefined}>
      {children}
    </Link>
  );
}
