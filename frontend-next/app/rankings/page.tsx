import { Suspense } from "react";
import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import RankingsExplorer from "@/components/rankings/RankingsExplorer";

export const metadata: Metadata = {
  title: "Player rankings & stats | lapausa",
  description: "Compare football players by position, inspect the European XI and explore season statistics.",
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
