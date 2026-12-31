import mongoose from "mongoose";
import Link from "next/link";
import {
  ArrowUpRight,
  Calendar,
  FolderGit2,
  Lock,
  MapPin,
  Plus,
  Search,
  SearchX,
  Users,
} from "lucide-react";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongoose";
import {
  Community,
  CommunityEvent,
  CommunityMember,
  Project,
  User,
} from "@/lib/models";
import { COMMUNITY_DOMAINS } from "@/lib/models/Community";
import { normalizeQueryParam } from "@/lib/validation";
import { escapeRegex } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

const DOMAINS: readonly string[] = COMMUNITY_DOMAINS;

interface LeanCommunityRow {
  _id: mongoose.Types.ObjectId;
  name: string;
  slug: string;
  tagline: string;
  domain: string;
  location: string;
  tags?: string[];
  isPrivate: boolean;
  creatorId?: {
    name?: string;
    avatar?: string;
  } | null;
}

export default async function CommunitiesPage({
  searchParams,
}: {
  searchParams: Promise<{
    domain?: string | string[];
    search?: string | string[];
  }>;
}) {
  const sp = await searchParams;
  const search = normalizeQueryParam(sp.search, 80);
  const rawDomain = normalizeQueryParam(sp.domain, 50);
  const domain = rawDomain && DOMAINS.includes(rawDomain) ? rawDomain : "";

  await connectDB();

  const session = await auth();
  let myCommunityIds: mongoose.Types.ObjectId[] = [];
  if (session?.user?.email) {
    const viewer = await User.findOne({ email: session.user.email })
      .select("_id")
      .lean();
    if (viewer) {
      const memberships = await CommunityMember.find({ userId: viewer._id })
        .select("communityId")
        .lean();
      myCommunityIds = memberships.map((m) => m.communityId);
    }
  }

  const andClauses: Record<string, unknown>[] = [];
  if (myCommunityIds.length > 0) {
    andClauses.push({
      $or: [{ isPrivate: { $ne: true } }, { _id: { $in: myCommunityIds } }],
    });
  } else {
    andClauses.push({ isPrivate: { $ne: true } });
  }

  if (domain) {
    andClauses.push({ domain });
  }
  if (search) {
    const safeSearch = escapeRegex(search);
    andClauses.push({
      $or: [
        { name: { $regex: safeSearch, $options: "i" } },
        { tagline: { $regex: safeSearch, $options: "i" } },
        { location: { $regex: safeSearch, $options: "i" } },
        { tags: { $regex: safeSearch, $options: "i" } },
      ],
    });
  }

  const filter: Record<string, unknown> =
    andClauses.length === 1 ? andClauses[0] : { $and: andClauses };

  const [rawCommunities, totalCount] = await Promise.all([
    Community.find(filter)
      .select("name slug tagline domain location tags isPrivate creatorId createdAt")
      .populate("creatorId", "name avatar")
      .sort({ createdAt: -1 })
      .limit(36)
      .lean(),
    Community.countDocuments(filter),
  ]);

  const typedCommunities = rawCommunities as unknown as LeanCommunityRow[];
  const communityIds = typedCommunities.map((c) => c._id);
  const now = new Date();

  const [memberAgg, eventAgg, buildAgg] =
    communityIds.length > 0
      ? await Promise.all([
          CommunityMember.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
            { $match: { communityId: { $in: communityIds } } },
            { $group: { _id: "$communityId", count: { $sum: 1 } } },
          ]),
          CommunityEvent.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
            {
              $match: {
                communityId: { $in: communityIds },
                startsAt: { $gte: now },
              },
            },
            { $group: { _id: "$communityId", count: { $sum: 1 } } },
          ]),
          Project.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
            {
              $match: {
                communityId: { $in: communityIds },
                isPrivate: { $ne: true },
              },
            },
            { $group: { _id: "$communityId", count: { $sum: 1 } } },
          ]),
        ])
      : [[], [], []];

  const memberCountMap = new Map(memberAgg.map((r) => [r._id.toString(), r.count]));
  const eventCountMap = new Map(eventAgg.map((r) => [r._id.toString(), r.count]));
  const buildCountMap = new Map(buildAgg.map((r) => [r._id.toString(), r.count]));

  const hasFilters = Boolean(search || domain);

  function buildFilterHref(nextDomain: string) {
    const params = new URLSearchParams();
    if (nextDomain) params.set("domain", nextDomain);
    if (search) params.set("search", search);
    const qs = params.toString();
    return qs ? `/communities?${qs}` : "/communities";
  }

  return (
    <div className="mx-auto max-w-[1320px] space-y-8 px-1 py-4 sm:py-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-5 border-b border-[#e5e5e0] pb-7 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center rounded-full bg-[#f4f4f0] px-3 py-1 font-mono text-[12px] font-medium text-[#111113] tabular">
              {totalCount} {totalCount === 1 ? "community" : "communities"}
            </span>
            {hasFilters && (
              <span className="text-[12px] font-medium text-[#1d4ed8]">
                Filtered view
              </span>
            )}
          </div>
          <h1 className="font-display text-[clamp(2rem,4vw,3.1rem)] font-normal leading-[1.04] tracking-[-0.03em] text-[#111113]">
            Build together, host together.
          </h1>
          <p className="max-w-[56ch] text-[15px] leading-[1.55] text-[#56565c]">
            Join builder circles running hackathons, build nights, workshops, and demo days—then link your shipped projects to the hub.
          </p>
        </div>

        <Link href="/communities/new" className="shrink-0">
          <Button className="h-11 gap-2 rounded-full bg-[#111113] px-5 text-[14px] font-medium text-white transition-colors hover:bg-[#1d4ed8]">
            <Plus className="h-4 w-4" /> Create community
          </Button>
        </Link>
      </div>

      {/* Search + Domain Pills */}
      <div className="space-y-4">
        <form action="/communities" method="get" className="flex flex-col gap-2.5 sm:flex-row">
          {domain && <input type="hidden" name="domain" value={domain} />}
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748b]" />
            <input
              type="text"
              name="search"
              defaultValue={search}
              placeholder="Search communities by name, city, tag, or mission..."
              className="h-11 w-full rounded-full border border-[#e5e5e0] bg-[#fafaf8] pl-11 pr-4 text-[14px] text-[#111113] placeholder:text-[#64748b] transition-colors focus:border-[#1d4ed8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/15"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              className="inline-flex h-11 items-center justify-center rounded-full bg-[#111113] px-5 text-[13px] font-medium text-white transition-colors hover:bg-[#1d4ed8]"
            >
              Search
            </button>
            {hasFilters && (
              <Link
                href="/communities"
                className="inline-flex h-11 items-center justify-center rounded-full border border-[#e5e5e0] bg-white px-4 text-[13px] font-medium text-[#56565c] transition-colors hover:bg-[#f4f4f0] hover:text-[#111113]"
              >
                Reset
              </Link>
            )}
          </div>
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            href={buildFilterHref("")}
            className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
              !domain
                ? "bg-[#111113] text-white"
                : "border border-[#e5e5e0] bg-white text-[#56565c] hover:bg-[#f4f4f0] hover:text-[#111113]"
            }`}
          >
            All domains
          </Link>
          {DOMAINS.map((item) => {
            const active = domain === item;
            return (
              <Link
                key={item}
                href={buildFilterHref(item)}
                className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
                  active
                    ? "bg-[#1d4ed8] text-white"
                    : "border border-[#e5e5e0] bg-white text-[#56565c] hover:bg-[#f4f4f0] hover:text-[#111113]"
                }`}
              >
                {item}
              </Link>
            );
          })}
        </div>
      </div>

      {/* Directory Grid */}
      {typedCommunities.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#d4d4ce] bg-[#fafaf8] px-6 py-20 text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#64748b] shadow-sm">
            <SearchX className="h-5 w-5" />
          </div>
          <h2 className="text-[17px] font-semibold text-[#111113]">
            No matching communities found
          </h2>
          <p className="mt-1.5 max-w-[40ch] text-[14px] text-[#56565c]">
            {hasFilters
              ? "Try resetting your search or switching to another domain."
              : "Start the first builder circle and invite people to ship together."}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            {hasFilters && (
              <Link href="/communities">
                <Button variant="outline" size="sm" className="rounded-full border-[#e5e5e0]">
                  Reset filters
                </Button>
              </Link>
            )}
            <Link href="/communities/new">
              <Button size="sm" className="rounded-full bg-[#1d4ed8] text-white hover:bg-[#1e40af]">
                Create community
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {typedCommunities.map((community) => {
              const id = community._id.toString();
              const memberCount = memberCountMap.get(id) ?? 0;
              const upcomingEventCount = eventCountMap.get(id) ?? 0;
              const buildCount = buildCountMap.get(id) ?? 0;
              const creatorName = community.creatorId?.name ?? "Community lead";
              const creatorAvatar = community.creatorId?.avatar ?? "";

              return (
                <Link
                  key={id}
                  href={`/communities/${community.slug}`}
                  className="group flex h-full flex-col rounded-2xl border border-[#e5e5e0] bg-white p-5 transition-all duration-200 hover:border-[#1d4ed8]/45 hover:shadow-[0_12px_32px_-16px_rgba(17,17,19,0.18)]"
                >
                  {/* Top pills */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[#f4f4f0] px-2.5 py-0.5 text-[11px] font-medium text-[#111113]">
                        {community.domain}
                      </span>
                      {community.isPrivate && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-2.5 py-0.5 text-[11px] font-semibold text-[#1d4ed8]">
                          <Lock className="h-3 w-3" /> Private
                        </span>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#56565c]">
                      <MapPin className="h-3 w-3 text-[#64748b]" />
                      <span className="max-w-[140px] truncate">{community.location || "Online"}</span>
                    </span>
                  </div>

                  {/* Title + tagline */}
                  <div className="mt-4 space-y-2">
                    <h2 className="line-clamp-1 text-[19px] font-semibold tracking-[-0.02em] text-[#111113] transition-colors group-hover:text-[#1d4ed8]">
                      {community.name}
                    </h2>
                    <p className="line-clamp-2 text-[14px] leading-[1.55] text-[#56565c]">
                      {community.tagline}
                    </p>
                  </div>

                  {/* Stats row */}
                  <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-xl border border-[#efefe9] bg-[#fafaf8] p-2 sm:gap-2 sm:p-2.5">
                    <div className="flex flex-col">
                      <span className="inline-flex items-center gap-1 font-mono text-[12px] font-semibold text-[#111113] tabular sm:text-[13px]">
                        <Users className="h-3 w-3 text-[#64748b]" />
                        {memberCount}
                      </span>
                      <span className="text-[10px] text-[#64748b] sm:text-[11px]">Members</span>
                    </div>
                    <div className="flex flex-col border-l border-[#e5e5e0] pl-1.5 sm:pl-2.5">
                      <span className="inline-flex items-center gap-1 font-mono text-[12px] font-semibold text-[#111113] tabular sm:text-[13px]">
                        <Calendar className="h-3 w-3 text-[#1d4ed8]" />
                        {upcomingEventCount}
                      </span>
                      <span className="text-[10px] text-[#64748b] sm:text-[11px]">Upcoming</span>
                    </div>
                    <div className="flex flex-col border-l border-[#e5e5e0] pl-1.5 sm:pl-2.5">
                      <span className="inline-flex items-center gap-1 font-mono text-[12px] font-semibold text-[#111113] tabular sm:text-[13px]">
                        <FolderGit2 className="h-3 w-3 text-[#64748b]" />
                        {buildCount}
                      </span>
                      <span className="text-[10px] text-[#64748b] sm:text-[11px]">Builds</span>
                    </div>
                  </div>

                  <div className="flex-1" />

                  {/* Footer */}
                  <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#efefe9] pt-4 text-[12px]">
                    <div className="flex min-w-0 items-center gap-2 text-[#56565c]">
                      <Avatar className="h-5 w-5 border border-[#e5e5e0]">
                        <AvatarImage src={creatorAvatar} alt={creatorName} />
                        <AvatarFallback className="bg-[#f4f4f0] text-[9px] font-semibold text-[#111113]">
                          {creatorName[0] || "C"}
                        </AvatarFallback>
                      </Avatar>
                      <span className="truncate">Led by {creatorName}</span>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#111113] transition-colors group-hover:text-[#1d4ed8]">
                      Open
                      <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
          {totalCount > typedCommunities.length && (
            <p className="pt-2 text-center font-mono text-[12px] text-[#64748b] tabular">
              Showing {typedCommunities.length} of {totalCount} communities
            </p>
          )}
        </div>
      )}
    </div>
  );
}
