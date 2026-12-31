"use client";

import { useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from "framer-motion";

const ease = [0.22, 1, 0.36, 1] as const;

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

export function FinishBand() {
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const isDesktop = useSyncExternalStore(
    subscribeDesktop,
    getDesktopSnapshot,
    () => false
  );

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start 90%", "end 35%"],
  });

  // Subtle horizontal parallax on desktop only so mobile text never clips
  const line1X = useTransform(scrollYProgress, [0, 0.55], [-28, 0]);
  const line2X = useTransform(scrollYProgress, [0.08, 0.65], [32, 0]);
  const ruleScaleX = useTransform(scrollYProgress, [0.1, 0.72], [0, 1]);
  const glowOpacity = useTransform(scrollYProgress, [0.1, 0.5, 0.9], [0, 0.55, 0.25]);
  const enableMotion = !prefersReducedMotion;
  const enableParallax = enableMotion && isDesktop;

  return (
    <section
      ref={sectionRef}
      className="relative overflow-hidden bg-[#111113] px-5 py-16 text-white sm:px-7 sm:py-24 md:py-36"
    >
      {/* Subtle scroll-responsive blue ambient glow */}
      {enableMotion && (
        <motion.div
          aria-hidden="true"
          style={{ opacity: glowOpacity }}
          className="pointer-events-none absolute -right-24 top-1/2 h-[300px] w-[300px] -translate-y-1/2 rounded-full bg-[#1d4ed8]/30 blur-[100px] md:h-[420px] md:w-[420px] md:blur-[120px]"
        />
      )}

      <div className="relative mx-auto flex max-w-[1380px] flex-col justify-between gap-10 sm:gap-14 md:min-h-[52svh] md:gap-16">
        <div className="space-y-4 sm:space-y-6">
          <h2 className="font-display text-[clamp(2.15rem,8.8vw,8.8rem)] font-normal leading-[1.04] tracking-[-0.03em] text-white sm:leading-[0.95]">
            <motion.span
              className="block will-change-transform"
              style={enableParallax ? { x: line1X } : undefined}
            >
              <motion.span
                className="block pb-[0.08em]"
                initial={enableMotion ? { y: 24, opacity: 0 } : undefined}
                whileInView={enableMotion ? { y: 0, opacity: 1 } : undefined}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.7, ease }}
              >
                Build with people
              </motion.span>
            </motion.span>

            <motion.span
              className="block will-change-transform"
              style={enableParallax ? { x: line2X } : undefined}
            >
              <motion.span
                className="block pb-[0.14em]"
                initial={enableMotion ? { y: 24, opacity: 0 } : undefined}
                whileInView={enableMotion ? { y: 0, opacity: 1 } : undefined}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.72, delay: 0.08, ease }}
              >
                who{" "}
                <span className="relative inline-block text-[#93c5fd]">
                  finish.
                  <motion.span
                    aria-hidden="true"
                    style={enableMotion ? { scaleX: ruleScaleX } : undefined}
                    className="absolute inset-x-0 bottom-[-0.04em] h-[3px] origin-left rounded-full bg-[#2563eb] will-change-transform md:bottom-[0.04em] md:h-[4px]"
                  />
                </span>
              </motion.span>
            </motion.span>
          </h2>
        </div>

        <div className="space-y-6 sm:space-y-8">
          <motion.div
            aria-hidden="true"
            style={enableMotion ? { scaleX: ruleScaleX } : undefined}
            className="h-px w-full origin-left bg-gradient-to-r from-[#2563eb] via-white/25 to-transparent will-change-transform"
          />

          <motion.div
            initial={enableMotion ? { opacity: 0, y: 18 } : undefined}
            whileInView={enableMotion ? { opacity: 1, y: 0 } : undefined}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.6, delay: 0.12, ease }}
            className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end sm:gap-8"
          >
            <p className="max-w-[40ch] text-[16px] leading-[1.55] text-[#c7c7cf] sm:text-[18px] md:text-[20px]">
              Post an idea or join an open team in minutes. No clutter, no dead queues.
            </p>
            <Link
              href="/projects/new"
              className="group inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-full bg-[#1d4ed8] px-7 text-[15px] font-medium text-white transition-all hover:bg-[#2563eb] active:scale-[0.98] sm:h-14 sm:w-auto sm:px-8 sm:text-[16px]"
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
