import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-[70svh] items-center justify-center px-5 py-16">
      <div className="w-full max-w-md space-y-5 rounded-2xl border border-[#e5e5e0] bg-white p-8 text-center">
        <p className="font-mono text-[12px] font-semibold uppercase tracking-widest text-[#1d4ed8]">
          404
        </p>
        <div className="space-y-1.5">
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#111113]">
            Page not found
          </h1>
          <p className="text-[14px] text-[#56565c]">
            This page may have been moved, deleted, or made private.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <Button asChild className="gap-1.5 rounded-full bg-[#111113] px-5 text-white hover:bg-[#1d4ed8]">
            <Link href="/projects">
              <ArrowLeft className="h-3.5 w-3.5" /> Browse projects
            </Link>
          </Button>
          <Button variant="outline" asChild className="rounded-full">
            <Link href="/">Go home</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
