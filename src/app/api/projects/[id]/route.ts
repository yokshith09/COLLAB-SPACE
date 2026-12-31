import crypto from "crypto";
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
import { isValidObjectId, sameObjectId } from "@/lib/auth-guards";
import { PLANS, type PlanType } from "@/lib/plans";
import { parseValidDate, sanitizeStringArray } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: Request, { params }: Ctx) {
  const session = await auth();
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid project ID" }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  await connectDB();
  const user = await User.findOne({ email: session.user.email });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  const project = await Project.findById(id);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  if (!sameObjectId(project.ownerId, user._id)) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const {
    title,
    description,
    problemStatement,
    domain,
    teamSizeMax,
    requiredSkills,
    deadline,
    isPrivate,
    githubWebhookSecret,
  } = body;

  if (title !== undefined) {
    if (typeof title !== "string" || !title.trim() || title.trim().length > 100) {
      return NextResponse.json({ error: "Title must be between 1 and 100 characters" }, { status: 400 });
    }
    project.title = title.trim();
  }
  if (description !== undefined) {
    if (typeof description !== "string" || description.trim().length > 5000) {
      return NextResponse.json({ error: "Description must be 5000 characters or fewer" }, { status: 400 });
    }
    if (description.trim()) project.description = description.trim();
  }
  if (problemStatement !== undefined) {
    if (typeof problemStatement !== "string" || problemStatement.trim().length > 2500) {
      return NextResponse.json({ error: "Problem statement must be 2500 characters or fewer" }, { status: 400 });
    }
    if (problemStatement.trim()) project.problemStatement = problemStatement.trim();
  }
  if (domain !== undefined) {
    if (typeof domain !== "string" || domain.trim().length > 60) {
      return NextResponse.json({ error: "Domain must be 60 characters or fewer" }, { status: 400 });
    }
    if (domain.trim()) project.domain = domain.trim();
  }

  const planType = (user.plan as PlanType) || "FREE";
  const maxTeamSize = PLANS[planType]?.limits.maxTeamSize || PLANS.FREE.limits.maxTeamSize;
  if (teamSizeMax !== undefined && teamSizeMax !== null && teamSizeMax !== "") {
    const parsedTeamSize = Number(teamSizeMax);
    if (!Number.isFinite(parsedTeamSize)) {
      return NextResponse.json({ error: "Invalid team size" }, { status: 400 });
    }
    project.teamSizeMax = Math.min(maxTeamSize, Math.max(2, Math.floor(parsedTeamSize)));
  }

  if (requiredSkills !== undefined) {
    if (!Array.isArray(requiredSkills)) {
      return NextResponse.json({ error: "requiredSkills must be an array" }, { status: 400 });
    }
    project.requiredSkills = sanitizeStringArray(requiredSkills, {
      maxItems: 20,
      maxItemLength: 50,
      dedupeCaseInsensitive: true,
    });
  }

  if (deadline !== undefined) {
    if (deadline === null || deadline === "") {
      project.deadline = undefined;
    } else {
      const parsedDeadline = parseValidDate(deadline);
      if (!parsedDeadline) {
        return NextResponse.json({ error: "Invalid deadline date" }, { status: 400 });
      }
      project.deadline = parsedDeadline;
    }
  }

  if (typeof isPrivate === "boolean") {
    const wasPrivate = project.isPrivate;
    project.isPrivate = isPrivate;
    if (!wasPrivate && isPrivate && !project.inviteCode) {
      project.inviteCode = crypto.randomUUID();
    }
  }

  if (githubWebhookSecret === null || githubWebhookSecret === "") {
    project.githubWebhookSecret = undefined;
  } else if (githubWebhookSecret !== undefined) {
    if (typeof githubWebhookSecret !== "string") {
      return NextResponse.json({ error: "Invalid webhook secret" }, { status: 400 });
    }
    const trimmedSecret = githubWebhookSecret.trim();
    if (!trimmedSecret) {
      project.githubWebhookSecret = undefined;
    } else if (trimmedSecret.length < 16 || trimmedSecret.length > 256) {
      return NextResponse.json(
        { error: "Webhook secret must be between 16 and 256 characters" },
        { status: 400 }
      );
    } else {
      project.githubWebhookSecret = trimmedSecret;
    }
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
    inviteCode: project.isPrivate ? project.inviteCode : undefined,
    updatedAt: project.updatedAt,
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const session = await auth();
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid project ID" }, { status: 400 });
  }
  await connectDB();
  const user = await User.findOne({ email: session.user.email });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  const project = await Project.findById(id);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  if (!sameObjectId(project.ownerId, user._id)) {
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
