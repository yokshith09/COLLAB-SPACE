"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AnimatePresence,
  motion,
  useInView,
  useSpring,
  useTransform,
} from "framer-motion";
import { ArrowUpRight } from "lucide-react";

interface InteractiveMetricsStripProps {
  projectsCount: number;
  usersCount: number;
  teamsCount: number;
}

function LiveCount({ value, suffix = "" }: { value: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const spring = useSpring(0, { mass: 0.75, stiffness: 80, damping: 18 });
  const rounded = useTransform(spring, (v) => Math.round(v));

  useEffect(() => {
    if (inView) spring.set(value);
  }, [inView, value, spring]);

  return (
    <span ref={ref} className="inline-flex items-baseline tabular">
      <motion.span>{rounded}</motion.span>
      {suffix && <span>{suffix}</span>}
    </span>
  );
}

export function InteractiveMetricsStrip({
  projectsCount,
  usersCount,
  teamsCount,
}: InteractiveMetricsStripProps) {
  const [active, setActive] = useState<string>("queue");
  const [day, setDay] = useState<number>(6);

  const displayProjects = projectsCount || 1;
  const displayUsers = usersCount || 2;
  const displayTeams = teamsCount || 1;

  const queueStatus =
    day < 10
      ? { label: "Active & open for review", bar: "bg-[#10b981]", pct: (day / 14) * 100 }
      : day < 14
      ? { label: "Reminder window", bar: "bg-[#f59e0b]", pct: (day / 14) * 100 }
      : { label: "Auto-expired", bar: "bg-[#ef4444]", pct: 100 };

  const items = [
    {
      id: "projects",
      label: "Active projects",
      display: <LiveCount value={displayProjects} suffix={displayProjects >= 10 ? "+" : ""} />,
      detail:
        "Every open listing shows its stack, team seat limit, and owner activity so you only apply to live work.",
      ctaLabel: "Browse projects",
      ctaHref: "/projects",
    },
    {
      id: "builders",
      label: "Builders on board",
      display: <LiveCount value={displayUsers} suffix={displayUsers >= 10 ? "+" : ""} />,
      detail:
        "Discover developers and designers by real skills, finished builds, and endorsements — or invite them directly.",
      ctaLabel: "See builders",
      ctaHref: "/leaderboard",
    },
    {
      id: "teams",
      label: "Teams formed",
      display: <LiveCount value={displayTeams} suffix={displayTeams >= 10 ? "+" : ""} />,
      detail:
        "Accepted teams work inside one private room with chat, shared notes, Kanban tasks, and GitHub commit sync.",
      ctaLabel: "Start a team",
      ctaHref: "/projects/new",
    },
    {
      id: "queue",
      label: "Active queue rule",
      display: <span>14 days</span>,
      detail: "",
      ctaLabel: "How it works",
      ctaHref: "/how-it-works",
    },
  ];

  const current = items.find((i) => i.id === active) ?? items[0];

  return (
    <section className="px-5 py-12 sm:px-7 md:py-16">
      <div className="mx-auto max-w-[1160px] space-y-8">
        {/* Boxless Centered Metrics Row */}
        <div
          className="grid grid-cols-2 border-b border-[#e5e5e0] md:grid-cols-4"
          role="tablist"
          aria-label="Platform highlights"
        >
          {items.map((item) => {
            const isOpen = active === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={isOpen}
                onMouseEnter={() => setActive(item.id)}
                onFocus={() => setActive(item.id)}
                onClick={() => setActive(item.id)}
                className="group relative flex flex-col items-center justify-center px-3 pb-6 pt-3 text-center outline-none"
              >
                <span
                  className={`text-[clamp(2rem,3.4vw,3rem)] font-semibold leading-none tracking-[-0.04em] transition-colors duration-200 tabular ${
                    isOpen ? "text-[#1d4ed8]" : "text-[#111113] group-hover:text-[#1d4ed8]"
                  }`}
                >
                  {item.display}
                </span>
                <span
                  className={`mt-2.5 text-[13px] font-medium transition-colors ${
                    isOpen ? "text-[#111113]" : "text-[#64748b] group-hover:text-[#111113]"
                  }`}
                >
                  {item.label}
                </span>

                {isOpen && (
                  <motion.span
                    layoutId="metricActiveUnderline"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    className="absolute inset-x-4 bottom-[-1px] h-[2px] rounded-full bg-[#1d4ed8]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Open Centered Interactive Detail Area (No Box) */}
        <div className="min-h-[76px] px-2 text-center">
          <AnimatePresence mode="wait">
            <motion.div
              key={current.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22 }}
              className="mx-auto flex max-w-2xl flex-col items-center gap-3.5"
            >
              {current.id === "queue" ? (
                <div className="w-full max-w-md space-y-2.5">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-semibold text-[#111113] tabular">
                      Day {day} of 14
                    </span>
                    <span className="text-[#56565c]">{queueStatus.label}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e5e5e0]">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${queueStatus.bar}`}
                      style={{ width: `${queueStatus.pct}%` }}
                    />
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={14}
                    value={day}
                    onChange={(e) => setDay(Number(e.target.value))}
                    aria-label="Preview application age from day 1 to day 14"
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[#e5e5e0] accent-[#1d4ed8]"
                  />
                </div>
              ) : (
                <p className="text-[15px] leading-relaxed text-[#475569]">
                  {current.detail}
                </p>
              )}

              <Link
                href={current.ctaHref}
                className="inline-flex items-center gap-1 text-[14px] font-semibold text-[#1d4ed8] underline-offset-4 hover:underline"
              >
                {current.ctaLabel}
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
