"use client";

import { ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { motion, MotionValue, useScroll, useTransform } from "framer-motion";
import {
  Check,
  Copy,
  FileText,
  GitMerge,
  Kanban,
  MessageSquare,
  Send,
  Ticket,
  Users,
} from "lucide-react";

type RoomSectionId = "invite" | "chat" | "notes" | "tasks";

interface ChatMessage {
  id: string;
  sender: string;
  initials: string;
  avatarBg: string;
  time: string;
  text: string;
  own?: boolean;
}

interface TaskItem {
  id: string;
  code: string;
  title: string;
  owner: string;
  initials: string;
  status: "To do" | "In progress" | "Done";
}

const MEMBERS = [
  {
    name: "Neha Verma",
    initials: "NV",
    avatarBg: "bg-[#1d4ed8] text-white",
    role: "Frontend lead",
    skills: ["Next.js", "Tailwind"],
    state: "Online",
  },
  {
    name: "Rohan Mehta",
    initials: "RM",
    avatarBg: "bg-[#0f172a] text-white",
    role: "Backend engineer",
    skills: ["Node.js", "MongoDB"],
    state: "Online",
  },
  {
    name: "Maya Lin",
    initials: "ML",
    avatarBg: "bg-[#059669] text-white",
    role: "GitHub sync",
    skills: ["Actions", "Webhooks"],
    state: "Away",
  },
  {
    name: "David Park",
    initials: "DP",
    avatarBg: "bg-[#7c3aed] text-white",
    role: "Product design",
    skills: ["Figma", "Copy"],
    state: "Online",
  },
];

const NAV_ITEMS: { id: RoomSectionId; label: string; icon: typeof Users }[] = [
  { id: "invite", label: "Invite & team", icon: Users },
  { id: "chat", label: "Chat", icon: MessageSquare },
  { id: "notes", label: "Notes", icon: FileText },
  { id: "tasks", label: "Tasks", icon: Kanban },
];

const ease = [0.16, 1, 0.3, 1] as const;

function subscribeDesktop(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(min-width: 768px)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getDesktopSnapshot() {
  if (typeof window === "undefined") return true;
  return window.matchMedia("(min-width: 768px)").matches;
}

interface StackCardProps {
  id: string;
  index: number;
  total: number;
  progress: MotionValue<number>;
  isDesktop: boolean;
  children: ReactNode;
}

function StackCard({ id, index, total, progress, isDesktop, children }: StackCardProps) {
  const start = index / total;
  const end = Math.min(1, (index + 1.2) / total);
  const targetScale = 1 - (total - 1 - index) * 0.045;
  const scale = useTransform(progress, [start, end], [1, targetScale]);
  const brightness = useTransform(progress, [start, end], [1, 0.88]);
  const filter = useTransform(brightness, (b) => `brightness(${b})`);

  return (
    <div
      id={id}
      className={isDesktop ? "sticky scroll-mt-32" : "relative scroll-mt-32"}
      style={
        isDesktop
          ? {
              top: `${132 + index * 14}px`,
              zIndex: index + 10,
            }
          : undefined
      }
    >
      <motion.div
        style={
          isDesktop
            ? {
                scale,
                filter,
                transformOrigin: "top center",
              }
            : undefined
        }
        className="rounded-[20px] border border-[#e2e8f0] bg-[#f4f6fa] p-1.5 shadow-[0_24px_70px_-28px_rgba(15,23,42,0.28)] sm:rounded-[24px] sm:p-2.5"
      >
        {children}
      </motion.div>
    </div>
  );
}

export function LiveRoomArtifact() {
  const stackRef = useRef<HTMLDivElement>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const isDesktop = useSyncExternalStore(
    subscribeDesktop,
    getDesktopSnapshot,
    () => true
  );

  const { scrollYProgress } = useScroll({
    target: stackRef,
    offset: ["start start", "end end"],
  });

  useEffect(() => {
    return scrollYProgress.on("change", (v) => {
      const idx = Math.min(
        NAV_ITEMS.length - 1,
        Math.max(0, Math.floor(v * NAV_ITEMS.length))
      );
      setActiveIdx(idx);
    });
  }, [scrollYProgress]);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "m1",
      sender: "Neha Verma",
      initials: "NV",
      avatarBg: "bg-[#1d4ed8] text-white",
      time: "10:14 AM",
      text: "Route filter UI is pushed. Anyone free to wire the schedule endpoint tonight?",
    },
    {
      id: "m2",
      sender: "Rohan Mehta",
      initials: "RM",
      avatarBg: "bg-[#0f172a] text-white",
      time: "10:16 AM",
      text: "I will take it and reference task #a41e8c in the PR so the board updates automatically.",
    },
  ]);
  const [draft, setDraft] = useState("");

  const [checks, setChecks] = useState([
    { id: "c1", label: "Finalize stop names for North Campus loop", done: true },
    { id: "c2", label: "Add push alert permission prompt", done: true },
    { id: "c3", label: "Record 60-second demo video for Friday", done: false },
    { id: "c4", label: "Verify webhook secret on production deploy", done: false },
  ]);

  const [tasks, setTasks] = useState<TaskItem[]>([
    { id: "t1", code: "#a41e8c", title: "Connect live shuttle arrival API", owner: "Rohan", initials: "RM", status: "In progress" },
    { id: "t2", code: "#b92f10", title: "Finish route search filters", owner: "Neha", initials: "NV", status: "Done" },
    { id: "t3", code: "#c08d44", title: "Write onboarding empty states", owner: "David", initials: "DP", status: "To do" },
    { id: "t4", code: "#d37a21", title: "Set up GitHub push webhook", owner: "Maya", initials: "ML", status: "To do" },
  ]);

  function scrollToCard(idx: number) {
    setActiveIdx(idx);
    if (!isDesktop) {
      const targetEl = document.getElementById(`room-card-${NAV_ITEMS[idx].id}`);
      targetEl?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    const el = stackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const top = rect.top + window.scrollY;
    const scrollable = Math.max(0, el.offsetHeight - window.innerHeight * 0.65);
    const targetY = top - 110 + (scrollable * idx) / (NAV_ITEMS.length - 1);
    window.scrollTo({ top: targetY, behavior: "smooth" });
  }

  function copyCode() {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText("CS-7K4M").catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    setMessages((prev) => [
      ...prev,
      {
        id: String(Date.now()),
        sender: "You",
        initials: "YO",
        avatarBg: "bg-[#1d4ed8] text-white",
        time: "Just now",
        text: draft.trim(),
        own: true,
      },
    ]);
    setDraft("");
  }

  function cycleTask(id: string) {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const next: TaskItem["status"] =
          t.status === "To do" ? "In progress" : t.status === "In progress" ? "Done" : "To do";
        return { ...t, status: next };
      })
    );
  }

  const doneChecks = checks.filter((c) => c.done).length;
  const checksPct = Math.round((doneChecks / checks.length) * 100);

  return (
    <div data-ui className="relative">
      {/* Sticky Quick-Jump Pill Tracker */}
      <div className="sticky top-[74px] z-40 mb-6 flex justify-center md:mb-8">
        <div className="flex max-w-full flex-nowrap items-center gap-0.5 overflow-x-auto rounded-full border border-[#e5e7eb] bg-white/95 p-1 shadow-[0_8px_28px_-14px_rgba(15,23,42,0.22)] backdrop-blur-md [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {NAV_ITEMS.map((item, idx) => {
            const Icon = item.icon;
            const active = activeIdx === idx;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToCard(idx)}
                className={`relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors sm:px-3.5 sm:text-[13px] ${
                  active ? "text-white" : "text-[#64748b] hover:text-[#0f172a]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="roomStackActivePill"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-[#0f172a]"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Stacked Scroll Runway — desktop stacks cards; mobile renders natural vertical flow */}
      <div ref={stackRef} className="relative space-y-5 pb-6 md:space-y-[32vh] md:pb-16">
        {/* CARD 1: INVITE & TEAM */}
        <StackCard id="room-card-invite" index={0} total={4} progress={scrollYProgress} isDesktop={isDesktop}>
          <div className="overflow-hidden rounded-[18px] border border-[#e5e7eb] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#edf0f4] bg-[#fafbfc] px-5 py-3.5">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#ef4444]/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#f59e0b]/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#10b981]/80" />
                </div>
                <span className="text-[13px] font-semibold text-[#0f172a]">
                  01 &middot; Invite &amp; team &middot; Campus Transit Tracker
                </span>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ecfdf5] px-2.5 py-0.5 text-[12px] font-medium text-[#047857]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#10b981]" />
                4 / 5 filled
              </span>
            </div>

            <div className="grid min-h-[320px] items-stretch gap-5 p-4 sm:gap-7 sm:p-8 md:min-h-[360px] lg:grid-cols-12">
              <div className="flex flex-col justify-between overflow-hidden rounded-[16px] bg-[#0f172a] p-4 text-white sm:p-6 lg:col-span-5">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-[#bfdbfe]">
                      <Ticket className="h-3.5 w-3.5" />
                      Private invite pass
                    </span>
                    <span className="text-[12px] text-white/60">1 seat left</span>
                  </div>
                  <p className="text-[14px] leading-relaxed text-[#cbd5e1]">
                    Share this code to bring a teammate directly into your private room — no scattered links or email chains.
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-between gap-2 rounded-[12px] border border-white/15 bg-white/[0.06] px-3 py-3 sm:gap-3 sm:px-4 sm:py-3.5">
                  <code className="min-w-0 text-[18px] font-semibold tracking-[0.08em] text-white tabular sm:text-[26px] sm:tracking-[0.14em]">
                    CS-7K4M
                  </code>
                  <button
                    type="button"
                    onClick={copyCode}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[8px] bg-[#2563eb] px-3 text-[12px] font-medium text-white transition-all hover:bg-[#3b82f6] active:scale-[0.97] sm:px-3.5 sm:text-[13px]"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>

                <div className="mt-5 space-y-2">
                  <div className="flex items-center justify-between text-[12px] text-[#94a3b8]">
                    <span>Room capacity</span>
                    <span className="font-medium text-white tabular">4 of 5 filled</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                    <div className="h-full w-4/5 rounded-full bg-[#38bdf8]" />
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-between space-y-3 lg:col-span-7">
                <div className="flex items-center justify-between">
                  <h3 className="text-[14px] font-semibold text-[#0f172a]">
                    Active team members
                  </h3>
                  <span className="text-[12px] text-[#64748b]">3 online now</span>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  {MEMBERS.map((m) => (
                    <div
                      key={m.name}
                      className="rounded-[14px] border border-[#e5e7eb] bg-[#fafbfc] p-4 transition-all hover:border-[#2563eb]/45 hover:bg-white"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[12px] font-bold ${m.avatarBg}`}
                        >
                          {m.initials}
                          <span
                            className={`absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-white ${
                              m.state === "Online" ? "bg-[#10b981]" : "bg-[#cbd5e1]"
                            }`}
                          />
                        </span>
                        <div>
                          <div className="text-[14px] font-semibold text-[#0f172a]">{m.name}</div>
                          <div className="text-[12px] text-[#64748b]">{m.role}</div>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {m.skills.map((s) => (
                          <span
                            key={s}
                            className="rounded-md border border-[#e2e8f0] bg-white px-2 py-0.5 text-[11px] font-medium text-[#334155]"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </StackCard>

        {/* CARD 2: TEAM CHAT */}
        <StackCard id="room-card-chat" index={1} total={4} progress={scrollYProgress} isDesktop={isDesktop}>
          <div className="overflow-hidden rounded-[18px] border border-[#e5e7eb] bg-white">
            <div className="flex items-center justify-between border-b border-[#edf0f4] bg-[#fafbfc] px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <MessageSquare className="h-4 w-4 text-[#1d4ed8]" />
                <span className="text-[13px] font-semibold text-[#0f172a]">
                  02 &middot; Live team chat
                </span>
              </div>
              <span className="text-[12px] text-[#64748b]">Try sending a message</span>
            </div>

            <div className="flex min-h-[320px] flex-col justify-between gap-6 p-4 sm:p-8 md:min-h-[360px]">
              <div className="space-y-4">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex gap-3 ${msg.own ? "flex-row-reverse" : ""}`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${msg.avatarBg}`}
                    >
                      {msg.initials}
                    </span>
                    <div className={`max-w-[85%] space-y-1 sm:max-w-[78%] ${msg.own ? "flex flex-col items-end" : ""}`}>
                      <div className="flex items-center gap-2 text-[12px] text-[#64748b]">
                        <span className="font-semibold text-[#0f172a]">{msg.sender}</span>
                        <span>{msg.time}</span>
                      </div>
                      <div
                        className={`rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed ${
                          msg.own
                            ? "rounded-tr-sm bg-[#1d4ed8] text-white"
                            : "rounded-tl-sm bg-[#f1f5f9] text-[#0f172a]"
                        }`}
                      >
                        {msg.text}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleSend}
                className="flex items-center gap-2 rounded-full border border-[#e2e8f0] bg-[#f8fafc] p-1.5 pl-4 focus-within:border-[#2563eb]"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a message to try the room..."
                  aria-label="Preview chat message"
                  className="h-9 flex-1 bg-transparent text-[14px] text-[#0f172a] outline-none placeholder:text-[#94a3b8]"
                />
                <button
                  type="submit"
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#0f172a] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#1d4ed8]"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send
                </button>
              </form>
            </div>
          </div>
        </StackCard>

        {/* CARD 3: SHARED NOTES */}
        <StackCard id="room-card-notes" index={2} total={4} progress={scrollYProgress} isDesktop={isDesktop}>
          <div className="overflow-hidden rounded-[18px] border border-[#e5e7eb] bg-white">
            <div className="flex items-center justify-between border-b border-[#edf0f4] bg-[#fafbfc] px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <FileText className="h-4 w-4 text-[#1d4ed8]" />
                <span className="text-[13px] font-semibold text-[#0f172a]">
                  03 &middot; Shared notes &amp; checklists
                </span>
              </div>
              <span className="rounded-full bg-[#eff6ff] px-2.5 py-0.5 text-[12px] font-semibold text-[#1d4ed8] tabular">
                {checksPct}% done
              </span>
            </div>

            <div className="min-h-[320px] space-y-5 p-4 sm:p-8 md:min-h-[360px]">
              <div className="space-y-3 rounded-[14px] border border-[#e5e7eb] bg-[#fafbfc] p-5">
                <h3 className="text-[18px] font-semibold text-[#0f172a]">
                  Friday release checklist
                </h3>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e2e8f0]">
                  <motion.div
                    animate={{ width: `${checksPct}%` }}
                    transition={{ duration: 0.45, ease }}
                    className="h-full rounded-full bg-[#2563eb]"
                  />
                </div>
              </div>

              <ul className="grid gap-3 sm:grid-cols-2">
                {checks.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() =>
                        setChecks((prev) =>
                          prev.map((c) => (c.id === item.id ? { ...c, done: !c.done } : c))
                        )
                      }
                      className={`flex h-full w-full items-center gap-3 rounded-[12px] border px-4 py-4 text-left text-[14px] transition-colors ${
                        item.done
                          ? "border-[#d1fae5] bg-[#ecfdf5]/75"
                          : "border-[#e5e7eb] bg-white hover:border-[#2563eb]/45"
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                          item.done
                            ? "border-[#10b981] bg-[#10b981] text-white"
                            : "border-[#cbd5e1] bg-white"
                        }`}
                      >
                        {item.done && <Check className="h-3 w-3" />}
                      </span>
                      <span
                        className={
                          item.done ? "text-[#065f46] line-through" : "font-medium text-[#0f172a]"
                        }
                      >
                        {item.label}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </StackCard>

        {/* CARD 4: KANBAN TASK BOARD */}
        <StackCard id="room-card-tasks" index={3} total={4} progress={scrollYProgress} isDesktop={isDesktop}>
          <div className="overflow-hidden rounded-[18px] border border-[#e5e7eb] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#edf0f4] bg-[#fafbfc] px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <Kanban className="h-4 w-4 text-[#1d4ed8]" />
                <span className="text-[13px] font-semibold text-[#0f172a]">
                  04 &middot; Task board &middot; Click cards to move them
                </span>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ecfdf5] px-2.5 py-0.5 text-[12px] font-medium text-[#047857]">
                <GitMerge className="h-3.5 w-3.5" />
                GitHub synced &middot; <code>Fixes #a41e8c</code>
              </span>
            </div>

            <div className="grid min-h-[320px] gap-3.5 p-4 sm:p-8 md:min-h-[360px] md:grid-cols-3">
              {(["To do", "In progress", "Done"] as const).map((col) => {
                const colTasks = tasks.filter((t) => t.status === col);
                const dot =
                  col === "Done"
                    ? "bg-[#10b981]"
                    : col === "In progress"
                    ? "bg-[#2563eb]"
                    : "bg-[#94a3b8]";
                return (
                  <div
                    key={col}
                    className="flex flex-col gap-2.5 rounded-[14px] border border-[#e5e7eb] bg-[#f8fafc] p-3.5"
                  >
                    <div className="flex items-center justify-between px-1 text-[12px] font-semibold text-[#334155]">
                      <span className="inline-flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${dot}`} />
                        {col}
                      </span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[11px] text-[#64748b] tabular">
                        {colTasks.length}
                      </span>
                    </div>

                    {colTasks.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => cycleTask(t.id)}
                        className="space-y-3 rounded-[10px] border border-[#e2e8f0] bg-white p-3.5 text-left transition-all hover:border-[#2563eb]/60 hover:shadow-sm active:scale-[0.98]"
                      >
                        <p className="text-[13px] font-semibold leading-snug text-[#0f172a]">
                          {t.title}
                        </p>
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 text-[11px] text-[#64748b]">
                            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#0f172a] text-[9px] font-bold text-white">
                              {t.initials}
                            </span>
                            {t.owner}
                          </span>
                          <code className="rounded bg-[#f1f5f9] px-1.5 py-0.5 text-[11px] text-[#475569]">
                            {t.code}
                          </code>
                        </div>
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </StackCard>
      </div>
    </div>
  );
}
