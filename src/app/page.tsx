import Link from "next/link";
import { Project, User, TeamMember } from "@/lib/models";
import { connectDB } from "@/lib/mongoose";
import { safeDbQuery } from "@/lib/safe-db";
import { AwardHero } from "@/components/home/award-hero";
import { LiveRoomArtifact } from "@/components/home/live-room-artifact";
import { StagesBar } from "@/components/home/stages-bar";
import { CommandFeatureList } from "@/components/home/command-feature-list";
import { AnimateIn } from "@/components/home/animate-in";
import { InteractiveMetricsStrip } from "@/components/home/interactive-metrics-strip";
import { ScrollRevealQuote } from "@/components/home/scroll-reveal-quote";
import { PROJECT_DOMAINS } from "@/components/project/domain-meta";
import { ArrowRight, ArrowUpRight } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { projectsCount, usersCount, teamsCount, openProjects, domainCounts } = await safeDbQuery(
    async () => {
      await connectDB();
      const [pCount, uCount, tIds, open, domainAgg] = await Promise.all([
        Project.countDocuments(),
        User.countDocuments(),
        TeamMember.distinct("projectId"),
        Project.find({ status: "OPEN", isPrivate: { $ne: true } })
          .sort({ createdAt: -1 })
          .limit(6)
          .populate("ownerId", "name")
          .lean(),
        Project.aggregate<{ _id: string; count: number }>([
          {
            $match: {
              status: { $in: ["OPEN", "FULL", "ACTIVE"] },
              isPrivate: { $ne: true },
            },
          },
          { $group: { _id: "$domain", count: { $sum: 1 } } },
        ]),
      ]);
      const counts: Record<string, number> = {};
      for (const row of domainAgg) {
        if (typeof row._id === "string") counts[row._id] = row.count;
      }
      return {
        projectsCount: pCount,
        usersCount: uCount,
        teamsCount: tIds.length,
        openProjects: open,
        domainCounts: counts,
      };
    },
    { projectsCount: 0, usersCount: 0, teamsCount: 0, openProjects: [], domainCounts: {} as Record<string, number> }
  );

  const typedProjects = openProjects as Array<{
    _id: { toString(): string };
    title: string;
    description: string;
    domain: string;
    teamSizeMax: number;
    requiredSkills?: string[];
    ownerId?: { name?: string };
  }>;

  return (
    <div id="top" className="min-h-[100svh] bg-[#ffffff] text-[#111113]">
      {/* 1. HERO — Award-Winning Interactive Spatial Collaboration Stage */}
      <AwardHero
        projectCount={projectsCount}
        builderCount={usersCount}
      />

      {/* 2. INTERACTIVE EXPANDING METRICS STRIP */}
      <InteractiveMetricsStrip
        projectsCount={projectsCount}
        usersCount={usersCount}
        teamsCount={teamsCount}
      />

      {/* 3. INTERACTIVE TEAM ROOM ARTIFACT (Parsewave proof + Geek Room invite code) */}
      <section className="px-5 py-24 sm:px-7 md:py-32">
        <div className="mx-auto max-w-[1380px] space-y-10">
          <AnimateIn direction="up">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
              <h2 className="max-w-[16ch] font-display text-[clamp(2.4rem,4.8vw,4.25rem)] font-normal leading-[0.98] tracking-[-0.025em] text-[#111113]">
                This is the room you work in.
              </h2>
              <p className="max-w-[44ch] text-[16px] leading-[1.55] text-[#56565c] sm:text-[18px]">
                Scroll through the room — every panel reveals in sequence and works live. Copy the invite code, send a message, check off notes, and move tasks.
              </p>
            </div>
          </AnimateIn>

          <AnimateIn direction="up" delay={0.08}>
            <LiveRoomArtifact />
          </AnimateIn>
        </div>
      </section>

      {/* 4. OPEN PROJECTS LIST (Spaces by Geek Room clarity) */}
      <section className="bg-[#f4f4f0] px-5 py-24 sm:px-7 md:py-32">
        <div className="mx-auto max-w-[1380px] space-y-12">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <h2 className="font-display text-[clamp(2.2rem,4.2vw,3.75rem)] font-normal leading-[1.02] tracking-[-0.025em] text-[#111113]">
              Open projects looking for builders.
            </h2>
            <Link
              href="/projects"
              className="inline-flex shrink-0 items-center gap-1.5 text-[15px] font-medium text-[#111113] underline underline-offset-4 hover:text-[#1d4ed8]"
            >
              See all projects
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {typedProjects.length === 0 ? (
            <div className="rounded-2xl border-2 border-[#cfcfc7] bg-white p-8 shadow-[0_8px_24px_-16px_rgba(17,17,19,0.2)] sm:flex sm:items-center sm:justify-between sm:p-10">
              <div className="space-y-1.5">
                <h3 className="text-[20px] font-semibold text-[#111113]">
                  Be the first open listing today.
                </h3>
                <p className="text-[15px] text-[#56565c]">
                  Post what you are building and start inviting teammates in under two minutes.
                </p>
              </div>
              <Link
                href="/projects/new"
                className="mt-5 inline-flex h-11 items-center justify-center rounded-[4px] bg-[#111113] px-5 text-[14px] font-medium text-white sm:mt-0"
              >
                Post a project
              </Link>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {typedProjects.map((project) => (
                <Link
                  key={project._id.toString()}
                  href={`/projects/${project._id.toString()}`}
                  className="group flex flex-col justify-between rounded-2xl border-2 border-[#cfcfc7] bg-white p-6 shadow-[0_8px_24px_-16px_rgba(17,17,19,0.22)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#1d4ed8] hover:bg-[#111113] hover:text-white hover:shadow-[0_16px_36px_-18px_rgba(29,78,216,0.4)]"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full border border-[#bfdbfe] bg-[#dbeafe] px-2.5 py-0.5 text-[12px] font-medium text-[#1e3a8a]">
                        {project.domain}
                      </span>
                      <span className="text-[13px] text-[#56565c] tabular group-hover:text-[#c7c7cf]">
                        {project.teamSizeMax} seats max
                      </span>
                    </div>
                    <h3 className="text-[20px] font-semibold leading-snug text-[#111113] group-hover:text-white line-clamp-1">
                      {project.title}
                    </h3>
                    <p className="text-[14px] leading-[1.55] text-[#56565c] group-hover:text-[#d4d4dc] line-clamp-2">
                      {project.description}
                    </p>
                  </div>

                  <div className="mt-6 flex items-center justify-between border-t border-[#efefe9] pt-4 text-[13px] text-[#56565c] group-hover:border-white/15 group-hover:text-[#c7c7cf]">
                    <span className="truncate">
                      Led by {project.ownerId?.name || "Project owner"}
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium text-[#111113] group-hover:text-[#93c5fd]">
                      View
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}

          {/* Category Tiles */}
          <div className="space-y-5 border-t border-[#deded7] pt-10">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#56565c]">
                  Categories
                </p>
                <h3 className="mt-1 text-[22px] font-semibold tracking-[-0.02em] text-[#111113]">
                  Browse by domain.
                </h3>
              </div>
              <Link
                href="/projects"
                className="text-[13px] font-medium text-[#56565c] hover:text-[#1d4ed8]"
              >
                View all categories →
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {PROJECT_DOMAINS.map(({ name, tagline, Icon, badgeBg, badgeText, hoverBorder }) => {
                const count = domainCounts[name] ?? 0;
                return (
                  <Link
                    key={name}
                    href={`/projects?domain=${encodeURIComponent(name)}`}
                    className={`group flex flex-col justify-between gap-3 rounded-2xl border-2 border-[#d4d4ce] bg-white p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-18px_rgba(17,17,19,0.28)] ${hoverBorder}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${badgeBg} ${badgeText}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="rounded-full bg-[#f4f4f0] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#334155] tabular">
                        {count}
                      </span>
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-[14px] font-semibold text-[#111113] group-hover:text-[#1d4ed8]">
                        {name}
                      </p>
                      <p className="line-clamp-1 text-[11.5px] text-[#64748b]">
                        {count > 0 ? tagline : "Start the first"}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 5. BUILD WITH PEOPLE WHO FINISH — Directly after Open Projects */}
      <section className="bg-[#111113] px-5 py-28 text-white sm:px-7 md:py-36">
        <div className="mx-auto flex min-h-[52svh] max-w-[1380px] flex-col justify-between gap-16">
          <h2 className="font-display text-[clamp(3.2rem,9.5vw,8.8rem)] font-normal leading-[0.9] tracking-[-0.03em] text-white">
            Build with people
            <br />
            who finish.
          </h2>

          <div className="flex flex-col justify-between gap-8 sm:flex-row sm:items-end">
            <p className="max-w-[40ch] text-[18px] leading-[1.5] text-[#c7c7cf] sm:text-[20px]">
              Post an idea or join an open team in minutes. No clutter, no dead queues.
            </p>
            <Link
              href="/projects/new"
              className="inline-flex h-14 w-full items-center justify-center rounded-[4px] bg-[#1d4ed8] px-8 text-[16px] font-medium text-white transition-colors hover:bg-[#2563eb] sm:w-auto"
            >
              Start a project
            </Link>
          </div>
        </div>
      </section>

      {/* 6. HOW IT WORKS — Stages as one proportional bar */}
      <section className="px-5 py-24 sm:px-7 md:py-32">
        <div className="mx-auto max-w-[1380px] space-y-12">
          <AnimateIn direction="up">
            <h2 className="font-display text-[clamp(2.4rem,5.4vw,5.2rem)] font-normal leading-[0.96] tracking-[-0.03em] text-[#111113]">
              How a project moves.
            </h2>
          </AnimateIn>

          <StagesBar />
        </div>
      </section>

      {/* 6. FEATURES — Giant searchable command list */}
      <section className="px-5 py-24 sm:px-7 md:py-32">
        <div className="mx-auto max-w-[1380px] space-y-10">
          <AnimateIn direction="up">
            <h2 className="font-display text-[clamp(2rem,3.6vw,3.2rem)] font-normal leading-[1.05] tracking-[-0.025em] text-[#111113]">
              Everything inside the room.
            </h2>
          </AnimateIn>
          <CommandFeatureList />
        </div>
      </section>

      {/* 7. QUOTATION SPREAD */}
      <ScrollRevealQuote
        quote="Posted on Monday, full team by Wednesday, shipped before the deadline."
        author="Sarah Chen"
        role="Product Lead"
        project="Campus Transit App"
      />

      {/* 9. WORDMARK FOOTER */}
      <footer className="overflow-hidden bg-[#111113] px-5 pt-20 pb-10 text-white sm:px-7">
        <div className="mx-auto max-w-[1380px] space-y-16">
          <div
            aria-hidden="true"
            className="select-none font-display text-[clamp(3.4rem,13.8vw,13rem)] font-normal leading-[0.82] tracking-[-0.04em] text-white/95"
          >
            CollabSpace
          </div>

          <div className="grid gap-10 pt-8 md:grid-cols-12">
            <div className="space-y-2 md:col-span-5">
              <Link
                href="/projects"
                className="block text-[26px] font-normal text-[#93c5fd] hover:underline sm:text-[32px]"
              >
                Explore open projects
              </Link>
              <Link
                href="/projects/new"
                className="block text-[26px] font-normal text-[#93c5fd] hover:underline sm:text-[32px]"
              >
                Start a new team
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-8 text-[15px] text-[#c7c7cf] sm:grid-cols-3 md:col-span-7">
              <div className="space-y-2.5">
                <Link href="/projects" className="block hover:text-white">Projects</Link>
                <Link href="/how-it-works" className="block hover:text-white">How it works</Link>
                <Link href="/dashboard" className="block hover:text-white">Dashboard</Link>
              </div>
              <div className="space-y-2.5">
                <Link href="/about" className="block hover:text-white">About</Link>
                <Link href="/leaderboard" className="block hover:text-white">Builders</Link>
                <Link href="/blogs" className="block hover:text-white">Journal</Link>
              </div>
              <div className="space-y-2.5">
                <Link href="/sign-in" className="block hover:text-white">Sign in</Link>
                <Link href="/sign-up" className="block hover:text-white">Create account</Link>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-6 text-[13px] text-[#9b9ba6]">
            <span>&copy; {new Date().getFullYear()} CollabSpace</span>
            <a href="#top" className="hover:text-white">
              Back to top
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
