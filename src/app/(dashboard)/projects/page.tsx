import mongoose from "mongoose";
import Link from "next/link";
import { ArrowRight, Plus, SearchX } from "lucide-react";
import { connectDB } from "@/lib/mongoose";
import { Project, TeamMember, Message } from "@/lib/models";
import { ProjectCard } from "@/components/project/project-card";
import { SearchFilters } from "@/components/project/search-filters";
import { DOMAIN_META_MAP, DOMAIN_NAMES, PROJECT_DOMAINS } from "@/components/project/domain-meta";
import { escapeRegex } from "@/lib/utils";
import { normalizeQueryParam } from "@/lib/validation";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

const ALLOWED_STATUSES = new Set(["OPEN", "FULL", "ACTIVE"]);

interface LeanDiscoverProject {
  _id: mongoose.Types.ObjectId;
  title: string;
  description: string;
  domain: string;
  status: string;
  teamSizeMax: number;
  requiredSkills?: string[];
  deadline?: Date;
  projectType?: string;
  hackathon?: {
    eventName?: string;
    track?: string;
    prizeOrGoal?: string;
  };
  createdAt: Date;
  ownerId?: {
    name?: string;
    avatar?: string;
    lastLoginAt?: Date;
  } | null;
}

export default async function DiscoverPage({
  searchParams,
}: {
  searchParams: Promise<{
    domain?: string | string[];
    status?: string | string[];
    search?: string | string[];
    sort?: string | string[];
    type?: string | string[];
  }>;
}) {
  const sp = await searchParams;
  const search = normalizeQueryParam(sp.search, 80);
  const rawDomain = normalizeQueryParam(sp.domain, 60);
  const domain = rawDomain && DOMAIN_NAMES.includes(rawDomain) ? rawDomain : "";
  const rawStatus = normalizeQueryParam(sp.status, 30).toUpperCase();
  const status = rawStatus && ALLOWED_STATUSES.has(rawStatus) ? rawStatus : "";
  const type = normalizeQueryParam(sp.type, 30).toUpperCase() === "HACKATHON" ? "HACKATHON" : "";
  const rawSort = normalizeQueryParam(sp.sort, 20);
  const sort = rawSort === "closing" || rawSort === "seats" ? rawSort : "newest";

  await connectDB();

  const filter: Record<string, unknown> = {
    status: status || { $in: ["OPEN", "FULL", "ACTIVE"] },
    isPrivate: { $ne: true },
  };
  if (domain) filter.domain = domain;
  if (type === "HACKATHON") filter.projectType = "HACKATHON";
  if (search) {
    const safeSearch = escapeRegex(search);
    filter.$or = [
      { title: { $regex: safeSearch, $options: "i" } },
      { description: { $regex: safeSearch, $options: "i" } },
      { requiredSkills: { $regex: safeSearch, $options: "i" } },
    ];
  }

  const sortSpec: Record<string, 1 | -1> =
    sort === "closing" ? { deadline: 1, createdAt: -1 } : { createdAt: -1 };

  const [rawProjects, totalCount] = await Promise.all([
    Project.find(filter)
      .select("title description domain status teamSizeMax requiredSkills deadline projectType hackathon createdAt ownerId")
      .populate("ownerId", "name avatar lastLoginAt")
      .sort(sortSpec)
      .limit(60)
      .lean(),
    Project.countDocuments(filter),
  ]);

  const typedProjects = rawProjects as unknown as LeanDiscoverProject[];
  const projectIds = typedProjects.map((p) => p._id);

  // Batch team counts (excluding removed members) and latest messages in 2 aggregations
  const [teamAgg, msgAgg] =
    projectIds.length > 0
      ? await Promise.all([
          TeamMember.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
            {
              $match: {
                projectId: { $in: projectIds },
                removedAt: { $exists: false },
              },
            },
            { $group: { _id: "$projectId", count: { $sum: 1 } } },
          ]),
          Message.aggregate<{ _id: mongoose.Types.ObjectId; lastAt: Date }>([
            { $match: { projectId: { $in: projectIds } } },
            { $group: { _id: "$projectId", lastAt: { $max: "$createdAt" } } },
          ]),
        ])
      : [[], []];

  const teamCountMap = new Map(teamAgg.map((row) => [row._id.toString(), row.count]));
  const lastMsgMap = new Map(msgAgg.map((row) => [row._id.toString(), row.lastAt]));

  let projects = typedProjects.map((p) => {
    const id = p._id.toString();
    const teamCount = teamCountMap.get(id) ?? 0;
    const lastMessageAt = lastMsgMap.get(id) ?? null;
    const openSeats = Math.max(0, p.teamSizeMax - teamCount);
    return {
      id,
      title: p.title,
      description: p.description,
      domain: p.domain,
      status: p.status,
      teamSizeMax: p.teamSizeMax,
      teamCount,
      openSeats,
      requiredSkills: p.requiredSkills ?? [],
      deadline: p.deadline ? p.deadline.toISOString() : null,
      projectType: p.projectType ?? "PROJECT",
      hackathon: p.hackathon
        ? {
            eventName: p.hackathon.eventName,
            track: p.hackathon.track,
            prizeOrGoal: p.hackathon.prizeOrGoal,
          }
        : null,
      createdAt: p.createdAt ? p.createdAt.toISOString() : new Date(0).toISOString(),
      lastMessageAt: lastMessageAt ? lastMessageAt.toISOString() : null,
      owner: {
        name: p.ownerId?.name ?? "Project lead",
        avatar: p.ownerId?.avatar,
        lastLoginAt: p.ownerId?.lastLoginAt
          ? p.ownerId.lastLoginAt.toISOString()
          : p.createdAt
            ? p.createdAt.toISOString()
            : new Date(0).toISOString(),
      },
    };
  });

  if (sort === "seats") {
    projects = [...projects].sort((a, b) => b.openSeats - a.openSeats);
  } else if (sort === "closing") {
    const nowMs = new Date().getTime();
    projects = [...projects].sort((a, b) => {
      const aFuture = a.deadline && new Date(a.deadline).getTime() >= nowMs;
      const bFuture = b.deadline && new Date(b.deadline).getTime() >= nowMs;
      if (aFuture && !bFuture) return -1;
      if (!aFuture && bFuture) return 1;
      if (a.deadline && b.deadline) {
        return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
      }
      return 0;
    });
  }

  const hasFilters = Boolean(search || domain || status || type || sort !== "newest");

  // Group into per-domain sections when viewing unfiltered browse page
  const projectsByDomain = new Map<string, typeof projects>();
  for (const p of projects) {
    const list = projectsByDomain.get(p.domain) ?? [];
    list.push(p);
    projectsByDomain.set(p.domain, list);
  }

  const activeDomainSections = PROJECT_DOMAINS.filter(
    (d) => (projectsByDomain.get(d.name)?.length ?? 0) > 0
  );
  const emptyDomains = PROJECT_DOMAINS.filter(
    (d) => (projectsByDomain.get(d.name)?.length ?? 0) === 0
  );

  // Include any custom domain strings not in PROJECT_DOMAINS
  const extraDomainNames = Array.from(projectsByDomain.keys()).filter(
    (name) => !DOMAIN_META_MAP.has(name)
  );

  return (
    <div className="mx-auto max-w-[1320px] space-y-8 px-1 py-4 sm:py-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-5 border-b border-[#e5e5e0] pb-7 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center rounded-full bg-[#f4f4f0] px-3 py-1 text-[12px] font-medium text-[#111113] tabular">
              {totalCount} {totalCount === 1 ? "project" : "projects"}
            </span>
            {hasFilters ? (
              <span className="text-[12px] font-medium text-[#1d4ed8]">
                Filtered view
              </span>
            ) : (
              <span className="text-[12px] font-medium text-[#56565c]">
                {activeDomainSections.length + extraDomainNames.length} active{" "}
                {activeDomainSections.length + extraDomainNames.length === 1
                  ? "domain"
                  : "domains"}
              </span>
            )}
          </div>
          <h1 className="font-display text-[clamp(2rem,4vw,3.1rem)] font-normal leading-[1.04] tracking-[-0.03em] text-[#111113]">
            Pick your next build.
          </h1>
          <p className="max-w-[54ch] text-[15px] leading-[1.55] text-[#56565c]">
            Live teams organized by domain. Jump straight to your stack, check open seats, and apply in one click.
          </p>
        </div>

        <Link href="/projects/new" className="shrink-0">
          <Button className="h-11 gap-2 rounded-full bg-[#111113] px-5 text-[14px] font-medium text-white transition-colors hover:bg-[#1d4ed8]">
            <Plus className="h-4 w-4" /> Post a project
          </Button>
        </Link>
      </div>

      {/* Filters */}
      <SearchFilters domains={DOMAIN_NAMES} />

      {/* Empty State */}
      {projects.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#d4d4ce] bg-[#fafaf8] px-6 py-20 text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#64748b] shadow-sm">
            <SearchX className="h-5 w-5" />
          </div>
          <h2 className="text-[17px] font-semibold text-[#111113]">
            No matching projects found
          </h2>
          <p className="mt-1.5 max-w-[38ch] text-[14px] text-[#56565c]">
            {hasFilters
              ? "Try clearing a filter or searching for a broader skill."
              : "Be the first to post an open project and invite builders in."}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            {hasFilters && (
              <Link href="/projects">
                <Button variant="outline" size="sm" className="rounded-full">
                  Reset filters
                </Button>
              </Link>
            )}
            <Link href="/projects/new">
              <Button size="sm" className="rounded-full bg-[#1d4ed8] text-white hover:bg-[#1e40af]">
                Post a project
              </Button>
            </Link>
          </div>
        </div>
      ) : hasFilters ? (
        /* Flat Filtered Grid */
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <ProjectCard key={p.id} project={p} />
            ))}
          </div>
          {totalCount > projects.length && (
            <p className="pt-2 text-center text-[13px] text-[#64748b] tabular">
              Showing {projects.length} of {totalCount} projects
            </p>
          )}
        </div>
      ) : (
        /* Grouped Per-Domain Sections */
        <div className="space-y-12">
          {activeDomainSections.map(({ name, tagline, Icon, badgeBg, badgeText }) => {
            const domainProjects = projectsByDomain.get(name) ?? [];
            const sectionId = `domain-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
            return (
              <section key={name} id={sectionId} className="scroll-mt-24 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5e5e0] pb-3.5">
                  <div className="flex items-center gap-3">
                    <span
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${badgeBg} ${badgeText}`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[#111113]">
                          {name}
                        </h2>
                        <span className="rounded-full bg-[#f4f4f0] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#334155] tabular">
                          {domainProjects.length}
                        </span>
                      </div>
                      <p className="text-[13px] text-[#56565c]">{tagline}</p>
                    </div>
                  </div>
                  <Link
                    href={`/projects?domain=${encodeURIComponent(name)}`}
                    className="inline-flex items-center gap-1 text-[13px] font-medium text-[#111113] transition-colors hover:text-[#1d4ed8]"
                  >
                    Filter {name} <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {domainProjects.map((p) => (
                    <ProjectCard key={p.id} project={p} />
                  ))}
                </div>
              </section>
            );
          })}

          {extraDomainNames.map((name) => {
            const domainProjects = projectsByDomain.get(name) ?? [];
            return (
              <section key={name} className="space-y-5">
                <div className="flex items-center justify-between border-b border-[#e5e5e0] pb-3.5">
                  <div className="flex items-center gap-2">
                    <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[#111113]">
                      {name}
                    </h2>
                    <span className="rounded-full bg-[#f4f4f0] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#334155] tabular">
                      {domainProjects.length}
                    </span>
                  </div>
                </div>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {domainProjects.map((p) => (
                    <ProjectCard key={p.id} project={p} />
                  ))}
                </div>
              </section>
            );
          })}

          {emptyDomains.length > 0 && (
            <section className="space-y-4 rounded-2xl border border-dashed border-[#d4d4ce] bg-[#fafaf8] p-6">
              <div className="space-y-0.5">
                <h2 className="text-[15px] font-semibold text-[#111113]">
                  Open categories waiting for their first build
                </h2>
                <p className="text-[13px] text-[#56565c]">
                  Pick a domain below to start the first team in that category.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {emptyDomains.map(({ name, Icon, badgeBg, badgeText }) => (
                  <Link
                    key={name}
                    href="/projects/new"
                    className="inline-flex items-center gap-2 rounded-full border border-[#e5e5e0] bg-white px-3.5 py-1.5 text-[13px] font-medium text-[#111113] transition-colors hover:border-[#1d4ed8]/50 hover:text-[#1d4ed8]"
                  >
                    <span
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-full ${badgeBg} ${badgeText}`}
                    >
                      <Icon className="h-3 w-3" />
                    </span>
                    {name}
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
