"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Bell, LogOut, Menu, Users, X } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ThemeToggle } from "@/components/shared/theme-toggle";

interface NavbarUser {
  id?: string;
  name?: string | null;
  image?: string | null;
}

interface NavbarClientProps {
  user: NavbarUser | null;
  signOutAction: () => Promise<void>;
}

const BASE_LINKS = [
  { href: "/projects", label: "Projects" },
  { href: "/communities", label: "Communities" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/about", label: "About" },
  { href: "/leaderboard", label: "Builders" },
  { href: "/blogs", label: "Journal" },
];

export function NavbarClient({ user, signOutAction }: NavbarClientProps) {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinks = user
    ? [...BASE_LINKS, { href: "/dashboard", label: "Dashboard" }]
    : BASE_LINKS;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className="sticky top-0 z-50 w-full px-2 pt-3 sm:px-6">
      <div
        className={`mx-auto flex h-[56px] max-w-[1380px] items-center justify-between gap-2 rounded-full border px-2.5 transition-all duration-300 sm:h-[58px] sm:gap-3 sm:px-4 ${
          scrolled
            ? "border-[#dcdcd6] bg-white/95 shadow-[0_10px_32px_-16px_rgba(15,23,42,0.18)] backdrop-blur-md"
            : "border-[#e5e5e0] bg-white/88 shadow-[0_2px_14px_-8px_rgba(15,23,42,0.08)] backdrop-blur-md"
        }`}
      >
        {/* Left: Brand Lockup */}
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="flex shrink-0 items-center gap-1.5 pl-0.5 text-[14px] font-semibold tracking-[-0.025em] text-[#111113] sm:gap-2.5 sm:pl-1 sm:text-[15px]"
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#1d4ed8] text-[12px] font-bold text-white">
            C
          </span>
          <span className="flex items-center gap-1.5">
            CollabSpace
          </span>
        </Link>

        {/* Center: Segmented Pill Navigation (Spaces by Geek Room inspired) */}
        <nav
          className="hidden items-center gap-0.5 rounded-full border border-[#ebebe6] bg-[#f4f4f0] p-1 lg:flex"
          aria-label="Main navigation"
        >
          {navLinks.map((link) => {
            const isActive =
              pathname === link.href ||
              (link.href !== "/" && pathname.startsWith(`${link.href}/`));
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`relative rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                  isActive
                    ? "text-[#111113]"
                    : "text-[#56565c] hover:text-[#111113]"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="navActivePill"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-white shadow-[0_1px_3px_rgba(15,23,42,0.1)]"
                  />
                )}
                <span className="relative z-10">{link.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Right: Actions */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <ThemeToggle />
          {user ? (
            <>
              <Link
                href="/notifications"
                aria-label="Notifications"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#56565c] transition-colors hover:bg-[#f4f4f0] hover:text-[#111113] sm:h-9 sm:w-9"
              >
                <Bell className="h-4 w-4" />
              </Link>
              <Link
                href="/projects?status=OPEN"
                className="hidden h-9 items-center gap-1.5 rounded-full border border-[#e5e5e0] bg-white px-3.5 text-[13px] font-medium text-[#111113] transition-colors hover:border-[#1d4ed8]/45 hover:bg-[#eff6ff] hover:text-[#1d4ed8] sm:inline-flex"
              >
                <Users className="h-3.5 w-3.5" />
                Join a team
              </Link>
              <Link
                href="/projects/new"
                className="hidden h-9 items-center gap-1 rounded-full bg-[#111113] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#1d4ed8] sm:inline-flex"
              >
                New project
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
              <Link href={`/profile/${user.id}`} aria-label="Profile">
                <Avatar className="h-8 w-8 border border-[#e5e5e0] transition-colors hover:border-[#1d4ed8]">
                  <AvatarImage src={user.image || ""} alt={user.name || "Profile"} />
                  <AvatarFallback className="bg-[#dbeafe] text-xs font-semibold text-[#1e3a8a]">
                    {user.name?.[0] || "U"}
                  </AvatarFallback>
                </Avatar>
              </Link>
              <form action={signOutAction} className="hidden sm:block">
                <button
                  type="submit"
                  aria-label="Sign out"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#56565c] transition-colors hover:bg-[#f4f4f0] hover:text-[#111113]"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </form>
            </>
          ) : (
            <>
              <Link
                href="/sign-in"
                className="hidden h-9 items-center justify-center rounded-full px-4 text-[13px] font-medium text-[#3f3f46] transition-colors hover:bg-[#f4f4f0] hover:text-[#111113] sm:inline-flex"
              >
                Sign in
              </Link>
              <Link
                href="/projects/new"
                className="group inline-flex h-8 items-center gap-1 rounded-full bg-[#111113] pl-3 pr-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#1d4ed8] active:scale-[0.98] sm:h-9 sm:gap-1.5 sm:pl-4 sm:pr-2 sm:text-[13px]"
              >
                <span className="min-[410px]:hidden">Start</span>
                <span className="hidden min-[410px]:inline">Start a project</span>
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/15 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 sm:h-6 sm:w-6">
                  <ArrowUpRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                </span>
              </Link>
            </>
          )}

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#e5e5e0] bg-[#f4f4f0] text-[#111113] sm:h-9 sm:w-9 lg:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto mt-2 max-w-[1380px] overflow-hidden rounded-2xl border border-[#e5e5e0] bg-white p-3 shadow-[0_20px_50px_-20px_rgba(15,23,42,0.22)] lg:hidden"
          >
            <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
              {navLinks.map((link) => {
                const isActive =
                  pathname === link.href ||
                  (link.href !== "/" && pathname.startsWith(`${link.href}/`));
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className={`rounded-xl px-4 py-2.5 text-[14px] font-medium transition-colors ${
                      isActive
                        ? "bg-[#eff6ff] text-[#1d4ed8]"
                        : "text-[#3f3f46] hover:bg-[#f4f4f0] hover:text-[#111113]"
                    }`}
                  >
                    {link.label}
                  </Link>
                );
              })}

              <div className="mt-2 flex flex-col gap-2 border-t border-[#efefe9] pt-3 sm:flex-row">
                {user ? (
                  <>
                    <Link
                      href="/projects?status=OPEN"
                      onClick={() => setMobileOpen(false)}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full border border-[#e5e5e0] bg-white text-[13px] font-medium text-[#111113]"
                    >
                      <Users className="h-3.5 w-3.5" />
                      Join a team
                    </Link>
                    <Link
                      href="/projects/new"
                      onClick={() => setMobileOpen(false)}
                      className="inline-flex h-10 flex-1 items-center justify-center rounded-full bg-[#111113] text-[13px] font-medium text-white"
                    >
                      New project
                    </Link>
                    <form action={signOutAction} className="flex-1">
                      <button
                        type="submit"
                        className="inline-flex h-10 w-full items-center justify-center rounded-full bg-[#f4f4f0] text-[13px] font-medium text-[#111113]"
                      >
                        Sign out
                      </button>
                    </form>
                  </>
                ) : (
                  <>
                    <Link
                      href="/sign-in"
                      onClick={() => setMobileOpen(false)}
                      className="inline-flex h-10 flex-1 items-center justify-center rounded-full bg-[#f4f4f0] text-[13px] font-medium text-[#111113]"
                    >
                      Sign in
                    </Link>
                    <Link
                      href="/projects/new"
                      onClick={() => setMobileOpen(false)}
                      className="inline-flex h-10 flex-1 items-center justify-center rounded-full bg-[#1d4ed8] text-[13px] font-medium text-white"
                    >
                      Start a project
                    </Link>
                  </>
                )}
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
