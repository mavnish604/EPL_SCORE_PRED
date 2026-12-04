"use client";

import { memo } from "react";
import { Coffee } from "lucide-react";

export default memo(function Footer() {
  return (
    <footer className="mt-auto w-full border-t border-border py-6">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 text-xs text-muted-foreground sm:px-8">
        <span>lapausa</span>
        <div className="flex flex-wrap items-center gap-4">
          <a
            href="https://buymeacoffee.com/mavnish604"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 underline underline-offset-4 transition-colors hover:text-foreground"
          >
            <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
            Buy me a coffee
          </a>
          <span>
            Portraits by{" "}
            <a className="underline underline-offset-4 hover:text-foreground" href="https://www.footylogos.com/player-pngs">
              FootyLogos
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
});
