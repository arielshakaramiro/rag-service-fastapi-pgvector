import type { Metadata } from "next";
import { KnowledgeBase } from "@/components/KnowledgeBase";

export const metadata: Metadata = { title: "Knowledge" };
export default function Page() { return <KnowledgeBase />; }
