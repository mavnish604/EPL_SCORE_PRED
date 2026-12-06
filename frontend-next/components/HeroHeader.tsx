import Link from "next/link";
import Image from "next/image";

export default function HeroHeader() {
  return (
    <header className="my-6 grid items-stretch border-y border-border md:grid-cols-[1.2fr_0.8fr]">
      <div className="flex flex-col justify-between py-7 pr-0 sm:py-9 md:pr-8">
        <div>
          <h1 className="text-[clamp(2.6rem,6vw,4.75rem)] font-bold uppercase leading-[0.9] tracking-[-0.02em] text-foreground">
            Matchday intelligence
          </h1>
          <p className="mt-4 max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-base">
            Expected goals, projected league tables, and nine-position player rankings across Europe.
          </p>
        </div>
        <div className="mt-6 flex flex-wrap gap-2.5">
          <Link
            href="/rankings?view=xi"
            className="rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90"
          >
            European XI
          </Link>
          <Link
            href="/rankings?view=stats"
            className="rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary"
          >
            Player stats
          </Link>
          <Link
            href="/rankings?view=compare"
            className="rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary"
          >
            Compare players
          </Link>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="relative hidden min-h-[220px] overflow-hidden border-l border-border bg-[#1a1a1a] md:block"
      >
        <div className="absolute inset-4 rounded-sm border border-[#cfa65b]/25">
          <div className="absolute inset-y-0 left-1/2 border-l border-[#cfa65b]/25" />
          <div className="absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#cfa65b]/25" />
          <div className="absolute inset-y-1/4 right-0 w-[18%] border border-r-0 border-[#cfa65b]/25" />
        </div>
        <Image
          src="/players/footylogos/kylian-mbappe.webp"
          alt=""
          width={480}
          height={480}
          sizes="20vw"
          className="absolute bottom-0 right-[36%] h-[92%] w-auto object-contain opacity-85"
        />
        <Image
          src="/players/footylogos/erling-haaland.webp"
          alt=""
          width={480}
          height={480}
          sizes="22vw"
          className="absolute bottom-0 right-2 h-[95%] w-auto max-w-none object-contain"
        />
      </div>
    </header>
  );
}
