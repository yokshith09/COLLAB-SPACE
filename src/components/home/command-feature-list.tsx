"use client";

import { useState } from "react";
import { motion } from "framer-motion";

const COMMANDS = [
  {
    name: "Open project board",
    key: ["P"],
    detail:
      "Post a project with roles, required skills, team size, and deadline so the right builders can find it quickly.",
  },
  {
    name: "Invite codes",
    key: ["I"],
    detail:
      "Generate a short private invite link for any team so classmates or collaborators join directly without friction.",
  },
  {
    name: "Application queue",
    key: ["A"],
    detail:
      "Review pitches with availability and profiles. Unanswered applications expire after 14 days to keep queues active.",
  },
  {
    name: "Team chat room",
    key: ["C"],
    detail:
      "Every project team gets its own private channel for fast decisions without cluttering personal group chats.",
  },
  {
    name: "Shared notes",
    key: ["N"],
    detail:
      "Store specs, meeting recaps, and release checklists beside your chat and tasks instead of losing links.",
  },
  {
    name: "GitHub commit sync",
    key: ["G"],
    detail:
      "Add Fixes #taskId inside a commit or merged pull request and your Kanban card moves to Done automatically.",
  },
];

export function CommandFeatureList() {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);

  const filtered = COMMANDS.filter(
    (item) =>
      item.name.toLowerCase().includes(query.toLowerCase()) ||
      item.detail.toLowerCase().includes(query.toLowerCase())
  );

  const activeIdx = Math.min(selected, Math.max(filtered.length - 1, 0));

  return (
    <div data-ui className="space-y-8">
      <div className="max-w-[920px]">
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelected(0);
          }}
          placeholder="Find a feature"
          aria-label="Filter platform features"
          className="h-[64px] w-full rounded-[6px] bg-[#f4f4f0] px-5 text-[clamp(1.25rem,2.4vw,1.9rem)] font-medium tracking-[-0.02em] text-[#111113] outline-none placeholder:text-[#787774] focus:ring-2 focus:ring-[#1d4ed8] sm:h-[78px]"
        />
      </div>

      <div className="space-y-1">
        {filtered.length === 0 ? (
          <p className="py-10 text-[16px] text-[#56565c]">
            No matching feature. Try &ldquo;chat&rdquo;, &ldquo;GitHub&rdquo;, or &ldquo;invite&rdquo;.
          </p>
        ) : (
          filtered.map((item, idx) => {
            const isActive = idx === activeIdx;
            return (
              <motion.button
                key={item.name}
                type="button"
                onMouseEnter={() => setSelected(idx)}
                onFocus={() => setSelected(idx)}
                onClick={() => setSelected(idx)}
                layout
                className={`flex w-full flex-col gap-2 px-4 py-5 text-left transition-colors sm:px-6 sm:py-6 ${
                  isActive ? "bg-[#1d4ed8] text-white" : "bg-white text-[#111113] hover:bg-[#f4f4f0]"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-4">
                  <span className="font-display text-[clamp(1.8rem,4.4vw,3.9rem)] font-normal leading-[1.02] tracking-[-0.02em]">
                    {item.name}
                  </span>
                  <span className="hidden items-center gap-1 sm:flex">
                    {item.key.map((k) => (
                      <kbd
                        key={k}
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-[4px] border text-[13px] font-medium ${
                          isActive
                            ? "border-white/35 bg-white/15 text-white"
                            : "border-[#d4d4ce] bg-[#f4f4f0] text-[#56565c]"
                        }`}
                      >
                        {k}
                      </kbd>
                    ))}
                  </span>
                </div>

                {isActive && (
                  <motion.p
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22 }}
                    className="max-w-[58ch] text-[16px] leading-[1.5] text-[#eef2ff]"
                  >
                    {item.detail}
                  </motion.p>
                )}
              </motion.button>
            );
          })
        )}
      </div>
    </div>
  );
}
