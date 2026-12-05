import { Suspense } from "react";
import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import RankingsExplorer from "@/components/rankings/RankingsExplorer";
import { OG_IMAGE, SITE_NAME, SITE_URL } from "@/lib/site";

const rankingsTitle = "Player Rankings, European XI & Stats";
const rankingsDescription =
  "Compare European football players across nine positions, explore the European XI, and inspect per-90 season statistics on lapausa.";

export const metadata: Metadata = {
  title: rankingsTitle,
  description: rankingsDescription,
  alternates: {
    canonical: "/rankings",
  },
  openGraph: {
    title: `${rankingsTitle} | ${SITE_NAME}`,
    description: rankingsDescription,
    url: `${SITE_URL}/rankings`,
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: `${rankingsTitle} | ${SITE_NAME}`,
    description: rankingsDescription,
    images: [OG_IMAGE],
  },
};

export default function RankingsPage() {
  return (
    <div className="grid-bg min-h-screen bg-background">
      <a href="#rankings" className="sr-only focus:not-sr-only">Skip to player rankings</a>
      <Navbar />
      <main id="rankings" className="mx-auto w-full max-w-6xl px-4 pb-8 sm:px-8">
        <Suspense fallback={<p className="py-12" role="status">Loading player rankings…</p>}>
          <RankingsExplorer />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
