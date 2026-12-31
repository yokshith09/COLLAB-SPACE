import mongoose from "mongoose";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongoose";
import { User, Project, TeamMember, Message, Note, Task } from "@/lib/models";
import { sameObjectId } from "@/lib/auth-guards";
import { TeamWorkspace } from "@/components/team/team-workspace";

export const dynamic = "force-dynamic";

interface LeanUserRef {
  _id: mongoose.Types.ObjectId;
  name: string;
  avatar?: string;
}

interface LeanTeamProject {
  _id: mongoose.Types.ObjectId;
  title: string;
  domain: string;
  status: string;
  teamSizeMax: number;
  ownerId?: mongoose.Types.ObjectId | null;
}

export default async function TeamPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: projectId } = await params;
  if (!mongoose.isValidObjectId(projectId)) notFound();

  const [session] = await Promise.all([auth(), connectDB()]);
  if (!session?.user?.email) redirect("/sign-in");

  const [user, rawProject, teamMembers] = await Promise.all([
    User.findOne({ email: session.user.email }).select("name avatar").lean(),
    Project.findById(projectId)
      .select("title domain status teamSizeMax ownerId")
      .lean(),
    TeamMember.find({ projectId, removedAt: { $exists: false } })
      .populate("userId", "name avatar")
      .lean(),
  ]);

  if (!user) redirect("/sign-in");
  if (!rawProject) notFound();

  const p = rawProject as unknown as LeanTeamProject;
  const activeMembers = (
    teamMembers as unknown as Array<{
      _id: mongoose.Types.ObjectId;
      role: string;
      userId: LeanUserRef | null;
    }>
  ).filter((t): t is { _id: mongoose.Types.ObjectId; role: string; userId: LeanUserRef } =>
    Boolean(t.userId)
  );

  const currentUserId = user._id.toString();
  const ownerIdStr = p.ownerId?.toString() ?? "";
  const isOwner = sameObjectId(p.ownerId, currentUserId);
  const isMember = activeMembers.some((t) => sameObjectId(t.userId._id, currentUserId));
  if (!isMember) redirect(`/projects/${projectId}`);

  const [messages, notes, tasks] = await Promise.all([
    Message.find({ projectId })
      .select("content senderId createdAt")
      .populate("senderId", "name avatar")
      .sort({ createdAt: -1, _id: -1 })
      .limit(200)
      .lean(),
    Note.find({ projectId })
      .select("title content updatedAt createdBy")
      .populate("createdBy", "name")
      .sort({ updatedAt: -1 })
      .limit(200)
      .lean(),
    Task.find({ projectId })
      .select("title description status assignedTo dueDate bountyAmount bountyStatus")
      .sort({ createdAt: -1 })
      .limit(200)
      .lean(),
  ]);

  const project = {
    id: p._id.toString(),
    title: p.title,
    domain: p.domain,
    status: p.status,
    teamSizeMax: p.teamSizeMax,
    ownerId: ownerIdStr,
    team: activeMembers.map((t) => ({
      id: t._id.toString(),
      userId: t.userId._id.toString(),
      role: t.role,
      user: {
        id: t.userId._id.toString(),
        name: t.userId.name,
        avatar: t.userId.avatar,
      },
    })),
    messages: (
      messages as unknown as Array<{
        _id: mongoose.Types.ObjectId;
        content: string;
        createdAt: Date;
        senderId: LeanUserRef | null;
      }>
    )
      .reverse()
      .map((m) => {
        const senderId = m.senderId?._id?.toString() ?? "";
        return {
          id: m._id.toString(),
          content: m.content,
          senderId,
          createdAt: m.createdAt.toISOString(),
          sender: m.senderId
            ? { id: senderId, name: m.senderId.name, avatar: m.senderId.avatar }
            : { id: "", name: "Deleted user" },
        };
      }),
    notes: (
      notes as unknown as Array<{
        _id: mongoose.Types.ObjectId;
        title: string;
        content: string;
        updatedAt: Date;
        createdBy: { _id: mongoose.Types.ObjectId; name: string } | null;
      }>
    ).map((n) => ({
      id: n._id.toString(),
      title: n.title,
      content: n.content,
      updatedAt: n.updatedAt.toISOString(),
      author: {
        id: n.createdBy?._id.toString() ?? "",
        name: n.createdBy?.name ?? "Unknown",
      },
    })),
    tasks: (
      tasks as unknown as Array<{
        _id: mongoose.Types.ObjectId;
        title: string;
        description?: string;
        status: string;
        assignedTo?: mongoose.Types.ObjectId;
        dueDate?: Date;
        bountyAmount?: number;
        bountyStatus?: string;
      }>
    ).map((t) => ({
      id: t._id.toString(),
      title: t.title,
      description: t.description ?? "",
      status: t.status,
      assignedTo: t.assignedTo?.toString() ?? "",
      dueDate: t.dueDate ? t.dueDate.toISOString() : null,
      bountyAmount: t.bountyAmount ?? null,
      bountyStatus: t.bountyStatus ?? null,
    })),
  };

  return (
    <TeamWorkspace
      project={project}
      isOwner={isOwner}
      currentUser={{
        id: currentUserId,
        name: user.name,
        avatar: user.avatar,
      }}
    />
  );
}
