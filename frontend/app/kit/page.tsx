import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { KitShowcase } from "./KitShowcase";

export const metadata: Metadata = {
    title: "Kit — StemHub",
    robots: { index: false },
};

// a page for the team: it lives in the repo but stemhub.fr answers 404
export default function KitPage() {
    if (process.env.NODE_ENV === "production") notFound();
    return <KitShowcase />;
}
