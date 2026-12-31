import Link from "next/link";
import { LiveRoomArtifact } from "@/components/home/live-room-artifact";
import { StagesBar } from "@/components/home/stages-bar";

export const metadata = {
  title: "How it works | CollabSpace",
  description: "Post a project, share an invite code, and ship together in one shared room.",
};

export default function HowItWorksPage() {
  return (
    <div className="min-h-[100svh] bg-[#ffffff] text-[#111113]">
      <section className="bg-[#1d4ed8] px-5 py-24 text-white sm:px-7 md:py-32">
        <div className="mx-auto max-w-[1380px] space-y-6">
          <h1 className="max-w-[14ch] font-display text-[clamp(2.2rem,7.2vw,6.4rem)] font-normal leading-[0.94] tracking-[-0.03em] text-white">
            From first post to merged PR.
          </h1>
          <p className="max-w-[52ch] text-[18px] leading-[1.55] text-[#eef2ff] sm:text-[20px]">
            Four clear stages keep every team aligned without extra tools or long setup.
          </p>
        </div>
      </section>

      <main className="mx-auto max-w-[1380px] space-y-24 px-5 py-24 sm:px-7">
        <section className="space-y-8">
          <h2 className="font-display text-[clamp(1.75rem,4vw,3.4rem)] font-normal leading-tight text-[#111113]">
            Where the time goes.
          </h2>
          <StagesBar />
        </section>

        <section className="space-y-8 pt-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <h2 className="font-display text-[clamp(1.75rem,4vw,3.4rem)] font-normal leading-tight text-[#111113]">
              Try the team room.
            </h2>
            <p className="max-w-[42ch] text-[16px] text-[#56565c]">
              Switch tabs to see how invite codes, chat, shared notes, and task status updates stay connected.
            </p>
          </div>
          <LiveRoomArtifact />
        </section>

        <section className="flex flex-col justify-between gap-6 pt-10 sm:flex-row sm:items-center">
          <h2 className="font-display text-[32px] font-normal text-[#111113]">
            Ready to start?
          </h2>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/projects/new"
              className="inline-flex h-12 items-center justify-center rounded-[4px] bg-[#111113] px-6 text-[15px] font-medium text-white hover:bg-[#27272a]"
            >
              Start a project
            </Link>
            <Link
              href="/projects"
              className="inline-flex h-12 items-center justify-center rounded-[4px] bg-[#f4f4f0] px-6 text-[15px] font-medium text-[#111113] hover:bg-[#e5e5e0]"
            >
              Explore projects
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
