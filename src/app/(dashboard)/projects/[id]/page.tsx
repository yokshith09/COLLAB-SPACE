import mongoose from "mongoose";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongoose";
import { User, Project, TeamMember, Application, Message } from "@/lib/models";
import { notFound } from "next/navigation";
import { ProjectDetail } from "@/components/project/project-detail";

export const dynamic = "force-dynamic";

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
  domain: string;
  createdAt: Date;
  ownerId: LeanUserRef;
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
          .select("name email avatar")
          .lean()
      : Promise.resolve(null),
  ]);

  if (!rawProject) notFound();

  const p = rawProject as unknown as LeanProject;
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
        .select("type invitedBy status message roleRequested expiresAt messages")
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

  // Parallel fetch owner-only management data
  let rawAllApps: unknown[] = [];
  let recommendedUsersRaw: unknown[] = [];
  let potentialCoFoundersRaw: unknown[] = [];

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
        messages: (a.messages || []).map((m) => ({
          content: m.content,
          createdAt: m.createdAt,
          senderId:
            typeof m.senderId === "object" && m.senderId !== null && "_id" in m.senderId && m.senderId._id
              ? m.senderId._id.toString()
              : m.senderId.toString(),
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
          expiresAt: a.expiresAt,
          messages: (a.messages || []).map((m) => ({
            content: m.content,
            createdAt: m.createdAt,
            senderId: m.senderId.toString(),
          })),
        };
      })()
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
    domain: p.domain,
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
      }
    : null;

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
    />
  );
}
