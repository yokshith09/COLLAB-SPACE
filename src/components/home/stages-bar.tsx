"use client";

import type { CSSProperties } from "react";
import { motion } from "framer-motion";

const STAGES = [
  {
    duration: "Two minutes",
    clause: "First, post what you are building and pick the skills you need.",
    bg: "bg-[#f4f4f0]",
    ink: "text-[#111113]",
    grow: 1.2,
  },
  {
    duration: "A day or two",
    clause: "Then share an invite code or review incoming applications.",
    bg: "bg-[#dbeafe]",
    ink: "text-[#1e3a8a]",
    grow: 2.0,
  },
  {
    duration: "Every sprint",
    clause: "Next, chat, keep shared notes, and move tasks inside one room.",
    bg: "bg-[#1d4ed8]",
    ink: "text-white",
    grow: 3.1,
  },
  {
    duration: "Launch day",
    clause: "Finally, merge PRs tagged with task IDs and close the board.",
    bg: "bg-[#111113]",
    ink: "text-white",
    grow: 1.5,
  },
];

export function StagesBar() {
  return (
    <div data-ui className="space-y-8">
      <div className="flex flex-col gap-3 md:flex-row md:gap-2">
        {STAGES.map((stage, i) => (
          <motion.div
            key={stage.duration}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.55, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
            style={{ "--stage-grow": stage.grow } as CSSProperties}
            className="flex flex-col gap-3 md:basis-0 md:gap-4 md:[flex-grow:var(--stage-grow)]"
          >
            <div
              className={`flex min-h-[120px] flex-col justify-between rounded-[6px] p-5 md:min-h-[190px] ${stage.bg} ${stage.ink}`}
            >
              <span className="text-[clamp(1.25rem,1.9vw,1.75rem)] font-medium leading-tight tracking-[-0.02em]">
                {stage.duration}
              </span>
            </div>
            <p className="max-w-[26ch] text-[15px] leading-[1.45] text-[#56565c]">
              {stage.clause}
            </p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
