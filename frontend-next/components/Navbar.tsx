"use client";

import { Suspense, useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { CheckCircle2, ChevronDown, Coffee, Github, LogIn, LogOut, RefreshCw, ShieldAlert, User } from "lucide-react";
import LapausaLogo from "@/components/LapausaLogo";
import { ModeToggle } from "@/components/mode-toggle";
import { useAuth } from "@/components/AuthProvider";

function NavLinksContent() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const onHome = pathname === "/";
  const onEuropeanXI = pathname === "/rankings" && searchParams.get("view") === "xi";
  const onRankings = pathname === "/rankings" && !onEuropeanXI;

  return (
    <>
      <Link href="/" aria-current={onHome ? "page" : undefined}
        className={`hidden rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors sm:inline-block ${onHome ? "bg-accent text-accent-foreground font-semibold" : "text-muted-foreground hover:text-foreground"}`}>
        Matches
      </Link>
      <Link href="/rankings" aria-current={onRankings ? "page" : undefined}
        className={`rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors ${onRankings ? "bg-accent text-accent-foreground font-semibold" : "text-muted-foreground hover:text-foreground"}`}>
        Rankings
      </Link>
      <Link href="/rankings?view=xi" aria-current={onEuropeanXI ? "page" : undefined}
        className={`hidden rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors md:inline-block ${onEuropeanXI ? "bg-accent text-accent-foreground font-semibold" : "text-muted-foreground hover:text-foreground"}`}>
        European XI
      </Link>
    </>
  );
}

export default function Navbar() {
  const pathname = usePathname();
  const onHome = pathname === "/";
  const onRankings = pathname === "/rankings";
  const { user, loading, backendVerified, backendError, openAuthModal, signOut, refreshSession } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [menuOpen]);

  const displayName = user?.name || user?.email || "Account";

  return (
    <nav aria-label="Main navigation" className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-8">
        <Link href="/" className="text-foreground transition-opacity hover:opacity-90">
          <LapausaLogo className="h-7 w-auto sm:h-8" />
        </Link>

        <div className="flex items-center gap-1 sm:gap-2">
          <Suspense
            fallback={
              <>
                <Link href="/" aria-current={onHome ? "page" : undefined}
                  className={`hidden rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors sm:inline-block ${onHome ? "bg-accent text-accent-foreground font-semibold" : "text-muted-foreground hover:text-foreground"}`}>
                  Matches
                </Link>
                <Link href="/rankings" aria-current={onRankings ? "page" : undefined}
                  className={`rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors ${onRankings ? "bg-accent text-accent-foreground font-semibold" : "text-muted-foreground hover:text-foreground"}`}>
                  Rankings
                </Link>
                <Link href="/rankings?view=xi"
                  className="hidden rounded-lg px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground md:inline-block">
                  European XI
                </Link>
              </>
            }
          >
            <NavLinksContent />
          </Suspense>

          <a
            href="https://buymeacoffee.com/mavnish604"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Buy me a coffee"
            title="Buy me a coffee"
            className="hidden h-9 w-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground sm:flex"
          >
            <Coffee className="h-4 w-4" />
          </a>

          <a
            href="https://github.com/mavnish604/EPL_SCORE_PRED"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="View source on GitHub"
            className="hidden h-9 w-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground sm:flex"
          >
            <Github className="h-4 w-4" />
          </a>

          <ModeToggle />

          {loading ? (
            <div className="h-9 w-20 animate-pulse rounded-xl bg-muted/60" aria-hidden="true" />
          ) : user ? (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/15 text-primary">
                  <User className="h-3 w-3" />
                </span>
                <span className="sr-only max-w-[110px] truncate sm:not-sr-only">{displayName}</span>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-border bg-card p-2 shadow-2xl"
                >
                  <div className="border-b border-border/60 px-3 py-2.5">
                    <p className="truncate text-xs font-semibold text-foreground">{displayName}</p>
                    {user.email && user.name && (
                      <p className="truncate text-[11px] text-muted-foreground">{user.email}</p>
                    )}
                    <div className="mt-2 flex items-center gap-1.5 text-[10px]">
                      {backendVerified ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-1.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-3 w-3" />
                          Verified ({user.backendUserId?.slice(0, 8)})
                        </span>
                      ) : (
                        <span
                          title={backendError ?? undefined}
                          className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300"
                        >
                          <ShieldAlert className="h-3 w-3" />
                          {backendError ?? "Session unverified"}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-1 space-y-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={async () => {
                        await refreshSession();
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Refresh session
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={async () => {
                        setMenuOpen(false);
                        await signOut();
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal("signin")}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-bold text-primary-foreground transition-all hover:brightness-110"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Sign in</span>
            </button>
          )}
        </div>
      </div>
    </nav>
  );
}
