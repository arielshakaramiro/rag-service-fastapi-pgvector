import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/schibsted-grotesk";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Nav } from "@/components/Nav";

export const metadata: Metadata = {
  title: { default: "Emerald RAG: answers only when the documents support it", template: "%s | Emerald RAG" },
  description: "Customer service RAG with FastAPI, pgvector, reranking and guardrails, with every retrieval score visible.",
};
export const viewport: Viewport = { themeColor: "#07181c" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 btn btn-primary">Skip to content</a>
        <Nav />
        <main id="main" className="mx-auto w-full max-w-6xl px-5 pb-20">{children}</main>
        <footer className="border-t border-line">
          <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-3 px-5 py-6 text-sm text-muted">
            <p>Emerald is a fictional company. Its products and prices are made up.</p>
            <p className="flex gap-5">
              <a className="hover:text-text" href="https://github.com/arielshakaramiro/rag-service-fastapi-pgvector">Source on GitHub</a>
              <a className="hover:text-text" href="/api/docs">API reference</a>
              <span>Built by Muhammad Ariel Shakaramiro</span>
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
