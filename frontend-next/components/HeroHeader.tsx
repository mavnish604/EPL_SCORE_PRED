import Link from "next/link";
import Image from "next/image";

export default function HeroHeader() {
  return (
    <header className="winter-hero my-6 overflow-hidden rounded-3xl border border-border text-white shadow-lg">
      <div className="relative z-10 p-5 sm:p-8 md:w-[56%] lg:p-10">
        <h1 className="text-[clamp(1.75rem,8.6vw,3.5rem)] md:text-[min(5vw,3.85rem)] font-bold uppercase leading-[.94] tracking-[-.03em]">
          Matchday<br />intelligence
        </h1>
        <p className="mt-4 max-w-md text-sm leading-relaxed text-sky-100 sm:text-base">
          Expected goals, projected league tables, and nine-position player rankings across Europe.
        </p>
        <div className="mt-6 flex flex-wrap gap-2 text-xs font-bold sm:text-sm">
          <Link href="/rankings?view=xi" className="rounded-lg bg-[#bc233e] px-3 py-2.5 shadow-sm hover:bg-[#a11d34] sm:px-4">
            European XI
          </Link>
          <Link href="/rankings?view=stats" className="rounded-lg border border-white/25 bg-white/10 px-3 py-2.5 hover:bg-white/20 sm:px-4">
            Player stats
          </Link>
          <Link href="/rankings?view=compare" className="rounded-lg border border-white/25 bg-white/10 px-3 py-2.5 hover:bg-white/20 sm:px-4">
            Compare players
          </Link>
        </div>
      </div>
      <div className="winter-stadium" aria-hidden="true">
        {["kylian-mbappe", "lamine-yamal"].map((player) => (
          <Image key={player} alt="" src={`/players/footylogos/${player}.webp`}
            width={480} height={480} sizes="(max-width: 767px) 100vw, 480px" loading="eager" />
        ))}
      </div>
    </header>
  );
}
