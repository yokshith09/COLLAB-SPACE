"use client";

import { useRef } from "react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "framer-motion";

interface ScrollRevealQuoteProps {
  quote: string;
  author: string;
  role: string;
  project: string;
}

function RevealWord({
  word,
  index,
  total,
  progress,
}: {
  word: string;
  index: number;
  total: number;
  progress: MotionValue<number>;
}) {
  // Reserve 0.0 -> 0.85 of scroll progress for words; leave 0.85 -> 1.0 for attribution.
  const start = (index / total) * 0.82;
  const end = Math.min(start + 0.16, 0.9);
  const opacity = useTransform(progress, [start, end], [0.14, 1]);
  const y = useTransform(progress, [start, end], [6, 0]);

  return (
    <span className="inline-block overflow-visible">
      <motion.span
        style={{ opacity, y }}
        className="inline-block will-change-[opacity,transform]"
      >
        {word}
      </motion.span>
    </span>
  );
}

export function ScrollRevealQuote({
  quote,
  author,
  role,
  project,
}: ScrollRevealQuoteProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start 85%", "center 42%"],
  });

  const lineScaleX = useTransform(scrollYProgress, [0.76, 0.96], [0, 1]);
  const metaOpacity = useTransform(scrollYProgress, [0.78, 0.98], [0.15, 1]);
  const metaY = useTransform(scrollYProgress, [0.78, 0.98], [10, 0]);

  const formattedQuote = `\u201C${quote}\u201D`;
  const words = formattedQuote.split(" ");

  return (
    <section
      ref={containerRef}
      className="bg-[#f4f4f0] px-5 py-28 sm:px-7 md:py-36"
    >
      <div className="mx-auto max-w-[1380px] space-y-14">
        <blockquote
          aria-label={formattedQuote}
          className="font-display text-[clamp(1.75rem,6vw,5.6rem)] font-normal leading-[1.06] tracking-[-0.025em] text-[#111113]"
        >
          {prefersReducedMotion ? (
            formattedQuote
          ) : (
            <span aria-hidden="true" className="flex flex-wrap gap-x-[0.26em] gap-y-[0.04em]">
              {words.map((word, idx) => (
                <RevealWord
                  key={`${word}-${idx}`}
                  word={word}
                  index={idx}
                  total={words.length}
                  progress={scrollYProgress}
                />
              ))}
            </span>
          )}
        </blockquote>

        <div className="space-y-5">
          {!prefersReducedMotion && (
            <motion.div
              aria-hidden="true"
              style={{ scaleX: lineScaleX }}
              className="h-[2px] w-full origin-left bg-[#1d4ed8]/70 will-change-transform"
            />
          )}

          <motion.div
            style={
              prefersReducedMotion
                ? undefined
                : { opacity: metaOpacity, y: metaY }
            }
            className="flex flex-col justify-between gap-2 text-[16px] text-[#56565c] sm:flex-row sm:items-center"
          >
            <span className="font-medium text-[#111113]">{author}</span>
            <span>{role}</span>
            <span>{project}</span>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
