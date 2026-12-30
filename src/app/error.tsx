"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV === "development") {
      console.error("[RootError]", error);
    }
  }, [error]);

  return (
    <div className="flex min-h-[70svh] items-center justify-center px-5 py-16">
      <div className="w-full max-w-md space-y-5 rounded-2xl border border-[#e5e5e0] bg-white p-8 text-center shadow-[0_12px_32px_-20px_rgba(17,17,19,0.18)]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#fef2f2] text-[#b91c1c]">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-[#111113]">
            Something went wrong
          </h1>
          <p className="text-[14px] leading-relaxed text-[#56565c]">
            We hit an unexpected issue while loading this page. Your data is safe — try again or return home.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <Button
            type="button"
            onClick={reset}
            className="gap-1.5 rounded-full bg-[#111113] px-5 text-white hover:bg-[#1d4ed8]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Try again
          </Button>
          <Button variant="outline" asChild className="rounded-full">
            <Link href="/">Go home</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
