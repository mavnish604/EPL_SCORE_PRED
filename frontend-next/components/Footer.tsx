"use client";

import { memo } from "react";

export default memo(function Footer() {
  return (
    <footer className="mt-auto w-full border-t border-border py-6">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 text-xs text-muted-foreground sm:px-8">
        <span>lapausa</span>
        <span>
          Portraits by{" "}
          <a className="underline underline-offset-4 hover:text-foreground" href="https://www.footylogos.com/player-pngs">
            FootyLogos
          </a>
        </span>
      </div>
    </footer>
  );
});
