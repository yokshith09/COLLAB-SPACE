"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  motion,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  ArrowRight,
  Check,
  Copy,
  GitMerge,
  MessageSquare,
  Plus,
  Terminal,
  Sparkles,
} from "lucide-react";

interface BuilderNode {
  id: string;
  name: string;
  role: string;
  initials: string;
  badge: string;
  action: string;
  time: string;
  accent: string;
  dotColor: string;
  path: string;
  positionClass: string;
}

const BUILDERS: BuilderNode[] = [
  {
    id: "neha",
    name: "Neha Verma",
    role: "Frontend",
    initials: "NV",
    badge: "UI Commit",
    action: "Pushed responsive route filter bar to main",
    time: "2m ago",
    accent: "bg-[#2563eb]",
    dotColor: "#60a5fa",
    path: "M 185 110 C 310 110, 340 215, 455 215",
    positionClass: "top-[9%] left-[4%] lg:left-[5%]",
  },
  {
    id: "rohan",
    name: "Rohan Mehta",
    role: "Backend",
    initials: "RM",
    badge: "PR #42 Merged",
    action: "Live arrival feed API closed task #a41e8c",
    time: "6m ago",
    accent: "bg-[#10b981]",
    dotColor: "#34d399",
    path: "M 815 110 C 690 110, 660 215, 545 215",
    positionClass: "top-[9%] right-[4%] lg:right-[5%]",
  },
  {
    id: "maya",
    name: "Maya Lin",
    role: "DevOps",
    initials: "ML",
    badge: "Webhook Live",
    action: "GitHub commit sync active on repo/transit",
    time: "14m ago",
    accent: "bg-[#f59e0b]",
    dotColor: "#fbbf24",
    path: "M 185 335 C 310 335, 340 225, 455 225",
    positionClass: "bottom-[10%] left-[4%] lg:left-[5%]",
  },
  {
    id: "david",
    name: "David Park",
    role: "Design",
    initials: "DP",
    badge: "Spec Ready",
    action: "Updated mobile stop-card spacing & copy",
    time: "21m ago",
    accent: "bg-[#a855f7]",
    dotColor: "#c084fc",
    path: "M 815 335 C 690 335, 660 225, 545 225",
    positionClass: "bottom-[10%] right-[4%] lg:right-[5%]",
  },
];

const CURSORS = [
  {
    name: "Neha",
    color: "#3b82f6",
    x: ["24%", "36%", "28%", "24%"],
    y: ["34%", "26%", "46%", "34%"],
    duration: 11,
  },
  {
    name: "Rohan",
    color: "#10b981",
    x: ["72%", "60%", "68%", "72%"],
    y: ["32%", "48%", "36%", "32%"],
    duration: 13,
  },
  {
    name: "Maya",
    color: "#f59e0b",
    x: ["34%", "44%", "30%", "34%"],
    y: ["70%", "62%", "76%", "70%"],
    duration: 15,
  },
];

interface AwardHeroProps {
  projectCount: number;
  builderCount: number;
}

export function AwardHero({ projectCount, builderCount }: AwardHeroProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [selectedId, setSelectedId] = useState<string>("rohan");
  const [seatClaimed, setSeatClaimed] = useState(false);
  const [copied, setCopied] = useState(false);

  // Mouse-reactive 3D camera tilt
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 110, damping: 20 });
  const sy = useSpring(my, { stiffness: 110, damping: 20 });

  const tiltY = useTransform(sx, [-1, 1], [-5.5, 5.5]);
  const tiltX = useTransform(sy, [-1, 1], [4.5, -4.5]);
  const glowX = useTransform(sx, [-1, 1], ["25%", "75%"]);
  const glowY = useTransform(sy, [-1, 1], ["20%", "80%"]);

  // Scroll-driven unfolding angle
  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ["start end", "end start"],
  });
  const scrollTilt = useTransform(scrollYProgress, [0, 0.45, 1], [11, 0, -4]);
  const combinedX = useTransform(() => tiltX.get() + scrollTilt.get());

  const activeBuilder = BUILDERS.find((b) => b.id === selectedId) ?? BUILDERS[0];

  function handleMove(e: React.MouseEvent<HTMLDivElement>) {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    mx.set(((e.clientX - rect.left) / rect.width - 0.5) * 2);
    my.set(((e.clientY - rect.top) / rect.height - 0.5) * 2);
  }

  function handleLeave() {
    mx.set(0);
    my.set(0);
  }

  function handleCopy() {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText("CS-7K4M").catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const ease = [0.16, 1, 0.3, 1] as const;

  return (
    <section className="relative overflow-hidden bg-[#fbfbf9] px-5 pt-14 pb-20 sm:px-7 md:pt-20 md:pb-28">
      <div className="mx-auto max-w-[1380px] space-y-12 md:space-y-16">
        {/* Top Monumental Headline Lockup */}
        <div className="mx-auto max-w-4xl space-y-7 text-center">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease }}
            className="inline-flex items-center gap-2 rounded-full border border-[#e5e5e0] bg-white px-3.5 py-1.5 text-[13px] font-medium text-[#111113]"
          >
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#1d4ed8] opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#1d4ed8]" />
            </span>
            {builderCount || 450}+ builders shipping across {projectCount || 120}+ open projects
          </motion.div>

          <h1 className="text-[clamp(2.35rem,7.2vw,6.4rem)] font-semibold leading-[0.94] tracking-[-0.05em] text-[#111113]">
            <span className="block overflow-hidden pb-[0.04em]">
              <motion.span
                className="block"
                initial={{ y: "105%" }}
                animate={{ y: "0%" }}
                transition={{ duration: 0.85, ease }}
              >
                Find your crew.
              </motion.span>
            </span>
            <span className="block overflow-hidden pb-[0.08em]">
              <motion.span
                className="block text-[#1d4ed8]"
                initial={{ y: "105%" }}
                animate={{ y: "0%" }}
                transition={{ duration: 0.85, delay: 0.09, ease }}
              >
                Build what matters.
              </motion.span>
            </span>
          </h1>

          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.22, ease }}
            className="mx-auto max-w-[52ch] text-[17px] leading-[1.52] text-[#56565c] sm:text-[19px]"
          >
            Post a project, plug teammates in with one invite code, and turn live chat, notes, and GitHub pull requests into shipped builds.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.3, ease }}
            className="flex flex-wrap items-center justify-center gap-3"
          >
            <Link
              href="/projects/new"
              className="group inline-flex h-12 items-center gap-2.5 rounded-[6px] bg-[#111113] px-6 text-[15px] font-medium text-white transition-all hover:bg-[#1d4ed8] active:scale-[0.98]"
            >
              Start a project
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <Link
              href="/projects"
              className="inline-flex h-12 items-center justify-center rounded-[6px] border border-[#d4d4ce] bg-white px-6 text-[15px] font-medium text-[#111113] transition-colors hover:border-[#111113]"
            >
              Explore open projects
            </Link>
          </motion.div>
        </div>

        {/* ===================== AWARD-WINNING 3D SPATIAL MULTIPLAYER STAGE ===================== */}
        <div
          ref={stageRef}
          onMouseMove={handleMove}
          onMouseLeave={handleLeave}
          style={{ perspective: "1600px" }}
          className="relative mx-auto w-full"
        >
          <motion.div
            data-ui
            style={{
              rotateX: combinedX,
              rotateY: tiltY,
              transformStyle: "preserve-3d",
            }}
            initial={{ opacity: 0, y: 28, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.95, delay: 0.25, ease }}
            className="relative min-h-[480px] overflow-hidden rounded-[20px] border border-[#1f2430] bg-[#0a0c10] p-5 text-white shadow-[0_50px_120px_-40px_rgba(15,23,42,0.55)] md:min-h-[540px] md:p-8"
          >
            {/* Dynamic cursor-reactive ambient studio spotlight */}
            <motion.div
              aria-hidden="true"
              className="pointer-events-none absolute h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(59,130,246,0.28)_0%,rgba(29,78,216,0.08)_40%,transparent_72%)] blur-2xl"
              style={{ left: glowX, top: glowY }}
            />

            {/* Precision architectural drafting dot grid */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-40"
              style={{
                backgroundImage:
                  "radial-gradient(rgba(255,255,255,0.16) 1px, transparent 1px)",
                backgroundSize: "28px 28px",
              }}
            />

            {/* Top Studio Window Chrome */}
            <div className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="flex gap-1.5" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#3b82f6]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#10b981]" />
                </div>
                <span className="flex items-center gap-1.5 text-[12px] font-medium text-white/90 sm:text-[13px]">
                  <Terminal className="h-3.5 w-3.5 shrink-0 text-[#60a5fa]" />
                  <span className="truncate">collabspace / campus-transit</span>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex h-8 items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 text-[12px] font-medium text-white transition-colors hover:border-[#60a5fa]/60 hover:bg-white/[0.12]"
                >
                  <code className="tracking-wider">CS-7K4M</code>
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-[#34d399]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-white/70" />
                  )}
                </button>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#10b981]/15 px-3 py-1 text-[12px] font-medium text-[#34d399]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#34d399]" />
                  {seatClaimed ? "5 / 5 Active" : "4 / 5 Active"}
                </span>
              </div>
            </div>

            {/* DESKTOP INTERACTIVE MULTIPLAYER CANVAS */}
            <div className="relative hidden min-h-[420px] w-full md:block">
              {/* Live Animated SVG Signal Cables */}
              <svg
                viewBox="0 0 1000 440"
                className="pointer-events-none absolute inset-0 h-full w-full"
                fill="none"
                aria-hidden="true"
              >
                {BUILDERS.map((b) => {
                  const isFocused = selectedId === b.id;
                  return (
                    <g key={b.id}>
                      {/* Base architectural trace */}
                      <path
                        d={b.path}
                        stroke={isFocused ? b.dotColor : "rgba(255,255,255,0.14)"}
                        strokeWidth={isFocused ? 2.2 : 1.25}
                        className="transition-all duration-300"
                      />
                      {/* Animated signal packet flowing into project hub */}
                      <motion.circle
                        r={isFocused ? 4.5 : 3}
                        fill={b.dotColor}
                        initial={{ offsetDistance: "0%" }}
                        animate={{ offsetDistance: "100%" }}
                        transition={{
                          repeat: Infinity,
                          duration: isFocused ? 2.1 : 3.6,
                          ease: "linear",
                        }}
                        style={{
                          offsetPath: `path("${b.path}")`,
                        }}
                      />
                    </g>
                  );
                })}

                {/* Dynamic 5th cable when user clicks Claim Seat #5 */}
                {seatClaimed && (
                  <g>
                    <motion.path
                      d="M 500 385 L 500 286"
                      stroke="#60a5fa"
                      strokeWidth="2.4"
                      strokeDasharray="6 4"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.65, ease }}
                    />
                    <motion.circle
                      r="4.5"
                      fill="#93c5fd"
                      initial={{ cy: 385 }}
                      animate={{ cy: 286 }}
                      transition={{ repeat: Infinity, duration: 1.6, ease: "linear" }}
                      cx="500"
                    />
                  </g>
                )}
              </svg>

              {/* Live Multiplayer Cursors Gliding Across the Room */}
              {CURSORS.map((cursor) => (
                <motion.div
                  key={cursor.name}
                  aria-hidden="true"
                  className="pointer-events-none absolute z-30 flex items-start gap-1"
                  animate={{ left: cursor.x, top: cursor.y }}
                  transition={{
                    repeat: Infinity,
                    duration: cursor.duration,
                    ease: "easeInOut",
                  }}
                >
                  <svg width="14" height="16" viewBox="0 0 14 16" fill="none">
                    <path
                      d="M1.5 1.5L12.5 6.8L7.2 8.6L5.4 14L1.5 1.5Z"
                      fill={cursor.color}
                      stroke="#ffffff"
                      strokeWidth="1.2"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span
                    className="mt-2 rounded-[4px] px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-sm"
                    style={{ backgroundColor: cursor.color }}
                  >
                    {cursor.name}
                  </span>
                </motion.div>
              ))}

              {/* 4 Corner Interactive Builder Nodes */}
              {BUILDERS.map((b) => {
                const isSelected = selectedId === b.id;
                return (
                  <motion.button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedId(b.id)}
                    onMouseEnter={() => setSelectedId(b.id)}
                    whileHover={{ y: -3, scale: 1.02 }}
                    style={{ transform: "translateZ(26px)" }}
                    className={`absolute z-20 w-[235px] rounded-[14px] border p-4 text-left backdrop-blur-md transition-all duration-300 ${
                      b.positionClass
                    } ${
                      isSelected
                        ? "border-[#60a5fa]/70 bg-[#141925]/95 shadow-[0_20px_50px_-20px_rgba(59,130,246,0.55)]"
                        : "border-white/[0.1] bg-[#10131a]/88 hover:border-white/30"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-bold text-white ${b.accent}`}
                        >
                          {b.initials}
                        </span>
                        <div>
                          <div className="text-[13px] font-semibold text-white">
                            {b.name}
                          </div>
                          <div className="text-[11px] text-white/55">{b.role}</div>
                        </div>
                      </div>
                      <span className="text-[10px] text-white/45">{b.time}</span>
                    </div>

                    <div className="mt-3 flex items-center justify-between rounded-[8px] bg-white/[0.05] px-2.5 py-2 text-[11px]">
                      <span className="font-medium text-white/85">{b.badge}</span>
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: b.dotColor }}
                      />
                    </div>
                  </motion.button>
                );
              })}

              {/* Centerpiece Elevated Project Hub */}
              <motion.div
                style={{ transform: "translateZ(56px)" }}
                className="absolute left-1/2 top-[48%] z-20 w-[300px] -translate-x-1/2 -translate-y-1/2 rounded-[18px] border border-white/[0.18] bg-[#121621] p-5 shadow-[0_32px_80px_-20px_rgba(0,0,0,0.85),0_0_0_1px_rgba(96,165,250,0.2)]"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-[#93c5fd]">
                    <Sparkles className="h-3.5 w-3.5" />
                    Shared Room
                  </span>
                  <span className="text-[11px] text-white/50 tabular">
                    {seatClaimed ? "5 / 5 seats" : "4 / 5 seats"}
                  </span>
                </div>

                <h2 className="mt-2.5 text-[20px] font-semibold tracking-[-0.02em] text-white">
                  Campus Transit
                </h2>

                {/* Live Inspector reflecting hovered/selected builder */}
                <div className="mt-3 rounded-[10px] border border-white/[0.08] bg-[#0a0d14] p-3">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-white">
                      {activeBuilder.name}
                    </span>
                    <span style={{ color: activeBuilder.dotColor }}>
                      {activeBuilder.badge}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-white/70">
                    {activeBuilder.action}
                  </p>
                </div>

                {/* Live Mini Status Bar */}
                <div className="mt-3.5 flex items-center justify-between text-[11px] text-white/60">
                  <span className="inline-flex items-center gap-1">
                    <MessageSquare className="h-3 w-3 text-[#60a5fa]" />
                    24 msgs
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <GitMerge className="h-3 w-3 text-[#34d399]" />
                    12 merged
                  </span>
                  <span className="text-[#34d399] font-medium">On track</span>
                </div>
              </motion.div>

              {/* Interactive 5th Seat Node at Bottom Center */}
              <div className="absolute bottom-2 left-1/2 z-20 -translate-x-1/2">
                <motion.button
                  type="button"
                  onClick={() => setSeatClaimed((c) => !c)}
                  whileTap={{ scale: 0.96 }}
                  className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[13px] font-medium transition-all ${
                    seatClaimed
                      ? "border-[#34d399]/60 bg-[#10b981]/20 text-[#34d399]"
                      : "border-dashed border-[#60a5fa]/70 bg-[#1d4ed8]/20 text-[#bfdbfe] hover:border-solid hover:bg-[#1d4ed8] hover:text-white"
                  }`}
                >
                  {seatClaimed ? (
                    <>
                      <Check className="h-4 w-4" />
                      You joined seat 5 · Team complete
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4" />
                      Claim seat 5 (try live)
                    </>
                  )}
                </motion.button>
              </div>
            </div>

            {/* MOBILE FALLBACK — Clean Stacked Interactive View */}
            <div className="mt-5 space-y-4 md:hidden">
              <div className="rounded-[14px] border border-white/[0.14] bg-[#121621] p-4">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-semibold text-white">Campus Transit</span>
                  <span className="text-[#34d399]">
                    {seatClaimed ? "5 / 5 Active" : "4 / 5 Active"}
                  </span>
                </div>
                <p className="mt-2 text-[13px] text-white/75">
                  <strong>{activeBuilder.name}:</strong> {activeBuilder.action}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2">
                {BUILDERS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedId(b.id)}
                    className={`rounded-[12px] border p-3 text-left transition-colors ${
                      selectedId === b.id
                        ? "border-[#60a5fa] bg-[#161c2c]"
                        : "border-white/[0.08] bg-[#10131a]"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white ${b.accent}`}
                      >
                        {b.initials}
                      </span>
                      <span className="truncate text-[12px] font-medium text-white">
                        {b.role}
                      </span>
                    </div>
                    <div className="mt-2 text-[11px] text-white/60">{b.badge}</div>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setSeatClaimed((c) => !c)}
                className={`flex w-full items-center justify-center gap-2 rounded-full border py-2.5 text-[13px] font-medium ${
                  seatClaimed
                    ? "border-[#34d399]/60 bg-[#10b981]/20 text-[#34d399]"
                    : "border-dashed border-[#60a5fa]/70 bg-[#1d4ed8]/25 text-[#dbeafe]"
                }`}
              >
                {seatClaimed ? (
                  <>
                    <Check className="h-4 w-4" /> Seat 5 claimed
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" /> Claim seat 5
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
