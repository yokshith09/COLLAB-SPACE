import mongoose from "mongoose";
import { auth } from "@/auth";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongoose";
import {
  User,
  Project,
  TeamMember,
  Application,
  Task,
  Message,
  Note,
  Notification,
} from "@/lib/models";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: Request, { params }: Ctx) {
  const session = await auth();
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid project ID" }, { status: 400 });
  }
  await connectDB();
  const user = await User.findOne({ email: session.user.email });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  const project = await Project.findById(id);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  if (project.ownerId.toString() !== user._id.toString()) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }
  const { title, description, problemStatement, domain, teamSizeMax, requiredSkills, deadline, isPrivate, githubWebhookSecret } = await req.json();
  if (typeof title === "string" && title.trim()) project.title = title.trim();
  if (typeof description === "string" && description.trim()) project.description = description.trim();
  if (typeof problemStatement === "string" && problemStatement.trim()) project.problemStatement = problemStatement.trim();
  if (typeof domain === "string" && domain.trim()) project.domain = domain.trim();
  if (teamSizeMax !== undefined && teamSizeMax !== null && teamSizeMax !== "") {
    const parsedTeamSize = Number(teamSizeMax);
    if (Number.isFinite(parsedTeamSize)) {
      project.teamSizeMax = Math.min(8, Math.max(2, Math.floor(parsedTeamSize)));
    }
  }
  if (Array.isArray(requiredSkills)) project.requiredSkills = requiredSkills;
  if (deadline !== undefined) project.deadline = deadline ? new Date(deadline) : undefined;
  if (typeof isPrivate === "boolean") project.isPrivate = isPrivate;
  if (githubWebhookSecret === null) {
    project.githubWebhookSecret = undefined;
  } else if (typeof githubWebhookSecret === "string" && githubWebhookSecret.trim().length > 0) {
    project.githubWebhookSecret = githubWebhookSecret.trim();
  }
  await project.save();
  return NextResponse.json({
    id: project._id.toString(),
    title: project.title,
    description: project.description,
    problemStatement: project.problemStatement,
    domain: project.domain,
    requiredSkills: project.requiredSkills,
    teamSizeMax: project.teamSizeMax,
    status: project.status,
    deadline: project.deadline,
    isPrivate: project.isPrivate,
    updatedAt: project.updatedAt,
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const session = await auth();
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid project ID" }, { status: 400 });
  }
  await connectDB();
  const user = await User.findOne({ email: session.user.email });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  const project = await Project.findById(id);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  if (project.ownerId.toString() !== user._id.toString()) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }
  const projectIdStr = project._id.toString();
  await Promise.all([
    TeamMember.deleteMany({ projectId: project._id }),
    Application.deleteMany({ projectId: project._id }),
    Task.deleteMany({ projectId: project._id }),
    Message.deleteMany({ projectId: project._id }),
    Note.deleteMany({ projectId: project._id }),
    Notification.deleteMany({
      link: { $in: [`/projects/${projectIdStr}`, `/team/${projectIdStr}`] },
    }),
  ]);
  await Project.findByIdAndDelete(project._id);
  return NextResponse.json({ success: true });
}
