import mongoose from "mongoose";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowUpRight,
  Award,
  Calendar,
  Crown,
  Edit,
  Globe,
  Link as LinkIcon,
  Lock,
  Sparkles,
  Users,
} from "lucide-react";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongoose";
import {
  User,
  Project,
  TeamMember,
  Community,
  CommunityMember,
  CommunityEvent,
  type CommunityMemberRole,
  type CommunityEventFormat,
} from "@/lib/models";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { isSafeHttpUrl } from "@/lib/validation";
import { ActivityHeatmap } from "@/components/profile/activity-heatmap";
import { ProfileSkills } from "@/components/profile/profile-skills";
import {
  ProfileTestimonials,
  type ProfileTestimonialItem,
} from "@/components/profile/profile-testimonials";

export const dynamic = "force-dynamic";

interface LeanEndorsement {
  skill: string;
  endorsers?: string[];
}

interface LeanTestimonial {
  _id?: mongoose.Types.ObjectId;
  authorId: mongoose.Types.ObjectId;
  relation: string;
  text: string;
  createdAt: Date;
}

interface LeanSessionUser {
  _id: mongoose.Types.ObjectId;
  name?: string;
}

interface LeanProfileUser {
  _id: mongoose.Types.ObjectId;
  name: string;
  avatar?: string;
  bio?: string;
  githubUrl?: string;
  linkedinUrl?: string;
  skills?: string[];
  domains?: string[];
  points?: number;
  badges?: string[];
  endorsements?: LeanEndorsement[];
  testimonials?: LeanTestimonial[];
  plan?: "FREE" | "PRO";
}

interface LeanMembershipRef {
  projectId: mongoose.Types.ObjectId;
}

interface LeanProjectIdRef {
  _id: mongoose.Types.ObjectId;
}

interface LeanProject {
  _id: mongoose.Types.ObjectId;
  ownerId: mongoose.Types.ObjectId;
  title: string;
  description: string;
  domain: string;
  status: string;
  teamSizeMax: number;
  githubUrl?: string;
  demoUrl?: string;
  gallery?: string[];
  isPrivate?: boolean;
}

interface LeanTeamCountAgg {
  _id: mongoose.Types.ObjectId;
  count: number;
}

interface LeanEndorserName {
  _id: mongoose.Types.ObjectId;
  name: string;
}

interface LeanAuthorSummary {
  _id: mongoose.Types.ObjectId;
  name: string;
  avatar?: string;
}

interface LeanCommunityMembership {
  communityId: mongoose.Types.ObjectId;
  role: CommunityMemberRole;
}

interface LeanCommunityIdRef {
  communityId: mongoose.Types.ObjectId;
}

interface LeanCommunity {
  _id: mongoose.Types.ObjectId;
  name: string;
  slug: string;
  domain: string;
  location?: string;
  isPrivate: boolean;
  creatorId: mongoose.Types.ObjectId;
}

interface LeanCommunityEvent {
  _id: mongoose.Types.ObjectId;
  communityId: mongoose.Types.ObjectId;
  title: string;
  format: CommunityEventFormat;
  startsAt: Date;
  hostId: mongoose.Types.ObjectId;
  attendees: mongoose.Types.ObjectId[];
}

const COMMUNITY_ROLE_META: Record<
  CommunityMemberRole,
  { label: string; className: string }
> = {
  ADMIN: {
    label: "Admin",
    className: "border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8]",
  },
  MODERATOR: {
    label: "Moderator",
    className: "border-[#fde68a] bg-[#fffbeb] text-[#b45309]",
  },
  MEMBER: {
    label: "Member",
    className: "border-[#e5e5e0] bg-[#f4f4f0] text-[#56565c]",
  },
};

const EVENT_FORMAT_LABEL: Record<CommunityEventFormat, string> = {
  HACKATHON: "Hackathon",
  BUILD_NIGHT: "Build night",
  WORKSHOP: "Workshop",
  DEMO_DAY: "Demo day",
  MEETUP: "Meetup",
};

const EVENT_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

const STATUS_META: Record<string, { label: string; className: string }> = {
  OPEN: {
    label: "Open",
    className: "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]",
  },
  FULL: {
    label: "Full",
    className: "border-[#fde68a] bg-[#fffbeb] text-[#b45309]",
  },
  ACTIVE: {
    label: "Building",
    className: "border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8]",
  },
  COMPLETED: {
    label: "Shipped",
    className: "border-[#cbd5e1] bg-[#f1f5f9] text-[#334155]",
  },
  CANCELLED: {
    label: "Archived",
    className: "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]",
  },
};

function safeExternalUrl(url?: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  return isSafeHttpUrl(trimmed) ? trimmed : null;
}

export default async function ProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  if (!mongoose.isValidObjectId(id)) {
    notFound();
  }

  const session = await auth();
  await connectDB();

  const [sessionUser, user] = await Promise.all([
    session?.user?.email
      ? User.findOne({ email: session.user.email })
          .select("_id name")
          .lean<LeanSessionUser | null>()
      : Promise.resolve(null),
    User.findById(id)
      .select(
        "name avatar bio githubUrl linkedinUrl skills domains points badges endorsements testimonials plan"
      )
      .lean<LeanProfileUser | null>(),
  ]);

  if (!user) {
    notFound();
  }

  const userIdStr = user._id.toString();
  const currentUserId = sessionUser?._id?.toString();
  const isOwnProfile = Boolean(currentUserId && currentUserId === userIdStr);

  // Active memberships only (exclude removed members — AUD-07)
  const membershipsRaw = await TeamMember.find({
    userId: user._id,
    removedAt: { $exists: false },
  })
    .select("projectId")
    .lean<LeanMembershipRef[]>();

  const memberProjectIds = membershipsRaw.map((m) => m.projectId);

  const [allInvolvedProjects, sessionTeams, sessionOwned] = await Promise.all([
    Project.find({
      $or: [{ ownerId: user._id }, { _id: { $in: memberProjectIds } }],
    })
      .select(
        "ownerId title description domain status teamSizeMax githubUrl demoUrl gallery isPrivate"
      )
      .sort({ createdAt: -1 })
      .lean<LeanProject[]>(),
    !isOwnProfile && sessionUser
      ? TeamMember.find({
          userId: sessionUser._id,
          removedAt: { $exists: false },
        })
          .select("projectId")
          .lean<LeanMembershipRef[]>()
      : Promise.resolve<LeanMembershipRef[]>([]),
    !isOwnProfile && sessionUser
      ? Project.find({ ownerId: sessionUser._id })
          .select("_id")
          .lean<LeanProjectIdRef[]>()
      : Promise.resolve<LeanProjectIdRef[]>([]),
  ]);

  const sessionProjectIds = new Set<string>();
  for (const row of sessionTeams) {
    sessionProjectIds.add(row.projectId.toString());
  }
  for (const row of sessionOwned) {
    sessionProjectIds.add(row._id.toString());
  }

  const visibleProjects = allInvolvedProjects.filter(
    (p) =>
      !p.isPrivate || isOwnProfile || sessionProjectIds.has(p._id.toString())
  );

  const portfolioProjects = visibleProjects.filter(
    (p) => p.status === "COMPLETED"
  );
  const activeOwned = visibleProjects.filter(
    (p) => p.status !== "COMPLETED" && p.ownerId.toString() === userIdStr
  );
  const activeMemberships = visibleProjects.filter(
    (p) => p.status !== "COMPLETED" && p.ownerId.toString() !== userIdStr
  );

  // Batch team counts (single aggregation) + endorser names + communities in parallel
  const activeProjectIds = [...activeOwned, ...activeMemberships].map(
    (p) => p._id
  );

  const normalizedEndorsements = (user.endorsements ?? []).map((entry) => ({
    skill: entry.skill,
    endorsers: Array.isArray(entry.endorsers)
      ? Array.from(new Set(entry.endorsers.map((eid) => eid.toString())))
      : [],
  }));

  const uniqueEndorserObjectIds = Array.from(
    new Set(normalizedEndorsements.flatMap((entry) => entry.endorsers))
  )
    .filter((eid) => mongoose.isValidObjectId(eid))
    .map((eid) => new mongoose.Types.ObjectId(eid));

  const rawTestimonials = user.testimonials ?? [];
  const uniqueTestimonialAuthorIds = Array.from(
    new Set(rawTestimonials.map((t) => t.authorId.toString()))
  )
    .filter((aid) => mongoose.isValidObjectId(aid))
    .map((aid) => new mongoose.Types.ObjectId(aid));

  const [
    teamAgg,
    endorserDocs,
    testimonialAuthors,
    profileCommunityMemberships,
    sessionCommunityMemberships,
    profileEventsRaw,
  ] = await Promise.all([
    activeProjectIds.length > 0
      ? TeamMember.aggregate<LeanTeamCountAgg>([
          {
            $match: {
              projectId: { $in: activeProjectIds },
              removedAt: { $exists: false },
            },
          },
          { $group: { _id: "$projectId", count: { $sum: 1 } } },
        ])
      : Promise.resolve<LeanTeamCountAgg[]>([]),
    uniqueEndorserObjectIds.length > 0
      ? User.find({ _id: { $in: uniqueEndorserObjectIds } })
          .select("name")
          .lean<LeanEndorserName[]>()
      : Promise.resolve<LeanEndorserName[]>([]),
    uniqueTestimonialAuthorIds.length > 0
      ? User.find({ _id: { $in: uniqueTestimonialAuthorIds } })
          .select("name avatar")
          .lean<LeanAuthorSummary[]>()
      : Promise.resolve<LeanAuthorSummary[]>([]),
    CommunityMember.find({ userId: user._id })
      .select("communityId role")
      .lean<LeanCommunityMembership[]>(),
    !isOwnProfile && sessionUser
      ? CommunityMember.find({ userId: sessionUser._id })
          .select("communityId")
          .lean<LeanCommunityIdRef[]>()
      : Promise.resolve<LeanCommunityIdRef[]>([]),
    CommunityEvent.find({
      $or: [{ hostId: user._id }, { attendees: user._id }],
    })
      .select("communityId title format startsAt hostId attendees")
      .sort({ startsAt: -1 })
      .limit(30)
      .lean<LeanCommunityEvent[]>(),
  ]);

  const communityIdsToFetch = Array.from(
    new Set([
      ...profileCommunityMemberships.map((m) => m.communityId.toString()),
      ...profileEventsRaw.map((e) => e.communityId.toString()),
    ])
  )
    .filter((cid) => mongoose.isValidObjectId(cid))
    .map((cid) => new mongoose.Types.ObjectId(cid));

  const communities =
    communityIdsToFetch.length > 0
      ? await Community.find({ _id: { $in: communityIdsToFetch } })
          .select("name slug domain location isPrivate creatorId")
          .lean<LeanCommunity[]>()
      : [];

  const communityMap = new Map<string, LeanCommunity>(
    communities.map((c) => [c._id.toString(), c])
  );

  const sessionCommunityIdSet = new Set<string>(
    sessionCommunityMemberships.map((m) => m.communityId.toString())
  );

  const canViewCommunity = (community: LeanCommunity): boolean => {
    if (!community.isPrivate) return true;
    if (isOwnProfile) return true;
    if (!currentUserId) return false;
    return (
      sessionCommunityIdSet.has(community._id.toString()) ||
      community.creatorId.toString() === currentUserId
    );
  };

  const visibleCommunities = profileCommunityMemberships
    .map((membership) => {
      const community = communityMap.get(membership.communityId.toString());
      if (!community || !canViewCommunity(community)) return null;
      return {
        id: community._id.toString(),
        name: community.name,
        slug: community.slug,
        domain: community.domain,
        location: community.location,
        isPrivate: community.isPrivate,
        role: membership.role,
      };
    })
    .filter(
      (
        item
      ): item is {
        id: string;
        name: string;
        slug: string;
        domain: string;
        location: string | undefined;
        isPrivate: boolean;
        role: CommunityMemberRole;
      } => item !== null
    );

  const visibleEvents = profileEventsRaw
    .map((event) => {
      const community = communityMap.get(event.communityId.toString());
      if (!community || !canViewCommunity(community)) return null;
      const isHost = event.hostId.toString() === userIdStr;
      return {
        id: event._id.toString(),
        title: event.title,
        format: event.format,
        startsAt: event.startsAt,
        isHost,
        communityName: community.name,
        communitySlug: community.slug,
      };
    })
    .filter(
      (
        item
      ): item is {
        id: string;
        title: string;
        format: CommunityEventFormat;
        startsAt: Date;
        isHost: boolean;
        communityName: string;
        communitySlug: string;
      } => item !== null
    )
    .slice(0, 6);

  const testimonialAuthorMap = new Map<string, LeanAuthorSummary>(
    testimonialAuthors.map((author) => [author._id.toString(), author])
  );

  const testimonialItems: ProfileTestimonialItem[] = [...rawTestimonials]
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )
    .map((entry, idx) => {
      const authorIdStr = entry.authorId.toString();
      const author = testimonialAuthorMap.get(authorIdStr);
      return {
        id: entry._id?.toString() ?? `${authorIdStr}-${idx}`,
        authorId: authorIdStr,
        authorName: author?.name || "Builder",
        authorAvatar: author?.avatar,
        relation: entry.relation,
        text: entry.text,
        createdAt: new Date(entry.createdAt).toISOString(),
      };
    });

  const sharesCommunity =
    !isOwnProfile &&
    Boolean(sessionUser) &&
    profileCommunityMemberships.some((m) =>
      sessionCommunityIdSet.has(m.communityId.toString())
    );

  const teamCountMap = new Map<string, number>(
    teamAgg.map((row) => [row._id.toString(), row.count])
  );

  const endorserNames: Record<string, string> = {};
  for (const doc of endorserDocs) {
    endorserNames[doc._id.toString()] = doc.name;
  }

  let canEndorse = false;
  if (!isOwnProfile && sessionUser) {
    canEndorse = visibleProjects.some(
      (p) =>
        p.status !== "CANCELLED" && sessionProjectIds.has(p._id.toString())
    );
  }

  const canLeaveTestimonial = Boolean(
    !isOwnProfile && sessionUser && (canEndorse || sharesCommunity)
  );

  const totalEndorsements = normalizedEndorsements.reduce(
    (sum, entry) => sum + entry.endorsers.length,
    0
  );

  const topEndorsedSkills = normalizedEndorsements
    .filter((entry) => entry.endorsers.length > 0)
    .sort((a, b) => b.endorsers.length - a.endorsers.length)
    .slice(0, 6);

  const maxEndorsementCount =
    topEndorsedSkills.length > 0 ? topEndorsedSkills[0].endorsers.length : 1;

  const githubHref = safeExternalUrl(user.githubUrl);
  const linkedinHref = safeExternalUrl(user.linkedinUrl);
  const skills = user.skills ?? [];
  const domains = user.domains ?? [];
  const badges = user.badges ?? [];
  const activeTeamTotal = activeOwned.length + activeMemberships.length;
  const points = user.points ?? 0;

  return (
    <div className="mx-auto max-w-[1120px] space-y-8 px-1 py-4 sm:py-6">
      {/* Profile Header Card */}
      <section className="rounded-2xl border border-[#e5e5e0] bg-white p-6 sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
          <Avatar className="h-20 w-20 shrink-0 border border-[#e5e5e0] sm:h-24 sm:w-24">
            <AvatarImage src={user.avatar || ""} alt={user.name} />
            <AvatarFallback className="bg-[#f4f4f0] font-display text-2xl font-medium text-[#111113] sm:text-3xl">
              {user.name[0]}
            </AvatarFallback>
          </Avatar>

          <div className="min-w-0 flex-1 space-y-4">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-display text-[clamp(1.75rem,3.5vw,2.5rem)] font-normal leading-[1.06] tracking-[-0.03em] text-[#111113]">
                    {user.name}
                  </h1>
                  {user.plan === "PRO" ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#fde68a] bg-[#fffbeb] px-2.5 py-0.5 text-[11px] font-semibold text-[#b45309]">
                      <Crown className="h-3 w-3" /> Pro
                    </span>
                  ) : isOwnProfile ? (
                    <Link
                      href="/pricing"
                      className="inline-flex items-center gap-1 rounded-full border border-[#e5e5e0] bg-[#fafaf8] px-2.5 py-0.5 text-[11px] font-medium text-[#56565c] transition-colors hover:border-[#1d4ed8]/40 hover:text-[#1d4ed8]"
                    >
                      <Sparkles className="h-3 w-3" /> Free · Upgrade
                    </Link>
                  ) : (
                    <span className="inline-flex items-center rounded-full border border-[#e5e5e0] bg-[#f4f4f0] px-2.5 py-0.5 text-[11px] font-medium text-[#56565c]">
                      Free
                    </span>
                  )}
                </div>

                {user.bio && (
                  <p className="max-w-[60ch] text-[15px] leading-[1.6] text-[#56565c]">
                    {user.bio}
                  </p>
                )}
              </div>

              {isOwnProfile && (
                <Link
                  href="/profile/edit"
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full border border-[#e5e5e0] bg-[#111113] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#1d4ed8]"
                >
                  <Edit className="h-3.5 w-3.5" /> Edit profile
                </Link>
              )}
            </div>

            {/* Links */}
            {(githubHref || linkedinHref) && (
              <div className="flex flex-wrap items-center gap-3">
                {githubHref && (
                  <a
                    href={githubHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#e5e5e0] bg-[#fafaf8] px-3 py-1 text-[13px] font-medium text-[#111113] transition-colors hover:border-[#1d4ed8]/40 hover:text-[#1d4ed8]"
                  >
                    <Globe className="h-3.5 w-3.5" /> GitHub
                    <ArrowUpRight className="h-3 w-3 text-[#56565c]" />
                  </a>
                )}
                {linkedinHref && (
                  <a
                    href={linkedinHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#e5e5e0] bg-[#fafaf8] px-3 py-1 text-[13px] font-medium text-[#111113] transition-colors hover:border-[#1d4ed8]/40 hover:text-[#1d4ed8]"
                  >
                    <LinkIcon className="h-3.5 w-3.5" /> LinkedIn
                    <ArrowUpRight className="h-3 w-3 text-[#56565c]" />
                  </a>
                )}
              </div>
            )}

            {/* Domains & Badges */}
            {(domains.length > 0 || badges.length > 0) && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {domains.map((domain) => (
                  <span
                    key={domain}
                    className="rounded-full bg-[#f4f4f0] px-2.5 py-0.5 text-[12px] font-medium text-[#111113]"
                  >
                    {domain}
                  </span>
                ))}
                {badges.map((badge) => (
                  <span
                    key={badge}
                    className="inline-flex items-center gap-1 rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-2.5 py-0.5 text-[12px] font-medium text-[#1d4ed8]"
                  >
                    <Award className="h-3 w-3" />
                    {badge}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Compact 4-stat summary strip */}
      <section className="grid grid-cols-2 divide-y divide-[#e5e5e0] border-y border-[#e5e5e0] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="px-4 py-5 sm:px-6 sm:first:pl-2">
          <div className="font-mono text-2xl font-medium tracking-[-0.02em] text-[#111113] tabular">
            {portfolioProjects.length}
          </div>
          <div className="mt-1 text-[12px] font-medium text-[#56565c]">
            Shipped builds
          </div>
        </div>
        <div className="px-4 py-5 sm:px-6">
          <div className="font-mono text-2xl font-medium tracking-[-0.02em] text-[#111113] tabular">
            {activeTeamTotal}
          </div>
          <div className="mt-1 text-[12px] font-medium text-[#56565c]">
            Active teams
          </div>
        </div>
        <div className="px-4 py-5 sm:px-6">
          <div className="font-mono text-2xl font-medium tracking-[-0.02em] text-[#111113] tabular">
            {totalEndorsements}
          </div>
          <div className="mt-1 text-[12px] font-medium text-[#56565c]">
            Total endorsements
          </div>
        </div>
        <div className="px-4 py-5 sm:px-6 sm:last:pr-2">
          <div className="font-mono text-2xl font-medium tracking-[-0.02em] text-[#111113] tabular">
            {points}
          </div>
          <div className="mt-1 text-[12px] font-medium text-[#56565c]">
            Builder points
          </div>
        </div>
      </section>

      {/* Skills & Endorsements */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-[22px] font-normal tracking-[-0.02em] text-[#111113]">
            Skills &amp; endorsements
          </h2>
          <span className="font-mono text-[12px] text-[#56565c] tabular">
            {skills.length} {skills.length === 1 ? "skill" : "skills"} ·{" "}
            {totalEndorsements}{" "}
            {totalEndorsements === 1 ? "endorsement" : "endorsements"}
          </span>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-[#e5e5e0] bg-white p-5 sm:p-6 lg:col-span-2">
            <ProfileSkills
              userId={userIdStr}
              skills={skills}
              endorsements={normalizedEndorsements}
              endorserNames={endorserNames}
              currentUserId={currentUserId}
              currentUserName={sessionUser?.name}
              isOwnProfile={isOwnProfile}
              canEndorse={canEndorse}
            />
          </div>

          {/* Endorsements summary tile */}
          <aside className="rounded-2xl border border-[#e5e5e0] bg-[#fafaf8] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[14px] font-semibold text-[#111113]">
                Endorsements
              </h3>
              <span className="rounded-full border border-[#e5e5e0] bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-[#111113] tabular">
                {totalEndorsements}
              </span>
            </div>

            {topEndorsedSkills.length === 0 ? (
              <p className="mt-4 text-[13px] leading-[1.55] text-[#56565c]">
                No peer endorsements yet. Teammates who share an active project
                can endorse skills here.
              </p>
            ) : (
              <ul className="mt-4 space-y-3.5">
                {topEndorsedSkills.map((entry) => {
                  const count = entry.endorsers.length;
                  const pct = Math.max(
                    8,
                    Math.round((count / maxEndorsementCount) * 100)
                  );
                  const names = entry.endorsers.map(
                    (eid) => endorserNames[eid] || "Builder"
                  );
                  const namesPreview =
                    names.length <= 3
                      ? names.join(", ")
                      : `${names.slice(0, 3).join(", ")} +${names.length - 3}`;

                  return (
                    <li key={entry.skill} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[13px]">
                        <span className="truncate font-medium text-[#111113]">
                          {entry.skill}
                        </span>
                        <span className="shrink-0 font-mono text-[12px] font-medium text-[#1d4ed8] tabular">
                          {count}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e5e5e0]">
                        <div
                          className="h-full rounded-full bg-[#1d4ed8] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p
                        className="truncate text-[11px] text-[#56565c]"
                        title={`Endorsed by ${names.join(", ")}`}
                      >
                        {namesPreview}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>
        </div>
      </section>

      {/* Activity Heatmap */}
      <div>
        <ActivityHeatmap userId={userIdStr} />
      </div>

      {/* Portfolio Showcase (COMPLETED) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-[22px] font-normal tracking-[-0.02em] text-[#111113]">
            Portfolio showcase
          </h2>
          <span className="font-mono text-[12px] text-[#56565c] tabular">
            {portfolioProjects.length}{" "}
            {portfolioProjects.length === 1 ? "shipped build" : "shipped builds"}
          </span>
        </div>

        {portfolioProjects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#d4d4ce] bg-[#fafaf8] px-6 py-10 text-center">
            <p className="text-[14px] text-[#56565c]">
              No completed builds in the portfolio yet.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {portfolioProjects.map((p) => {
              const pId = p._id.toString();
              const cover =
                p.gallery && p.gallery.length > 0
                  ? safeExternalUrl(p.gallery[0])
                  : null;
              return (
                <Link
                  key={pId}
                  href={`/projects/${pId}`}
                  className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#e5e5e0] bg-white transition-all duration-200 hover:border-[#1d4ed8]/45 hover:shadow-[0_12px_32px_-16px_rgba(17,17,19,0.16)]"
                >
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={cover}
                      alt={p.title}
                      className="h-40 w-full border-b border-[#e5e5e0] object-cover"
                    />
                  ) : (
                    <div className="flex h-36 w-full items-center justify-center border-b border-[#e5e5e0] bg-[#f4f4f0]">
                      <span className="font-display text-3xl font-normal text-[#56565c]/60">
                        {p.title[0]}
                      </span>
                    </div>
                  )}

                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-[#f4f4f0] px-2.5 py-0.5 text-[11px] font-medium text-[#111113]">
                        {p.domain}
                      </span>
                      <span className="rounded-full border border-[#cbd5e1] bg-[#f1f5f9] px-2.5 py-0.5 text-[11px] font-semibold text-[#334155]">
                        Shipped
                      </span>
                    </div>

                    <h3 className="mt-3 text-[16px] font-semibold leading-snug text-[#111113] transition-colors group-hover:text-[#1d4ed8]">
                      {p.title}
                    </h3>
                    <p className="mt-1.5 line-clamp-2 flex-1 text-[13px] leading-[1.55] text-[#56565c]">
                      {p.description}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-2 pt-3 border-t border-[#e5e5e0]">
                      {p.githubUrl && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#fafaf8] px-2.5 py-0.5 text-[11px] font-medium text-[#56565c] border border-[#e5e5e0]">
                          <Globe className="h-3 w-3" /> Code
                        </span>
                      )}
                      {p.demoUrl && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#fafaf8] px-2.5 py-0.5 text-[11px] font-medium text-[#56565c] border border-[#e5e5e0]">
                          <LinkIcon className="h-3 w-3" /> Demo
                        </span>
                      )}
                      <span className="ml-auto inline-flex items-center gap-1 text-[12px] font-medium text-[#111113] group-hover:text-[#1d4ed8]">
                        View <ArrowUpRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Active Projects & Team Memberships */}
      <div className="grid gap-6 md:grid-cols-2">
        <section className="space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-[22px] font-normal tracking-[-0.02em] text-[#111113]">
              Active projects
            </h2>
            <span className="font-mono text-[12px] text-[#56565c] tabular">
              {activeOwned.length} leading
            </span>
          </div>

          {activeOwned.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#d4d4ce] bg-[#fafaf8] px-5 py-8 text-center text-[13px] text-[#56565c]">
              No active projects being led.
            </div>
          ) : (
            <div className="space-y-3">
              {activeOwned.map((p) => {
                const pId = p._id.toString();
                const count = teamCountMap.get(pId) ?? 0;
                const statusMeta = STATUS_META[p.status] ?? {
                  label: p.status,
                  className: "border-[#e5e5e0] bg-[#f4f4f0] text-[#334155]",
                };

                return (
                  <Link
                    key={pId}
                    href={`/projects/${pId}`}
                    className="group flex items-center justify-between gap-4 rounded-2xl border border-[#e5e5e0] bg-white p-4 transition-all duration-150 hover:border-[#1d4ed8]/45 hover:bg-[#fafaf8]"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="truncate text-[15px] font-semibold text-[#111113] transition-colors group-hover:text-[#1d4ed8]">
                        {p.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#56565c]">
                        <span>{p.domain}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-mono tabular">
                          <Users className="h-3 w-3" />
                          {count}/{p.teamSizeMax} seats
                        </span>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.className}`}
                    >
                      {statusMeta.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        <section className="space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-[22px] font-normal tracking-[-0.02em] text-[#111113]">
              Team memberships
            </h2>
            <span className="font-mono text-[12px] text-[#56565c] tabular">
              {activeMemberships.length} joined
            </span>
          </div>

          {activeMemberships.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#d4d4ce] bg-[#fafaf8] px-5 py-8 text-center text-[13px] text-[#56565c]">
              Not currently on any teams.
            </div>
          ) : (
            <div className="space-y-3">
              {activeMemberships.map((p) => {
                const pId = p._id.toString();
                const count = teamCountMap.get(pId) ?? 0;
                const statusMeta = STATUS_META[p.status] ?? {
                  label: p.status,
                  className: "border-[#e5e5e0] bg-[#f4f4f0] text-[#334155]",
                };

                return (
                  <Link
                    key={pId}
                    href={`/projects/${pId}`}
                    className="group flex items-center justify-between gap-4 rounded-2xl border border-[#e5e5e0] bg-white p-4 transition-all duration-150 hover:border-[#1d4ed8]/45 hover:bg-[#fafaf8]"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="truncate text-[15px] font-semibold text-[#111113] transition-colors group-hover:text-[#1d4ed8]">
                        {p.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#56565c]">
                        <span>{p.domain}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-mono tabular">
                          <Users className="h-3 w-3" />
                          {count}/{p.teamSizeMax} seats
                        </span>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.className}`}
                    >
                      {statusMeta.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Communities & Events */}
      <div className="grid gap-6 md:grid-cols-2">
        <section className="space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-[22px] font-normal tracking-[-0.02em] text-[#111113]">
              Communities
            </h2>
            <span className="font-mono text-[12px] text-[#56565c] tabular">
              {visibleCommunities.length} joined
            </span>
          </div>

          {visibleCommunities.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#d4d4ce] bg-[#fafaf8] px-5 py-8 text-center text-[13px] text-[#56565c]">
              {isOwnProfile
                ? "No communities joined yet."
                : "No public communities joined yet."}
            </div>
          ) : (
            <div className="space-y-3">
              {visibleCommunities.map((community) => {
                const roleMeta = COMMUNITY_ROLE_META[community.role];
                return (
                  <Link
                    key={community.id}
                    href={`/communities/${community.slug}`}
                    className="group flex items-center justify-between gap-4 rounded-2xl border border-[#e5e5e0] bg-white p-4 transition-all duration-150 hover:border-[#1d4ed8]/45 hover:bg-[#fafaf8]"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-[15px] font-semibold text-[#111113] transition-colors group-hover:text-[#1d4ed8]">
                          {community.name}
                        </p>
                        {community.isPrivate && (
                          <Lock
                            className="h-3.5 w-3.5 shrink-0 text-[#56565c]"
                            aria-label="Private community"
                          />
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#56565c]">
                        <span>{community.domain}</span>
                        {community.location && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{community.location}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${roleMeta.className}`}
                    >
                      {roleMeta.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        <section className="space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-[22px] font-normal tracking-[-0.02em] text-[#111113]">
              Events
            </h2>
            <span className="font-mono text-[12px] text-[#56565c] tabular">
              {visibleEvents.length} recent
            </span>
          </div>

          {visibleEvents.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#d4d4ce] bg-[#fafaf8] px-5 py-8 text-center text-[13px] text-[#56565c]">
              No community events hosted or attended yet.
            </div>
          ) : (
            <div className="space-y-3">
              {visibleEvents.map((event) => {
                const dateLabel = EVENT_DATE_FORMATTER.format(
                  new Date(event.startsAt)
                );
                return (
                  <Link
                    key={event.id}
                    href={`/communities/${event.communitySlug}`}
                    className="group flex items-center justify-between gap-4 rounded-2xl border border-[#e5e5e0] bg-white p-4 transition-all duration-150 hover:border-[#1d4ed8]/45 hover:bg-[#fafaf8]"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="truncate text-[15px] font-semibold text-[#111113] transition-colors group-hover:text-[#1d4ed8]">
                        {event.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#56565c]">
                        <span className="rounded-full bg-[#f4f4f0] px-2 py-0.5 text-[11px] font-medium text-[#111113]">
                          {EVENT_FORMAT_LABEL[event.format]}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono tabular">
                          <Calendar className="h-3 w-3" />
                          {dateLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{event.communityName}</span>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        event.isHost
                          ? "border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8]"
                          : "border-[#e5e5e0] bg-[#f4f4f0] text-[#111113]"
                      }`}
                    >
                      {event.isHost ? "Hosted" : "Attending"}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Teammate Testimonials */}
      <ProfileTestimonials
        targetUserId={userIdStr}
        targetUserName={user.name}
        testimonials={testimonialItems}
        currentUserId={currentUserId}
        isOwnProfile={isOwnProfile}
        canLeaveTestimonial={canLeaveTestimonial}
      />
    </div>
  );
}
