"use client";

import { useRef } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from "framer-motion";

const ease = [0.22, 1, 0.36, 1] as const;

export function FinishBand() {
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start 88%", "end 30%"],
  });

  // Scroll-scrubbed subtle parallax & blueprint rule progress
  const line1X = useTransform(scrollYProgress, [0, 0.55], [-36, 0]);
  const line2X = useTransform(scrollYProgress, [0.08, 0.65], [44, 0]);
  const ruleScaleX = useTransform(scrollYProgress, [0.1, 0.72], [0, 1]);
  const glowOpacity = useTransform(scrollYProgress, [0.1, 0.5, 0.9], [0, 0.55, 0.25]);
  const wordOpacity = useTransform(scrollYProgress, [0, 0.35], [0.25, 1]);

  return (
    <section
      ref={sectionRef}
      className="relative overflow-hidden bg-[#111113] px-5 py-28 text-white sm:px-7 md:py-36"
    >
      {/* Subtle scroll-responsive blue ambient glow */}
      {!prefersReducedMotion && (
        <motion.div
          aria-hidden="true"
          style={{ opacity: glowOpacity }}
          className="pointer-events-none absolute -right-24 top-1/2 h-[420px] w-[420px] -translate-y-1/2 rounded-full bg-[#1d4ed8]/30 blur-[120px]"
        />
      )}

      <div className="relative mx-auto flex min-h-[52svh] max-w-[1380px] flex-col justify-between gap-16">
        <div className="space-y-6">
          <h2 className="font-display text-[clamp(3.2rem,9.5vw,8.8rem)] font-normal leading-[0.9] tracking-[-0.03em] text-white">
            <span className="block overflow-hidden pb-[0.06em]">
              <motion.span
                className="block will-change-transform"
                initial={prefersReducedMotion ? undefined : { y: "105%", opacity: 0 }}
                whileInView={prefersReducedMotion ? undefined : { y: "0%", opacity: 1 }}
                viewport={{ once: true, margin: "-80px" }}
                transition={{ duration: 0.75, ease }}
                style={prefersReducedMotion ? undefined : { x: line1X, opacity: wordOpacity }}
              >
                Build with people
              </motion.span>
            </span>

            <span className="block overflow-hidden pb-[0.08em]">
              <motion.span
                className="block will-change-transform"
                initial={prefersReducedMotion ? undefined : { y: "105%", opacity: 0 }}
                whileInView={prefersReducedMotion ? undefined : { y: "0%", opacity: 1 }}
                viewport={{ once: true, margin: "-80px" }}
                transition={{ duration: 0.78, delay: 0.1, ease }}
                style={prefersReducedMotion ? undefined : { x: line2X }}
              >
                who{" "}
                <span className="relative inline-block text-[#93c5fd]">
                  finish.
                  <motion.span
                    aria-hidden="true"
                    style={prefersReducedMotion ? undefined : { scaleX: ruleScaleX }}
                    className="absolute inset-x-0 bottom-[0.04em] h-[4px] origin-left rounded-full bg-[#2563eb] will-change-transform"
                  />
                </span>
              </motion.span>
            </span>
          </h2>
        </div>

        <div className="space-y-8">
          <motion.div
            aria-hidden="true"
            style={prefersReducedMotion ? undefined : { scaleX: ruleScaleX }}
            className="h-px w-full origin-left bg-gradient-to-r from-[#2563eb] via-white/25 to-transparent will-change-transform"
          />

          <motion.div
            initial={prefersReducedMotion ? undefined : { opacity: 0, y: 18 }}
            whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.6, delay: 0.18, ease }}
            className="flex flex-col justify-between gap-8 sm:flex-row sm:items-end"
          >
            <p className="max-w-[40ch] text-[18px] leading-[1.5] text-[#c7c7cf] sm:text-[20px]">
              Post an idea or join an open team in minutes. No clutter, no dead queues.
            </p>
            <Link
              href="/projects/new"
              className="group inline-flex h-14 w-full items-center justify-center gap-2.5 rounded-full bg-[#1d4ed8] px-8 text-[16px] font-medium text-white transition-all hover:bg-[#2563eb] active:scale-[0.98] sm:w-auto"
            >
              <span>Start a project</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
