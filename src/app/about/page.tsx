import Link from "next/link";
import { AnimateIn } from "@/components/home/animate-in";

export default function AboutPage() {
  return (
    <div className="min-h-[100svh] bg-[#ffffff] text-[#111113]">
      <section className="bg-[#f4f4f0] px-5 py-24 sm:px-7 md:py-32">
        <div className="mx-auto max-w-[1380px] space-y-8">
          <AnimateIn direction="up">
            <h1 className="max-w-[16ch] font-display text-[clamp(2.2rem,7vw,6.2rem)] font-normal leading-[0.94] tracking-[-0.03em] text-[#111113]">
              Built for people who finish projects.
            </h1>
          </AnimateIn>
          <p className="max-w-[56ch] text-[18px] leading-[1.55] text-[#56565c] sm:text-[20px]">
            CollabSpace removes the extra noise and keeps one thing sharp: posting a project, gathering the right teammates, and working together inside one private room until it ships.
          </p>
        </div>
      </section>

      <main className="mx-auto max-w-[1380px] space-y-24 px-5 py-24 sm:px-7">
        <section className="grid gap-12 pb-16 md:grid-cols-3">
          <div className="space-y-3">
            <h2 className="font-display text-[32px] font-normal leading-tight text-[#111113]">
              No filler
            </h2>
            <p className="text-[16px] leading-[1.55] text-[#56565c]">
              Every project page focuses on what you are building, who you need, and how to join. No bloated generators or unused dashboards.
            </p>
          </div>
          <div className="space-y-3">
            <h2 className="font-display text-[32px] font-normal leading-tight text-[#111113]">
              Fresh queues
            </h2>
            <p className="text-[16px] leading-[1.55] text-[#56565c]">
              Unreviewed applications expire after 14 days, and applicants can send up to five pitches per day so teams only see thoughtful requests.
            </p>
          </div>
          <div className="space-y-3">
            <h2 className="font-display text-[32px] font-normal leading-tight text-[#111113]">
              One shared room
            </h2>
            <p className="text-[16px] leading-[1.55] text-[#56565c]">
              Group chat, shared notes, drag-and-drop tasks, and GitHub commit updates sit together behind a single invite link.
            </p>
          </div>
        </section>

        <section className="flex flex-col justify-between gap-8 sm:flex-row sm:items-end">
          <div className="space-y-2">
            <h2 className="font-display text-[clamp(1.75rem,4vw,3.4rem)] font-normal leading-tight text-[#111113]">
              Start your next team today.
            </h2>
            <p className="text-[16px] text-[#56565c]">
              Post a project or browse teams currently looking for builders.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/projects/new"
              className="inline-flex h-12 items-center justify-center rounded-[4px] bg-[#1d4ed8] px-6 text-[15px] font-medium text-white hover:bg-[#1e40af]"
            >
              Start a project
            </Link>
            <Link
              href="/projects"
              className="inline-flex h-12 items-center justify-center rounded-[4px] bg-[#f4f4f0] px-6 text-[15px] font-medium text-[#111113] hover:bg-[#e5e5e0]"
            >
              Browse projects
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
