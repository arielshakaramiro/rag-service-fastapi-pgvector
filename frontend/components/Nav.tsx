"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api, type Health } from "@/lib/api";

const LINKS = [["/", "Overview"], ["/console", "Console"], ["/knowledge", "Knowledge"], ["/analytics", "Analytics"]];

export function modeLabel(h: Health) {
  if (h.llm && h.retrieval === "vector" && h.gate === "rerank") return "Full pipeline";
  if (!h.llm && h.retrieval === "keyword" && h.gate === "keyword") return "Demo mode";
  return "Partial pipeline";
}

export function Nav() {
  const path = usePathname();
  const [health, setHealth] = useState<Health | null>(null);
  useEffect(() => { api<Health>("/health").then(setHealth).catch(() => {}); }, []);

  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 px-5">
        <Link href="/" className="flex items-center gap-2.5 py-4 font-display text-lg font-bold">
          {/* Mark: two scores on either side of the threshold line. */}
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
            <rect x="10" y="1" width="2" height="20" rx="1" fill="#e9f3f1" />
            <circle cx="4" cy="14" r="3.5" fill="#ff7350" />
            <circle cx="18" cy="8" r="3.5" fill="#45d6a0" />
          </svg>
          Emerald RAG
        </Link>
        <nav aria-label="Main" className="order-3 -mx-1 flex w-full gap-1 overflow-x-auto sm:order-none sm:w-auto">
          {LINKS.map(([href, label]) => (
            <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
              className={`border-b-2 px-2.5 py-3.5 text-sm font-medium sm:py-5 ${path === href ? "border-pass text-text" : "border-transparent text-muted hover:text-text"}`}>
              {label}
            </Link>
          ))}
        </nav>
        {health && (
          <p className="ml-auto flex items-center gap-2 py-4 text-sm text-muted">
            <span className={`size-2 rounded-full ${modeLabel(health) === "Full pipeline" ? "bg-pass" : "bg-stop"}`} aria-hidden="true" />
            {modeLabel(health)}
          </p>
        )}
      </div>
    </header>
  );
}
