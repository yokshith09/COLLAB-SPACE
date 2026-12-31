import type { Metadata } from "next";
import mongoose from "mongoose";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongoose";
import { User, Project, TeamMember, Application, Message, CommunityMember } from "@/lib/models";
import type { ProjectResourceKind } from "@/lib/models/Project";
import { stripMarkdown, truncateText } from "@/lib/share";
import { notFound } from "next/navigation";
import { ProjectDetail } from "@/components/project/project-detail";

export const dynamic = "force-dynamic";

const FALLBACK_METADATA: Metadata = {
  title: "Project — CollabSpace",
  description: "Explore open builder projects and form teams on CollabSpace.",
  openGraph: {
    title: "Project — CollabSpace",
    description: "Explore open builder projects and form teams on CollabSpace.",
    type: "website",
    siteName: "CollabSpace",
  },
  twitter: {
    card: "summary_large_image",
    title: "Project — CollabSpace",
    description: "Explore open builder projects and form teams on CollabSpace.",
  },
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id: projectId } = await params;

  if (!mongoose.isValidObjectId(projectId)) {
    return FALLBACK_METADATA;
  }

  try {
    await connectDB();
    const raw = await Project.findById(projectId)
      .select("title problemStatement domain isPrivate ownerId")
      .populate("ownerId", "name")
      .lean();

    if (!raw) return FALLBACK_METADATA;

    const p = raw as unknown as {
      title: string;
      problemStatement?: string;
      domain?: string;
      isPrivate?: boolean;
      ownerId?: { name?: string };
    };

    // Never leak private project metadata
    if (p.isPrivate) return FALLBACK_METADATA;

    const ownerName = p.ownerId?.name?.trim() || "a builder";
    const domain = p.domain?.trim() || "Software";
    const problemExcerpt = stripMarkdown(p.problemStatement ?? "");
    const title = `${p.title} — CollabSpace`;
    const description = truncateText(
      problemExcerpt
        ? `${domain} project by ${ownerName}. ${problemExcerpt}`
        : `${domain} project by ${ownerName} on CollabSpace.`,
      160
    );

    return {
      title,
      description,
      openGraph: {
        title,
        description,
        type: "website",
        siteName: "CollabSpace",
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
      },
    };
  } catch {
    return FALLBACK_METADATA;
  }
}

interface LeanUserRef {
  _id: mongoose.Types.ObjectId;
  name: string;
  avatar?: string;
  bio?: string;
  skills?: string[];
  githubUrl?: string;
  linkedinUrl?: string;
  lastLoginAt?: Date;
}

interface LeanCommunityRef {
  _id: mongoose.Types.ObjectId;
  name: string;
  slug: string;
  domain: string;
  isPrivate?: boolean;
}

interface LeanProject {
  _id: mongoose.Types.ObjectId;
  title: string;
  description: string;
  problemStatement: string;
  requiredSkills?: string[];
  teamSizeMax: number;
  status: string;
  deadline?: Date;
  isPrivate: boolean;
  inviteCode?: string;
  githubUrl?: string;
  demoUrl?: string;
  gallery?: string[];
  openRoles?: Array<{
    _id?: mongoose.Types.ObjectId;
    title: string;
    count: number;
    filled: number;
    skills?: string[];
    note?: string;
  }>;
  commitment?: {
    hoursPerWeek?: string;
    timezone?: string;
    cadence?: string;
    communication?: string;
  };
  resources?: Array<{
    _id?: mongoose.Types.ObjectId;
    label: string;
    url: string;
    kind?: ProjectResourceKind;
  }>;
  screeningQuestions?: string[];
  updates?: Array<{
    _id?: mongoose.Types.ObjectId;
    title: string;
    body: string;
    authorId?: mongoose.Types.ObjectId;
    createdAt: Date;
  }>;
  domain: string;
  projectType?: string;
  hackathon?: {
    eventName?: string;
    track?: string;
    prizeOrGoal?: string;
  };
  createdAt: Date;
  ownerId: LeanUserRef;
  communityId?: LeanCommunityRef | null;
}

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: projectId } = await params;

  if (!mongoose.isValidObjectId(projectId)) {
    notFound();
  }

  const [session] = await Promise.all([auth(), connectDB()]);

  // Parallel fetch core project, active team, latest message, and current user
  const [rawProject, teamMembers, lastMsg, dbUser] = await Promise.all([
    Project.findById(projectId)
      .populate("ownerId", "name avatar lastLoginAt")
      .populate("communityId", "name slug domain isPrivate")
      .lean(),
    TeamMember.find({ projectId, removedAt: { $exists: false } })
      .populate("userId", "name avatar skills")
      .lean(),
    Message.findOne({ projectId })
      .sort({ createdAt: -1 })
      .select("createdAt")
      .lean(),
    session?.user?.email
      ? User.findOne({ email: session.user.email })
          .select("name email avatar skills")
          .lean()
      : Promise.resolve(null),
  ]);

  if (!rawProject) notFound();

  const p = rawProject as unknown as LeanProject;
  if (!p.ownerId || !p.ownerId._id) {
    notFound();
  }
  const currentUserId = dbUser ? dbUser._id.toString() : null;
  const isOwner = Boolean(currentUserId && currentUserId === p.ownerId._id.toString());

  const team = (
    teamMembers as unknown as Array<{
      _id: mongoose.Types.ObjectId;
      role: string;
      userId: LeanUserRef;
    }>
  )
    .filter((t) => Boolean(t.userId))
    .map((t) => ({
      id: t._id.toString(),
      userId: t.userId._id.toString(),
      role: t.role,
      user: {
        id: t.userId._id.toString(),
        name: t.userId.name,
        avatar: t.userId.avatar,
        skills: t.userId.skills ?? [],
      },
    }));

  const isMember = Boolean(
    currentUserId && team.some((t) => t.userId === currentUserId)
  );

  // Fetch current user's application/invitation before enforcing private gate
  const rawUserApp = currentUserId
    ? await Application.findOne({ userId: currentUserId, projectId })
        .select("type invitedBy status message roleRequested answers expiresAt messages")
        .lean()
    : null;

  const hasPendingInvite = Boolean(
    rawUserApp &&
      (rawUserApp as { type?: string; status?: string }).type === "INVITATION" &&
      (rawUserApp as { status?: string }).status === "PENDING"
  );

  // Enforce private project visibility strictly
  if (p.isPrivate && !isOwner && !isMember && !hasPendingInvite) {
    notFound();
  }

  let isPrivateCommunityMember = false;
  if (
    p.communityId &&
    typeof p.communityId === "object" &&
    "_id" in p.communityId &&
    p.communityId.isPrivate &&
    currentUserId
  ) {
    isPrivateCommunityMember = Boolean(
      await CommunityMember.exists({
        communityId: p.communityId._id,
        userId: currentUserId,
      })
    );
  }

  // Fetch related public open projects in the same domain (for visitors/applicants)
  const relatedProjectsPromise = !isOwner
    ? Project.find({
        _id: { $ne: p._id },
        domain: p.domain,
        status: "OPEN",
        isPrivate: { $ne: true },
      })
        .sort({ createdAt: -1 })
        .limit(3)
        .select("title description domain teamSizeMax requiredSkills ownerId")
        .populate("ownerId", "name avatar")
        .lean()
    : Promise.resolve([]);

  // Parallel fetch owner-only management data (and related projects for non-owners)
  let rawAllApps: unknown[] = [];
  let recommendedUsersRaw: unknown[] = [];
  let potentialCoFoundersRaw: unknown[] = [];
  let rawRelatedProjects: unknown[] = [];

  if (isOwner) {
    const matchingPromise =
      p.status === "OPEN"
        ? import("@/lib/matching").then(({ getRecommendedUsers, getPotentialCoFounders }) =>
            Promise.all([
              getRecommendedUsers(projectId),
              getPotentialCoFounders(projectId),
            ])
          )
        : Promise.resolve([[], []]);

    const [apps, matchingResult] = await Promise.all([
      Application.find({ projectId })
        .populate("userId", "name avatar bio skills githubUrl linkedinUrl")
        .populate("messages.senderId", "name avatar")
        .sort({ createdAt: -1 })
        .lean(),
      matchingPromise,
    ]);

    rawAllApps = apps;
    recommendedUsersRaw = matchingResult[0];
    potentialCoFoundersRaw = matchingResult[1];
  } else {
    rawRelatedProjects = await relatedProjectsPromise;
  }

  const existingCandidateAppMap: Record<string, { status: string; type: string }> = {};
  const allApplications = (
    rawAllApps as Array<{
      _id: mongoose.Types.ObjectId;
      type?: string;
      invitedBy?: mongoose.Types.ObjectId;
      status: string;
      message: string;
      roleRequested?: string;
      availability?: string;
      resumeUrl?: string;
      answers?: Array<{ question: string; answer: string }>;
      createdAt: Date;
      messages?: Array<{
        content: string;
        createdAt: Date;
        senderId: { _id?: mongoose.Types.ObjectId; name?: string } | mongoose.Types.ObjectId;
      }>;
      userId: LeanUserRef;
    }>
  )
    .filter((a) => Boolean(a.userId))
    .map((a) => {
      const uid = a.userId._id.toString();
      existingCandidateAppMap[uid] = {
        status: a.status,
        type: a.type || "APPLICATION",
      };
      return {
        id: a._id.toString(),
        type: a.type || "APPLICATION",
        invitedBy: a.invitedBy ? a.invitedBy.toString() : undefined,
        status: a.status,
        message: a.message,
        roleRequested: a.roleRequested,
        availability: a.availability,
        resumeUrl: a.resumeUrl,
        answers: (a.answers ?? [])
          .filter((ans) => Boolean(ans?.question && ans?.answer))
          .map((ans) => ({
            question: ans.question,
            answer: ans.answer,
          })),
        messages: (a.messages || []).map((m) => ({
          content: m.content,
          createdAt: m.createdAt,
          senderId:
            typeof m.senderId === "object" && m.senderId !== null && "_id" in m.senderId && m.senderId._id
              ? m.senderId._id.toString()
              : m.senderId?.toString() ?? "",
          senderName:
            typeof m.senderId === "object" && m.senderId !== null && "name" in m.senderId
              ? m.senderId.name
              : undefined,
        })),
        createdAt: a.createdAt,
        user: {
          id: uid,
          name: a.userId.name,
          avatar: a.userId.avatar,
          bio: a.userId.bio,
          skills: a.userId.skills ?? [],
          githubUrl: a.userId.githubUrl,
          linkedinUrl: a.userId.linkedinUrl,
        },
      };
    });

  const userApplication = rawUserApp
    ? (() => {
        const a = rawUserApp as {
          _id: mongoose.Types.ObjectId;
          type?: string;
          invitedBy?: mongoose.Types.ObjectId;
          status: string;
          message: string;
          roleRequested?: string;
          answers?: Array<{ question: string; answer: string }>;
          expiresAt: Date;
          messages?: Array<{
            content: string;
            createdAt: Date;
            senderId: mongoose.Types.ObjectId;
          }>;
        };
        return {
          id: a._id.toString(),
          type: a.type || "APPLICATION",
          invitedBy: a.invitedBy ? a.invitedBy.toString() : undefined,
          status: a.status,
          message: a.message,
          roleRequested: a.roleRequested,
          answers: (a.answers ?? [])
            .filter((ans) => Boolean(ans?.question && ans?.answer))
            .map((ans) => ({
              question: ans.question,
              answer: ans.answer,
            })),
          expiresAt: a.expiresAt,
          messages: (a.messages || []).map((m) => ({
            content: m.content,
            createdAt: m.createdAt,
            senderId: m.senderId?.toString() ?? "",
          })),
        };
      })()
    : null;

  const authorLookup = new Map<string, { name: string; avatar?: string }>();
  authorLookup.set(p.ownerId._id.toString(), {
    name: p.ownerId.name,
    avatar: p.ownerId.avatar,
  });
  for (const member of team) {
    authorLookup.set(member.userId, {
      name: member.user.name,
      avatar: member.user.avatar,
    });
  }

  const communityRef =
    p.communityId &&
    typeof p.communityId === "object" &&
    "_id" in p.communityId &&
    p.communityId.slug &&
    (!p.communityId.isPrivate || isPrivateCommunityMember)
      ? {
          id: p.communityId._id.toString(),
          name: p.communityId.name,
          slug: p.communityId.slug,
          domain: p.communityId.domain,
        }
      : null;

  const commitmentData =
    p.commitment &&
    (p.commitment.hoursPerWeek ||
      p.commitment.timezone ||
      p.commitment.cadence ||
      p.commitment.communication)
      ? {
          hoursPerWeek: p.commitment.hoursPerWeek || undefined,
          timezone: p.commitment.timezone || undefined,
          cadence: p.commitment.cadence || undefined,
          communication: p.commitment.communication || undefined,
        }
      : null;

  const project = {
    id: p._id.toString(),
    title: p.title,
    description: p.description,
    problemStatement: p.problemStatement,
    requiredSkills: p.requiredSkills ?? [],
    teamSizeMax: p.teamSizeMax,
    status: p.status,
    deadline: p.deadline,
    isPrivate: p.isPrivate,
    // Never expose inviteCode to non-owners
    inviteCode: isOwner ? p.inviteCode : undefined,
    githubUrl: p.githubUrl,
    demoUrl: p.demoUrl,
    gallery: p.gallery ?? [],
    openRoles: (p.openRoles ?? []).map((r, idx) => ({
      id: r._id ? r._id.toString() : `role-${idx}`,
      title: r.title,
      count: r.count,
      filled: r.filled,
      skills: r.skills ?? [],
      note: r.note,
    })),
    commitment: commitmentData,
    resources: (p.resources ?? []).map((res, idx) => ({
      id: res._id ? res._id.toString() : `res-${idx}`,
      label: res.label,
      url: res.url,
      kind: (res.kind ?? "OTHER") as ProjectResourceKind,
    })),
    screeningQuestions: (p.screeningQuestions ?? []).slice(0, 5),
    updates: [...(p.updates ?? [])]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((u, idx) => {
        const authorId = u.authorId ? u.authorId.toString() : p.ownerId._id.toString();
        const author = authorLookup.get(authorId);
        return {
          id: u._id ? u._id.toString() : `upd-${idx}`,
          title: u.title,
          body: u.body,
          authorId,
          authorName: author?.name || p.ownerId.name,
          authorAvatar: author?.avatar || p.ownerId.avatar,
          createdAt: u.createdAt,
        };
      }),
    community: communityRef,
    domain: p.domain,
    projectType: p.projectType ?? "PROJECT",
    hackathon: p.hackathon
      ? {
          eventName: p.hackathon.eventName,
          track: p.hackathon.track,
          prizeOrGoal: p.hackathon.prizeOrGoal,
        }
      : null,
    createdAt: p.createdAt,
    owner: {
      id: p.ownerId._id.toString(),
      name: p.ownerId.name,
      avatar: p.ownerId.avatar,
      lastLoginAt: p.ownerId.lastLoginAt,
    },
    team,
    messages: lastMsg ? [{ createdAt: (lastMsg as { createdAt: Date }).createdAt }] : [],
  };

  const currentUser = dbUser
    ? {
        id: dbUser._id.toString(),
        name: dbUser.name,
        email: dbUser.email,
        avatar: dbUser.avatar,
        skills: (dbUser as { skills?: string[] }).skills ?? [],
      }
    : null;

  const relatedProjects = (
    rawRelatedProjects as Array<{
      _id: mongoose.Types.ObjectId;
      title: string;
      description: string;
      domain: string;
      teamSizeMax: number;
      requiredSkills?: string[];
      ownerId: LeanUserRef;
    }>
  )
    .filter((item) => Boolean(item.ownerId))
    .map((item) => ({
      id: item._id.toString(),
      title: item.title,
      description: item.description,
      domain: item.domain,
      teamSizeMax: item.teamSizeMax,
      requiredSkills: item.requiredSkills ?? [],
      owner: {
        id: item.ownerId._id.toString(),
        name: item.ownerId.name,
        avatar: item.ownerId.avatar,
      },
    }));

  const recommendedUsers = (
    recommendedUsersRaw as Array<LeanUserRef & { matchScore?: string | number }>
  ).map((u) => {
    const uid = u._id.toString();
    return {
      id: uid,
      name: u.name,
      avatar: u.avatar,
      bio: u.bio,
      skills: u.skills || [],
      matchScore: u.matchScore,
      appStatus: existingCandidateAppMap[uid]?.status,
      appType: existingCandidateAppMap[uid]?.type,
    };
  });

  const potentialCoFounders = (
    potentialCoFoundersRaw as Array<{
      _id: mongoose.Types.ObjectId;
      title: string;
      description: string;
      matchScore?: string | number;
      ownerId: LeanUserRef;
    }>
  )
    .filter((item) => Boolean(item.ownerId))
    .map((item) => ({
      id: item._id.toString(),
      title: item.title,
      description: item.description,
      matchScore: item.matchScore,
      owner: {
        id: item.ownerId._id.toString(),
        name: item.ownerId.name,
        avatar: item.ownerId.avatar,
      },
    }));

  return (
    <ProjectDetail
      project={project}
      isOwner={isOwner}
      isMember={isMember}
      userApplication={userApplication}
      allApplications={allApplications}
      currentUser={currentUser}
      recommendedUsers={recommendedUsers}
      potentialCoFounders={potentialCoFounders}
      relatedProjects={relatedProjects}
    />
  );
}
