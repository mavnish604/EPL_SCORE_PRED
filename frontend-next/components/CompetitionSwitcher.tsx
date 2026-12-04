import { competitions } from "@/lib/competitions";
import type { League } from "@/types/prediction";

export default function CompetitionSwitcher({ league, onChange }: { league: League; onChange: (league: League) => void }) {
  return (
    <div role="group" aria-label="Competition" className="grid grid-cols-3 gap-2 sm:gap-3">
      {(Object.keys(competitions) as League[]).map((key) => {
        const competition = competitions[key];
        const selected = league === key;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(key)}
            className={`competition-button relative flex min-w-0 flex-col items-center gap-2.5 rounded-xl border px-2 py-3.5 text-center transition-colors sm:flex-row sm:gap-4 sm:px-5 sm:py-4 sm:text-left ${
              selected
                ? "border-primary bg-card text-foreground"
                : "border-border bg-card/50 text-muted-foreground hover:border-primary/40 hover:bg-card"
            }`}
          >
            <div className="flex h-9 w-11 shrink-0 items-center justify-center sm:h-11 sm:w-12">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={competition.logo} alt="" className="max-h-full max-w-full object-contain dark:hidden" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={competition.whiteLogo} alt="" className="hidden max-h-full max-w-full object-contain dark:block" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold leading-tight text-foreground sm:text-sm">{competition.name}</p>
              <p className="mt-0.5 hidden text-xs text-muted-foreground sm:block">{competition.region}</p>
            </div>
            {selected && <span aria-hidden="true" className="absolute inset-x-4 -bottom-px h-0.5 bg-primary" />}
          </button>
        );
      })}
    </div>
  );
}
