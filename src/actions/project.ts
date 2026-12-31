"use server";

import { auth } from "@/auth";
import { connectDB } from "@/lib/mongoose";
import { User, Project, Application, TeamMember, Notification } from "@/lib/models";
import type {
  IProjectHackathon,
  ProjectResourceKind,
  ProjectStatus,
  ProjectType,
} from "@/lib/models/Project";
import { PLANS, type PlanType } from "@/lib/plans";
import { isValidObjectId, sameObjectId } from "@/lib/auth-guards";
import {
  parseAllowedMediaUrl,
  parseHttpUrl,
  parseValidDate,
  sanitizeStringArray,
} from "@/lib/validation";
import { revalidatePath } from "next/cache";

const VALID_RESOURCE_KINDS: ReadonlySet<ProjectResourceKind> = new Set([
  "REPO",
  "FIGMA",
  "DOCS",
  "DEMO",
  "OTHER",
]);

const ALLOWED_STATUSES: ReadonlySet<ProjectStatus> = new Set([
  "OPEN",
  "FULL",
  "ACTIVE",
  "COMPLETED",
  "CANCELLED",
  "ON_HOLD",
  "SUSPENDED",
]);

function validateHttpUrl(raw?: unknown): { value?: string; error?: string } {
  if (raw === undefined || raw === null) return { value: undefined };
  if (typeof raw !== "string") return { error: "Links must be valid http:// or https:// URLs" };
  const trimmed = raw.trim();
  if (!trimmed) return { value: undefined };
  const parsed = parseHttpUrl(trimmed);
  if (!parsed) {
    return { error: "Links must start with http:// or https://" };
  }
  return { value: parsed };
}

function isDuplicateKeyError(err: unknown): boolean {
  return Boolean(
    err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code?: number }).code === 11000
  );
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

  if (
    typeof data?.title !== "string" ||
    typeof data?.description !== "string" ||
    typeof data?.problemStatement !== "string" ||
    typeof data?.domain !== "string"
  ) {
    return { error: "Invalid project details" };
  }

  const title = data.title.trim();
  const description = data.description.trim();
  const problemStatement = data.problemStatement.trim();
  const domain = data.domain.trim();

  if (!title || title.length > 100) {
    return { error: "Project title must be between 1 and 100 characters" };
  }
  if (!description || description.length > 5000) {
    return { error: "Description must be between 1 and 5000 characters" };
  }
  if (!problemStatement || problemStatement.length > 2500) {
    return { error: "Problem statement must be between 1 and 2500 characters" };
  }
  if (!domain || domain.length > 60) {
    return { error: "Domain must be between 1 and 60 characters" };
  }

  const requiredSkills = sanitizeStringArray(data.requiredSkills, {
    maxItems: 20,
    maxItemLength: 50,
    dedupeCaseInsensitive: true,
  });

  let parsedDeadline: Date | undefined;
  if (data.deadline !== null && data.deadline !== undefined && String(data.deadline) !== "") {
    const validDeadline = parseValidDate(data.deadline);
    if (!validDeadline) {
      return { error: "Invalid deadline date" };
    }
    parsedDeadline = validDeadline;
  }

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

  const isPrivate = Boolean(data.isPrivate);
  const inviteCode = isPrivate ? crypto.randomUUID() : undefined;

  const projectType: ProjectType =
    data.projectType === "HACKATHON" ? "HACKATHON" : "PROJECT";

  let hackathon: IProjectHackathon | undefined;
  if (projectType === "HACKATHON" && data.hackathon && typeof data.hackathon === "object") {
    const eventName =
      typeof data.hackathon.eventName === "string"
        ? data.hackathon.eventName.trim().slice(0, 120) || undefined
        : undefined;
    const track =
      typeof data.hackathon.track === "string"
        ? data.hackathon.track.trim().slice(0, 100) || undefined
        : undefined;
    const prizeOrGoal =
      typeof data.hackathon.prizeOrGoal === "string"
        ? data.hackathon.prizeOrGoal.trim().slice(0, 120) || undefined
        : undefined;
    if (eventName || track || prizeOrGoal) {
      hackathon = { eventName, track, prizeOrGoal };
    }
  }

  const project = await Project.create({
    title,
    description,
    problemStatement,
    domain,
    teamSizeMax: allowedTeamSize,
    requiredSkills,
    deadline: parsedDeadline,
    isPrivate,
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
  if (!isValidObjectId(projectId)) return { error: "Invalid project ID" };

  if (typeof message !== "string") return { error: "Application message is required" };
  const cleanMessage = message.trim();
  if (!cleanMessage) return { error: "Application message is required" };
  if (cleanMessage.length > 1500) {
    return { error: "Application message must be 1500 characters or fewer" };
  }

  const cleanRole =
    typeof roleRequested === "string" ? roleRequested.trim().slice(0, 80) || undefined : undefined;
  const cleanAvailability =
    typeof availability === "string" ? availability.trim().slice(0, 80) || undefined : undefined;

  await connectDB();
  const user = await User.findOne({ email: session?.user?.email });
  if (!user) return { error: "User not found" };

  const rawResume = resumeUrl !== undefined && resumeUrl !== "" ? resumeUrl : user.resumeUrl;
  let finalResumeUrl: string | undefined;
  if (rawResume !== undefined && rawResume !== null && rawResume !== "") {
    const resumeCheck = parseAllowedMediaUrl(rawResume, "resume");
    if (!resumeCheck.valid) {
      return { error: resumeCheck.error || "Invalid resume URL" };
    }
    finalResumeUrl = resumeCheck.value;
  }

  const project = await Project.findById(projectId);
  if (!project) return { error: "Project not found" };
  if (project.isPrivate) return { error: "This project is private and invite-only" };
  if (sameObjectId(project.ownerId, user._id)) {
    return { error: "You cannot apply to your own project" };
  }
  if (project.status !== "OPEN") return { error: "Project is not accepting applications" };

  const activeMember = await TeamMember.findOne({
    userId: user._id,
    projectId: project._id,
    removedAt: { $exists: false },
  });
  if (activeMember) return { error: "You are already a member of this project" };

  const existing = await Application.findOne({ userId: user._id, projectId: project._id });
  if (existing) return { error: "You already have an application for this project" };

  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);
  const todayApps = await Application.countDocuments({
    userId: user._id,
    type: { $ne: "INVITATION" },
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

  let application;
  try {
    application = await Application.create({
      userId: user._id,
      projectId: project._id,
      message: cleanMessage,
      roleRequested: cleanRole,
      availability: cleanAvailability,
      resumeUrl: finalResumeUrl,
      answers: sanitizedAnswers,
      expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
    });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return { error: "You already have an application for this project" };
    }
    throw err;
  }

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
  if (!isValidObjectId(projectId)) return { error: "Invalid project ID" };

  await connectDB();
  const user = await User.findOne({ email: session?.user?.email });
  if (!user) return { error: "User not found" };

  const project = await Project.findById(projectId);
  if (!project) return { error: "Project not found" };
  if (!sameObjectId(project.ownerId, user._id)) {
    return { error: "Only the project owner can update the showcase" };
  }

  if (data.githubUrl !== undefined) {
    const validated = validateHttpUrl(data.githubUrl);
    if (validated.error) return { error: `GitHub URL: ${validated.error}` };
    project.githubUrl = validated.value;
  }
  if (data.demoUrl !== undefined) {
    const validated = validateHttpUrl(data.demoUrl);
    if (validated.error) return { error: `Demo URL: ${validated.error}` };
    project.demoUrl = validated.value;
  }
  if (data.gallery !== undefined) {
    if (!Array.isArray(data.gallery)) {
      return { error: "Gallery must be a list of URLs" };
    }
    if (data.gallery.length > 10) {
      return { error: "Gallery supports up to 10 images" };
    }
    const nextGallery: string[] = [];
    for (const rawUrl of data.gallery) {
      const parsed = parseHttpUrl(rawUrl);
      if (!parsed) {
        return { error: "All gallery items must be valid http:// or https:// URLs" };
      }
      nextGallery.push(parsed);
    }
    project.gallery = nextGallery;
  }

  await project.save();
  revalidatePath(`/projects/${projectId}`);
  return { success: true };
}

export async function updateProjectStatus(projectId: string, status: ProjectStatus) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "Unauthorized" };
  if (!isValidObjectId(projectId)) return { error: "Invalid project ID" };
  if (typeof status !== "string" || !ALLOWED_STATUSES.has(status)) {
    return { error: "Invalid project status" };
  }

  await connectDB();
  const user = await User.findOne({ email: session?.user?.email });
  if (!user) return { error: "User not found" };

  const project = await Project.findById(projectId);
  if (!project) return { error: "Project not found" };
  if (!sameObjectId(project.ownerId, user._id)) {
    return { error: "Only the project owner can update status" };
  }
  if (project.status === "COMPLETED" && status !== "COMPLETED") {
    return { error: "Completed projects cannot change status" };
  }

  let nextStatus: ProjectStatus = status;
  const isRestoring =
    (project.status === "ON_HOLD" ||
      project.status === "SUSPENDED" ||
      project.status === "CANCELLED") &&
    (status === "OPEN" || status === "FULL");

  if (isRestoring) {
    const teamCount = await TeamMember.countDocuments({
      projectId: project._id,
      removedAt: { $exists: false },
    });
    if (status === "OPEN" && teamCount >= project.teamSizeMax) {
      nextStatus = "FULL";
    }
  }

  if (nextStatus === "COMPLETED") {
    const claimed = await Project.findOneAndUpdate(
      {
        _id: projectId,
        ownerId: user._id,
        completionPointsAwarded: { $ne: true },
      },
      { $set: { status: "COMPLETED", completionPointsAwarded: true } },
      { new: true }
    );

    if (claimed) {
      const { awardPoints, ACTION_POINTS } = await import("@/lib/gamification");
      await awardPoints(project.ownerId.toString(), ACTION_POINTS.PROJECT_COMPLETED);

      const team = await TeamMember.find({
        projectId: project._id,
        userId: { $ne: project.ownerId },
        role: { $ne: "admin" },
        removedAt: { $exists: false },
      });
      for (const member of team) {
        await awardPoints(member.userId.toString(), ACTION_POINTS.PROJECT_COMPLETED);
      }
    } else {
      await Project.findOneAndUpdate(
        { _id: projectId, ownerId: user._id },
        { $set: { status: "COMPLETED" } }
      );
    }
  } else {
    project.status = nextStatus;
    await project.save();
  }

  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/projects");
  revalidatePath("/dashboard");
  return { success: true, status: nextStatus };
}

export async function reactivateProject(projectId: string) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "Unauthorized" };
  if (!isValidObjectId(projectId)) return { error: "Invalid project ID" };

  await connectDB();
  const user = await User.findOne({ email: session?.user?.email });
  if (!user) return { error: "User not found" };

  const project = await Project.findById(projectId);
  if (!project) return { error: "Project not found" };
  if (!sameObjectId(project.ownerId, user._id)) {
    return { error: "Only the project owner can restore this project" };
  }
  if (
    project.status !== "CANCELLED" &&
    project.status !== "ON_HOLD" &&
    project.status !== "SUSPENDED"
  ) {
    return { error: "Only archived, paused, or suspended projects can be reactivated" };
  }

  const teamCount = await TeamMember.countDocuments({
    projectId: project._id,
    removedAt: { $exists: false },
  });

  project.status = teamCount >= project.teamSizeMax ? "FULL" : "OPEN";
  project.updatedAt = new Date();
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
  if (!isValidObjectId(projectId)) return { error: "Invalid project ID" };
  if (!input || typeof input !== "object") return { error: "Invalid project details" };

  await connectDB();
  const user = await User.findOne({ email: session?.user?.email });
  if (!user) return { error: "User not found" };

  const project = await Project.findById(projectId);
  if (!project) return { error: "Project not found" };
  if (!sameObjectId(project.ownerId, user._id)) {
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
    if (!Array.isArray(input.resources)) {
      return { error: "Resources must be a list" };
    }
    if (input.resources.length > 8) {
      return { error: "You can add up to 8 custom resources" };
    }
    const nextResources: { label: string; url: string; kind: ProjectResourceKind }[] = [];
    for (const item of input.resources) {
      if (!item || typeof item !== "object") continue;
      const label = typeof item.label === "string" ? item.label.trim().slice(0, 80) : "";
      const rawUrl = typeof item.url === "string" ? item.url.trim() : "";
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
    if (!Array.isArray(input.openRoles)) {
      return { error: "Open roles must be a list" };
    }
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
      if (!role || typeof role !== "object") continue;
      const title = typeof role.title === "string" ? role.title.trim().slice(0, 80) : "";
      if (!title) continue;
      const rawCount = Number.isFinite(role.count) ? Math.floor(role.count) : 1;
      const count = Math.max(1, Math.min(rawCount, 50));
      const rawFilled = Number.isFinite(role.filled ?? 0) ? Math.floor(role.filled ?? 0) : 0;
      const filled = Math.max(0, Math.min(rawFilled, count));
      const skills = sanitizeStringArray(role.skills, {
        maxItems: 10,
        maxItemLength: 40,
        dedupeCaseInsensitive: true,
      });
      const note =
        typeof role.note === "string" ? role.note.trim().slice(0, 240) || undefined : undefined;
      nextRoles.push({ title, count, filled, skills, note });
    }
    project.openRoles = nextRoles;
  }

  if (input.commitment !== undefined) {
    const c = input.commitment && typeof input.commitment === "object" ? input.commitment : {};
    const hoursPerWeek =
      typeof c.hoursPerWeek === "string" ? c.hoursPerWeek.trim().slice(0, 80) || undefined : undefined;
    const timezone =
      typeof c.timezone === "string" ? c.timezone.trim().slice(0, 80) || undefined : undefined;
    const cadence =
      typeof c.cadence === "string" ? c.cadence.trim().slice(0, 80) || undefined : undefined;
    const communication =
      typeof c.communication === "string" ? c.communication.trim().slice(0, 80) || undefined : undefined;
    const hasAny = Boolean(hoursPerWeek || timezone || cadence || communication);
    project.commitment = hasAny
      ? { hoursPerWeek, timezone, cadence, communication }
      : undefined;
  }

  if (input.screeningQuestions !== undefined) {
    if (!Array.isArray(input.screeningQuestions)) {
      return { error: "Screening questions must be a list" };
    }
    const nextQuestions = input.screeningQuestions
      .filter((q): q is string => typeof q === "string")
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
  if (!isValidObjectId(projectId)) return { error: "Invalid project ID" };
  if (typeof title !== "string" || typeof body !== "string") {
    return { error: "Update title and details are required" };
  }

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
  if (!sameObjectId(project.ownerId, user._id)) {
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
  if (!isValidObjectId(projectId) || !isValidObjectId(updateId)) {
    return { error: "Invalid ID" };
  }

  await connectDB();
  const user = await User.findOne({ email: session?.user?.email });
  if (!user) return { error: "User not found" };

  const project = await Project.findById(projectId);
  if (!project) return { error: "Project not found" };
  if (!sameObjectId(project.ownerId, user._id)) {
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
