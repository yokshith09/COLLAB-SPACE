"use server";

import mongoose from "mongoose";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongoose";
import { User, Project, Application, TeamMember, Notification } from "@/lib/models";
import type {
  IProjectHackathon,
  ProjectResourceKind,
  ProjectType,
} from "@/lib/models/Project";
import { PLANS, type PlanType } from "@/lib/plans";
import { revalidatePath } from "next/cache";

const VALID_RESOURCE_KINDS: ReadonlySet<ProjectResourceKind> = new Set([
  "REPO",
  "FIGMA",
  "DOCS",
  "DEMO",
  "OTHER",
]);

function validateHttpUrl(raw?: string): { value?: string; error?: string } {
  if (raw === undefined) return { value: undefined };
  const trimmed = raw.trim();
  if (!trimmed) return { value: undefined };
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { error: "Links must start with http:// or https://" };
    }
    return { value: parsed.toString() };
  } catch {
    return { error: `Invalid URL: "${trimmed}"` };
  }
}

export async function createProject(data: {
  title: string;
  description: string;
  problemStatement: string;
  domain: string;
  teamSizeMax: number;
  requiredSkills: string[];
  deadline: Date | null;
  isPrivate: boolean;
  projectType?: ProjectType;
  hackathon?: IProjectHackathon;
}) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "Unauthorized" };

  await connectDB();
  const user = await User.findOne({ email: session?.user?.email });
  if (!user) return { error: "User not found" };

  const activeCount = await Project.countDocuments({
    ownerId: user._id,
    status: { $in: ["OPEN", "FULL", "ACTIVE"] },
  });

  const planType = (user.plan as PlanType) || "FREE";
  const planLimits = PLANS[planType]?.limits || PLANS.FREE.limits;

  if (activeCount >= planLimits.maxActiveProjects) {
    return {
      error: `You have reached your limit of ${planLimits.maxActiveProjects} active projects on the ${planType} plan. Upgrade to Pro for up to 25 projects!`,
      quotaExceeded: true,
    };
  }

  const allowedTeamSize = Math.max(
    2,
    Math.min(Number.isFinite(data.teamSizeMax) ? Math.floor(data.teamSizeMax) : 2, planLimits.maxTeamSize)
  );

  const inviteCode = data.isPrivate ? crypto.randomUUID() : undefined;

  const projectType: ProjectType =
    data.projectType === "HACKATHON" ? "HACKATHON" : "PROJECT";

  let hackathon: IProjectHackathon | undefined;
  if (projectType === "HACKATHON" && data.hackathon) {
    const eventName = data.hackathon.eventName?.trim().slice(0, 120) || undefined;
    const track = data.hackathon.track?.trim().slice(0, 100) || undefined;
    const prizeOrGoal = data.hackathon.prizeOrGoal?.trim().slice(0, 120) || undefined;
    if (eventName || track || prizeOrGoal) {
      hackathon = { eventName, track, prizeOrGoal };
    }
  }

  const project = await Project.create({
    title: data.title,
    description: data.description,
    problemStatement: data.problemStatement,
    domain: data.domain,
    teamSizeMax: allowedTeamSize,
    requiredSkills: data.requiredSkills,
    deadline: data.deadline || undefined,
    isPrivate: data.isPrivate,
    inviteCode,
    projectType,
    hackathon,
    ownerId: user._id,
  });

  await TeamMember.create({ userId: user._id, projectId: project._id, role: "admin" });

  revalidatePath("/projects");
  revalidatePath("/dashboard");
  return { id: project._id.toString() };
}

export async function applyToProject(
  projectId: string,
  message: string,
  roleRequested?: string,
  availability?: string,
  resumeUrl?: string,
  answers?: { question: string; answer: string }[]
) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "Unauthorized" };
  if (!mongoose.isValidObjectId(projectId)) return { error: "Invalid project ID" };

  await connectDB();
  const user = await User.findOne({ email: session?.user?.email });
  if (!user) return { error: "User not found" };

  const finalResumeUrl = resumeUrl || user.resumeUrl;

  const project = await Project.findById(projectId);
  if (!project) return { error: "Project not found" };
  if (project.status !== "OPEN") return { error: "Project is not accepting applications" };

  const existing = await Application.findOne({ userId: user._id, projectId: project._id });
  if (existing) return { error: "You already have an application for this project" };

  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);
  const todayApps = await Application.countDocuments({
    userId: user._id,
    createdAt: { $gte: todayStart },
  });
  if (todayApps >= 5) return { error: "Daily application limit reached (max 5/day)" };

  const sanitizedAnswers = Array.isArray(answers)
    ? answers
        .map((item) => ({
          question: typeof item?.question === "string" ? item.question.trim().slice(0, 300) : "",
          answer: typeof item?.answer === "string" ? item.answer.trim().slice(0, 1000) : "",
        }))
        .filter((item) => item.question.length > 0 && item.answer.length > 0)
        .slice(0, 5)
    : [];

  const application = await Application.create({
    userId: user._id,
    projectId: project._id,
    message,
    roleRequested,
    availability,
    resumeUrl: finalResumeUrl,
    answers: sanitizedAnswers,
    expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
  });

  await Notification.create({
    userId: project.ownerId,
    type: "new_application",
    message: `${user.name} applied to "${project.title}"`,
    link: `/projects/${projectId}`,
  });

  revalidatePath(`/projects/${projectId}`);
  return {
    id: application._id.toString(),
    status: application.status,
    expiresAt: application.expiresAt,
  };
}

export async function updateProjectShowcase(
  projectId: string,
  data: {
    githubUrl?: string;
    demoUrl?: string;
    gallery?: string[];
  }
) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "Unauthorized" };
  if (!mongoose.isValidObjectId(projectId)) return { error: "Invalid project ID" };

  await connectDB();
  const user = await User.findOne({ email: session?.user?.email });
  if (!user) return { error: "User not found" };

  const project = await Project.findById(projectId);
  if (!project) return { error: "Project not found" };
  if (project.ownerId.toString() !== user._id.toString()) {
    return { error: "Only the project owner can update the showcase" };
  }
  
  if (data.githubUrl !== undefined) project.githubUrl = data.githubUrl;
  if (data.demoUrl !== undefined) project.demoUrl = data.demoUrl;
  if (data.gallery !== undefined) project.gallery = data.gallery;

  await project.save();
  revalidatePath(`/projects/${projectId}`);
  return { success: true };
}

export async function updateProjectStatus(projectId: string, status: "OPEN" | "FULL" | "ACTIVE" | "COMPLETED" | "CANCELLED") {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "Unauthorized" };
  if (!mongoose.isValidObjectId(projectId)) return { error: "Invalid project ID" };

  await connectDB();
  const user = await User.findOne({ email: session?.user?.email });
  if (!user) return { error: "User not found" };

  const project = await Project.findById(projectId);
  if (!project) return { error: "Project not found" };
  if (project.ownerId.toString() !== user._id.toString()) {
    return { error: "Only the project owner can update status" };
  }

  const oldStatus = project.status;
  project.status = status;
  await project.save();

  if (status === "COMPLETED" && oldStatus !== "COMPLETED") {
    const { awardPoints, ACTION_POINTS } = await import("@/lib/gamification");
    
    // Award owner
    await awardPoints(project.ownerId.toString(), ACTION_POINTS.PROJECT_COMPLETED);
    
    // Award team members
    const team = await TeamMember.find({
      projectId: project._id,
      role: { $ne: "admin" },
      removedAt: { $exists: false },
    });
    for (const member of team) {
      await awardPoints(member.userId.toString(), ACTION_POINTS.PROJECT_COMPLETED);
    }
  }

  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/projects");
  revalidatePath("/dashboard");
  return { success: true, status: project.status };
}

export async function reactivateProject(projectId: string) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "Unauthorized" };
  if (!mongoose.isValidObjectId(projectId)) return { error: "Invalid project ID" };

  await connectDB();
  const user = await User.findOne({ email: session?.user?.email });
  if (!user) return { error: "User not found" };

  const project = await Project.findById(projectId);
  if (!project) return { error: "Project not found" };
  if (project.ownerId.toString() !== user._id.toString()) {
    return { error: "Only the project owner can restore this project" };
  }
  if (project.status !== "CANCELLED") {
    return { error: "Only archived or expired projects can be restored" };
  }

  const teamCount = await TeamMember.countDocuments({
    projectId: project._id,
    removedAt: { $exists: false },
  });

  project.status = teamCount >= project.teamSizeMax ? "FULL" : "OPEN";
  await project.save();

  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/projects");
  revalidatePath("/dashboard");
  return { success: true, status: project.status };
}

export interface ProjectExtrasInput {
  openRoles?: {
    title: string;
    count: number;
    filled?: number;
    skills?: string[];
    note?: string;
  }[];
  commitment?: {
    hoursPerWeek?: string;
    timezone?: string;
    cadence?: string;
    communication?: string;
  };
  githubUrl?: string;
  demoUrl?: string;
  resources?: {
    label: string;
    url: string;
    kind?: ProjectResourceKind;
  }[];
  screeningQuestions?: string[];
}

export async function saveProjectExtras(projectId: string, input: ProjectExtrasInput) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "Unauthorized" };
  if (!mongoose.isValidObjectId(projectId)) return { error: "Invalid project ID" };

  await connectDB();
  const user = await User.findOne({ email: session?.user?.email });
  if (!user) return { error: "User not found" };

  const project = await Project.findById(projectId);
  if (!project) return { error: "Project not found" };
  if (project.ownerId.toString() !== user._id.toString()) {
    return { error: "Only the project owner can update project details" };
  }

  if (input.githubUrl !== undefined) {
    const validated = validateHttpUrl(input.githubUrl);
    if (validated.error) return { error: `GitHub URL: ${validated.error}` };
    project.githubUrl = validated.value;
  }

  if (input.demoUrl !== undefined) {
    const validated = validateHttpUrl(input.demoUrl);
    if (validated.error) return { error: `Demo URL: ${validated.error}` };
    project.demoUrl = validated.value;
  }

  if (input.resources !== undefined) {
    if (input.resources.length > 8) {
      return { error: "You can add up to 8 custom resources" };
    }
    const nextResources: { label: string; url: string; kind: ProjectResourceKind }[] = [];
    for (const item of input.resources) {
      const label = (item.label ?? "").trim().slice(0, 80);
      const rawUrl = (item.url ?? "").trim();
      if (!label && !rawUrl) continue;
      if (!label) return { error: "Every resource needs a label" };
      const validated = validateHttpUrl(rawUrl);
      if (validated.error || !validated.value) {
        return { error: `Resource "${label}": ${validated.error || "URL is required"}` };
      }
      const kind: ProjectResourceKind =
        item.kind && VALID_RESOURCE_KINDS.has(item.kind) ? item.kind : "OTHER";
      nextResources.push({ label, url: validated.value, kind });
    }
    project.resources = nextResources;
  }

  if (input.openRoles !== undefined) {
    if (input.openRoles.length > 10) {
      return { error: "You can list up to 10 open roles" };
    }
    const nextRoles: {
      title: string;
      count: number;
      filled: number;
      skills: string[];
      note?: string;
    }[] = [];
    for (const role of input.openRoles) {
      const title = (role.title ?? "").trim().slice(0, 80);
      if (!title) continue;
      const rawCount = Number.isFinite(role.count) ? Math.floor(role.count) : 1;
      const count = Math.max(1, Math.min(rawCount, 50));
      const rawFilled = Number.isFinite(role.filled ?? 0) ? Math.floor(role.filled ?? 0) : 0;
      const filled = Math.max(0, Math.min(rawFilled, count));
      const skills = Array.from(
        new Set(
          (role.skills ?? [])
            .map((s) => s.trim().slice(0, 40))
            .filter(Boolean)
        )
      ).slice(0, 10);
      const note = role.note?.trim().slice(0, 240) || undefined;
      nextRoles.push({ title, count, filled, skills, note });
    }
    project.openRoles = nextRoles;
  }

  if (input.commitment !== undefined) {
    const hoursPerWeek = input.commitment.hoursPerWeek?.trim().slice(0, 80) || undefined;
    const timezone = input.commitment.timezone?.trim().slice(0, 80) || undefined;
    const cadence = input.commitment.cadence?.trim().slice(0, 80) || undefined;
    const communication = input.commitment.communication?.trim().slice(0, 80) || undefined;
    const hasAny = Boolean(hoursPerWeek || timezone || cadence || communication);
    project.commitment = hasAny
      ? { hoursPerWeek, timezone, cadence, communication }
      : undefined;
  }

  if (input.screeningQuestions !== undefined) {
    const nextQuestions = input.screeningQuestions
      .map((q) => q.trim().slice(0, 200))
      .filter(Boolean);
    if (nextQuestions.length > 3) {
      return { error: "You can add up to 3 screening questions" };
    }
    project.screeningQuestions = nextQuestions;
  }

  await project.save();
  revalidatePath(`/projects/${projectId}`);
  return { success: true };
}

export async function addProjectUpdate(projectId: string, title: string, body: string) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "Unauthorized" };
  if (!mongoose.isValidObjectId(projectId)) return { error: "Invalid project ID" };

  const cleanTitle = title.trim();
  const cleanBody = body.trim();
  if (!cleanTitle) return { error: "Update title is required" };
  if (!cleanBody) return { error: "Update details are required" };
  if (cleanTitle.length > 120) return { error: "Title must be 120 characters or fewer" };
  if (cleanBody.length > 2000) return { error: "Update body must be 2000 characters or fewer" };

  await connectDB();
  const user = await User.findOne({ email: session?.user?.email });
  if (!user) return { error: "User not found" };

  const project = await Project.findById(projectId);
  if (!project) return { error: "Project not found" };
  if (project.ownerId.toString() !== user._id.toString()) {
    return { error: "Only the project owner can post updates" };
  }

  const currentUpdates = Array.isArray(project.updates) ? [...project.updates] : [];
  currentUpdates.unshift({
    title: cleanTitle,
    body: cleanBody,
    authorId: user._id,
    createdAt: new Date(),
  });
  currentUpdates.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  project.updates = currentUpdates.slice(0, 50);
  project.markModified("updates");

  await project.save();
  revalidatePath(`/projects/${projectId}`);
  return { success: true };
}

export async function deleteProjectUpdate(projectId: string, updateId: string) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "Unauthorized" };
  if (!mongoose.isValidObjectId(projectId) || !mongoose.isValidObjectId(updateId)) {
    return { error: "Invalid ID" };
  }

  await connectDB();
  const user = await User.findOne({ email: session?.user?.email });
  if (!user) return { error: "User not found" };

  const project = await Project.findById(projectId);
  if (!project) return { error: "Project not found" };
  if (project.ownerId.toString() !== user._id.toString()) {
    return { error: "Only the project owner can delete updates" };
  }

  const existing = Array.isArray(project.updates) ? project.updates : [];
  const filtered = existing.filter((u) => u._id?.toString() !== updateId);
  if (filtered.length === existing.length) {
    return { error: "Update not found" };
  }
  project.updates = filtered;
  project.markModified("updates");

  await project.save();
  revalidatePath(`/projects/${projectId}`);
  return { success: true };
}
