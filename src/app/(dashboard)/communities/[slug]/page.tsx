import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongoose";
import { safeTimingEqual, sameObjectId } from "@/lib/auth-guards";
import { normalizeQueryParam } from "@/lib/validation";
import {
  Community,
  CommunityEvent,
  CommunityMember,
  Project,
  TeamMember,
  User,
  type CommunityEventFormat,
  type CommunityMemberRole,
} from "@/lib/models";
import type { IProjectHackathon, ProjectType } from "@/lib/models/Project";
import {
  CommunityHub,
  type CommunityHubAnnouncement,
  type CommunityHubBuild,
  type CommunityHubEvent,
  type CommunityHubMember,
  type LinkableProjectOption,
} from "@/components/community/community-hub";

export const dynamic = "force-dynamic";

interface LeanCreatorRef {
  _id: mongoose.Types.ObjectId;
  name?: string;
  avatar?: string;
}

interface LeanCommunityDoc {
  _id: mongoose.Types.ObjectId;
  name: string;
  slug: string;
  tagline: string;
  description: string;
  domain: string;
  location: string;
  tags?: string[];
  rules?: string[];
  isPrivate: boolean;
  inviteCode?: string;
  pinnedAnnouncement?: {
    title: string;
    body: string;
    authorId?: mongoose.Types.ObjectId | null;
    updatedAt?: Date;
  } | null;
  creatorId: LeanCreatorRef | null;
  createdAt: Date;
}

interface LeanEventDoc {
  _id: mongoose.Types.ObjectId;
  title: string;
  description: string;
  format: CommunityEventFormat;
  location: string;
  startsAt: Date;
  endsAt?: Date;
  maxAttendees?: number;
  attendees: mongoose.Types.ObjectId[];
  hostId: LeanCreatorRef | null;
}

interface LeanMemberDoc {
  userId: {
    _id: mongoose.Types.ObjectId;
    name?: string;
    avatar?: string;
    bio?: string;
    skills?: string[];
  } | null;
  role: CommunityMemberRole;
  createdAt: Date;
}

interface LeanBuildDoc {
  _id: mongoose.Types.ObjectId;
  title: string;
  description: string;
  domain: string;
  status: string;
  requiredSkills?: string[];
  projectType?: ProjectType;
  hackathon?: IProjectHackathon;
  ownerId: LeanCreatorRef | null;
}

const ROLE_SORT_WEIGHT: Record<CommunityMemberRole, number> = {
  ADMIN: 0,
  MODERATOR: 1,
  MEMBER: 2,
};

export default async function CommunityDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ invite?: string | string[] }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const normalizedSlug = slug.trim().toLowerCase();

  await connectDB();

  const rawCommunity = await Community.findOne({ slug: normalizedSlug })
    .populate("creatorId", "name avatar")
    .lean();

  if (!rawCommunity) {
    notFound();
  }

  const community = rawCommunity as unknown as LeanCommunityDoc;
  const creatorIdStr = community.creatorId?._id?.toString() ?? "";

  const session = await auth();
  let viewerId: mongoose.Types.ObjectId | null = null;
  if (session?.user?.email) {
    const userDoc = await User.findOne({ email: session.user.email })
      .select("_id")
      .lean();
    if (userDoc) viewerId = userDoc._id;
  }

  const viewerIdStr = viewerId ? viewerId.toString() : null;
  const viewerMembership = viewerId
    ? await CommunityMember.findOne({
        communityId: community._id,
        userId: viewerId,
      })
        .select("role")
        .lean()
    : null;

  const isCreator = sameObjectId(viewerId, community.creatorId?._id);
  const viewerRole: CommunityMemberRole | null = viewerMembership?.role ?? null;
  const isMember = Boolean(viewerRole);

  const incomingInvite = normalizeQueryParam(sp.invite, 128);
  const storedInvite = (community.inviteCode ?? "").trim();
  const hasValidInvite = Boolean(
    community.isPrivate &&
      incomingInvite &&
      storedInvite &&
      safeTimingEqual(incomingInvite, storedInvite)
  );

  if (community.isPrivate && !isCreator && !isMember && !hasValidInvite) {
    notFound();
  }

  const isPrivatePreviewOnly = community.isPrivate && !isCreator && !isMember && hasValidInvite;
  const memberCount = await CommunityMember.countDocuments({ communityId: community._id });
  const serverNowMs = new Date().getTime();

  let events: CommunityHubEvent[] = [];
  let builds: CommunityHubBuild[] = [];
  let members: CommunityHubMember[] = [];
  let linkableProjects: LinkableProjectOption[] = [];
  let pinnedAnnouncement: CommunityHubAnnouncement | null = null;

  if (!isPrivatePreviewOnly) {
    const viewerTeamProjectIds = viewerId
      ? (
          await TeamMember.find({ userId: viewerId, removedAt: { $exists: false } })
            .select("projectId")
            .lean()
        ).map((m) => m.projectId)
      : [];

    const buildFilter: Record<string, unknown> = viewerId
      ? {
          communityId: community._id,
          $or: [
            { isPrivate: { $ne: true } },
            { ownerId: viewerId },
            ...(viewerTeamProjectIds.length > 0
              ? [{ _id: { $in: viewerTeamProjectIds } }]
              : []),
          ],
        }
      : {
          communityId: community._id,
          isPrivate: { $ne: true },
        };

    const [rawEvents, rawMembers, rawBuilds, rawOwnedProjects] = await Promise.all([
      CommunityEvent.find({ communityId: community._id })
        .populate("hostId", "name avatar")
        .sort({ startsAt: 1 })
        .lean(),
      CommunityMember.find({ communityId: community._id })
        .populate("userId", "name avatar bio skills")
        .sort({ createdAt: 1 })
        .lean(),
      Project.find(buildFilter)
        .select("title description domain status requiredSkills projectType hackathon ownerId")
        .populate("ownerId", "name avatar")
        .sort({ createdAt: -1 })
        .lean(),
      viewerId && isMember
        ? Project.find({
            ownerId: viewerId,
            communityId: { $ne: community._id },
            ...(community.isPrivate ? {} : { isPrivate: { $ne: true } }),
          })
            .select("title domain status")
            .sort({ createdAt: -1 })
            .lean()
        : Promise.resolve([]),
    ]);

    events = (rawEvents as unknown as LeanEventDoc[]).map((ev) => ({
      id: ev._id.toString(),
      title: ev.title,
      description: ev.description,
      format: ev.format,
      location: ev.location,
      startsAt: ev.startsAt.toISOString(),
      endsAt: ev.endsAt ? ev.endsAt.toISOString() : null,
      maxAttendees: ev.maxAttendees ?? null,
      attendeeCount: ev.attendees?.length ?? 0,
      isGoing: Boolean(
        viewerIdStr && ev.attendees?.some((a) => a.toString() === viewerIdStr)
      ),
      host: {
        id: ev.hostId?._id?.toString() ?? "",
        name: ev.hostId?.name ?? "Host",
        avatar: ev.hostId?.avatar ?? "",
      },
    }));

    members = (rawMembers as unknown as LeanMemberDoc[])
      .filter((m): m is LeanMemberDoc & { userId: NonNullable<LeanMemberDoc["userId"]> } =>
        Boolean(m.userId)
      )
      .map((m) => {
        const memberUserId = m.userId._id.toString();
        return {
          userId: memberUserId,
          name: m.userId.name ?? "Builder",
          avatar: m.userId.avatar ?? "",
          bio: m.userId.bio ?? "",
          skills: m.userId.skills ?? [],
          role: m.role,
          joinedAt: m.createdAt.toISOString(),
          isCreator: memberUserId === creatorIdStr,
        };
      })
      .sort((a, b) => {
        if (a.isCreator && !b.isCreator) return -1;
        if (!a.isCreator && b.isCreator) return 1;
        return ROLE_SORT_WEIGHT[a.role] - ROLE_SORT_WEIGHT[b.role];
      });

    builds = (rawBuilds as unknown as LeanBuildDoc[]).map((b) => ({
      id: b._id.toString(),
      title: b.title,
      description: b.description,
      domain: b.domain,
      status: b.status,
      requiredSkills: b.requiredSkills ?? [],
      projectType: b.projectType === "HACKATHON" ? "HACKATHON" : "PROJECT",
      hackathon: b.hackathon
        ? {
            eventName: b.hackathon.eventName,
            track: b.hackathon.track,
            prizeOrGoal: b.hackathon.prizeOrGoal,
          }
        : undefined,
      owner: {
        id: b.ownerId?._id?.toString() ?? "",
        name: b.ownerId?.name ?? "Builder",
        avatar: b.ownerId?.avatar ?? "",
      },
    }));

    linkableProjects = rawOwnedProjects.map((p) => ({
      id: p._id.toString(),
      title: p.title,
      domain: p.domain,
      status: p.status,
    }));

    const rawAnnouncement = community.pinnedAnnouncement;
    if (rawAnnouncement?.title && rawAnnouncement?.body) {
      const authorIdStr = rawAnnouncement.authorId?.toString() ?? "";
      let authorName =
        members.find((m) => m.userId === authorIdStr)?.name ??
        (authorIdStr && authorIdStr === creatorIdStr
          ? community.creatorId?.name
          : undefined);

      if (!authorName && rawAnnouncement.authorId) {
        const authorDoc = await User.findById(rawAnnouncement.authorId)
          .select("name")
          .lean();
        authorName = authorDoc?.name;
      }

      const updatedAtDate = rawAnnouncement.updatedAt
        ? new Date(rawAnnouncement.updatedAt)
        : community.createdAt;

      pinnedAnnouncement = {
        title: rawAnnouncement.title,
        body: rawAnnouncement.body,
        authorName: authorName ?? "Community lead",
        updatedAt: updatedAtDate.toISOString(),
      };
    }
  }

  return (
    <CommunityHub
      community={{
        id: community._id.toString(),
        name: community.name,
        slug: community.slug,
        tagline: community.tagline,
        description: community.description,
        domain: community.domain,
        location: community.location || "Online",
        tags: community.tags ?? [],
        rules: isPrivatePreviewOnly ? [] : (community.rules ?? []),
        isPrivate: community.isPrivate,
        inviteCode: viewerRole === "ADMIN" ? community.inviteCode : undefined,
        pinnedAnnouncement,
        createdAt: community.createdAt.toISOString(),
        creator: {
          id: creatorIdStr,
          name: community.creatorId?.name ?? "Community lead",
          avatar: community.creatorId?.avatar ?? "",
        },
      }}
      viewer={{
        id: viewerIdStr,
        isAuthenticated: Boolean(viewerId),
        role: viewerRole,
        isCreator,
        validInviteCode: hasValidInvite ? incomingInvite : undefined,
      }}
      events={events}
      builds={builds}
      members={members}
      memberCount={memberCount}
      linkableProjects={linkableProjects}
      isPrivatePreviewOnly={isPrivatePreviewOnly}
      serverNowMs={serverNowMs}
    />
  );
}
