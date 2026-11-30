"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BotMessageSquare, Handshake, Inbox } from "lucide-react";

const TABS = [
  { href: "/hamkorlar/bot", label: "Bot", icon: BotMessageSquare },
  { href: "/hamkorlar/royxat", label: "Hamkorlar", icon: Handshake },
  { href: "/hamkorlar/arizalar", label: "Arizalar", icon: Inbox },
];

/** Hamkor bo'limi ichidagi yorliqlar: Bot · Hamkorlar · Arizalar. */
export function HamkorTabs({ newCount = 0 }: { newCount?: number }) {
  const pathname = usePathname();

  return (
    <div
      role="tablist"
      aria-label="Hamkor boʻlimlari"
      className="mt-6 inline-grid w-full grid-cols-3 gap-1 rounded-[12px] border border-line bg-surface-2 p-1 sm:w-auto"
    >
      {TABS.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            role="tab"
            aria-selected={active}
            scroll={false}
            className={`flex min-w-0 items-center justify-center gap-1.5 rounded-[9px] px-2 py-2 text-[12.5px] font-semibold transition-colors sm:gap-2 sm:px-5 sm:text-[13px] ${
              active ? "bg-surface text-ink shadow-yw" : "text-ink-2 hover:text-ink"
            }`}
          >
            <tab.icon className="size-4 shrink-0" strokeWidth={1.9} />
            <span className="truncate">{tab.label}</span>
            {tab.href === "/hamkorlar/arizalar" && newCount > 0 ? (
              <span className="grid min-w-5 place-items-center rounded-full bg-accent px-1.5 text-[11px] font-bold leading-5 text-accent-fg">
                {newCount > 99 ? "99+" : newCount}
              </span>
            ) : null}
          </Link>
        );
      })}
    </div>
  );
}
