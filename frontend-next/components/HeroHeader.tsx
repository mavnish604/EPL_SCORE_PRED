import Link from "next/link";
import Image from "next/image";

export default function HeroHeader() {
  return (
    <header className="relative my-6 isolate overflow-hidden rounded-3xl border border-border bg-[#18271f] dark:bg-[#152a36] px-6 py-8 text-[#f1f4e9] sm:px-10 sm:py-12">
      <div className="relative z-10 max-w-[59%]">
        <h1 className="text-[clamp(2rem,6vw,4.75rem)] font-semibold leading-none tracking-[-0.065em]">Match centre<span className="text-[#c1ed83] dark:text-primary">.</span></h1>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/rankings?view=xi" className="rounded-full bg-[#c1ed83] dark:bg-primary px-4 py-2 text-sm font-bold text-[#182313]">European XI</Link>
          <Link href="/rankings?view=stats" className="rounded-full border border-white/35 bg-black/10 dark:bg-[#152a36] px-4 py-2 text-sm font-semibold">Player stats</Link>
          <Link href="/rankings?view=compare" className="rounded-full border border-white/35 bg-black/10 dark:bg-[#152a36] px-4 py-2 text-sm font-semibold">Compare players</Link>
        </div>
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-[39%] bg-[radial-gradient(ellipse_at_bottom,#536b45,transparent_74%)]">
        <Image src="/players/footylogos/kylian-mbappe.webp" alt="" width={480} height={480} sizes="24vw" className="absolute bottom-0 right-[33%] hidden h-[95%] w-auto object-contain opacity-75 sm:block" />
        <Image src="/players/footylogos/erling-haaland.webp" alt="" width={480} height={480} sizes="26vw" className="absolute bottom-0 right-0 h-[96%] w-auto max-w-none object-contain" />
      </div>
    </header>
  );
}
