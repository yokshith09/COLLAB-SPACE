import { auth } from "@/auth";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongoose";
import { Project, Task, User } from "@/lib/models";
import { getActiveTeamMembership, isValidObjectId, sameObjectId } from "@/lib/auth-guards";
import { checkRateLimit } from "@/lib/rate-limit";

type AllowedTaskStatus = "TODO" | "IN_PROGRESS" | "DONE";
type AllowedBountyStatus = "OPEN" | "CLAIMED";

const ALLOWED_STATUSES = new Set<AllowedTaskStatus>(["TODO", "IN_PROGRESS", "DONE"]);
const ALLOWED_BOUNTY_STATUSES = new Set<AllowedBountyStatus>(["OPEN", "CLAIMED"]);

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();
  const sessionEmail = session?.user?.email;
  const sessionId = session?.user?.id;
  if (!sessionEmail && !sessionId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isValidObjectId(id)) return NextResponse.json({ error: "Invalid task ID" }, { status: 400 });
  await connectDB();
  const user = sessionEmail
    ? await User.findOne({ email: sessionEmail }).select("_id").lean()
    : sessionId && isValidObjectId(sessionId)
      ? await User.findById(sessionId).select("_id").lean()
      : null;
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const rl = checkRateLimit(`team-task-update:${user._id.toString()}`, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Please retry in ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const existingTask = await Task.findById(id);
  if (!existingTask) return NextResponse.json({ error: "Task not found" }, { status: 404 });
  const membership = await getActiveTeamMembership(
    user._id.toString(),
    existingTask.projectId.toString()
  );
  if (!membership) return NextResponse.json({ error: "Not a team member" }, { status: 403 });

  let body: Record<string, unknown> | null = null;
  try {
    const parsed = await req.json();
    body = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const updateData: { status?: AllowedTaskStatus; bountyStatus?: AllowedBountyStatus } = {};
  if (body?.status !== undefined) {
    if (typeof body.status !== "string" || !ALLOWED_STATUSES.has(body.status as AllowedTaskStatus)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }
    updateData.status = body.status as AllowedTaskStatus;
  }
  if (body?.bountyStatus !== undefined) {
    if (
      typeof body.bountyStatus !== "string" ||
      !ALLOWED_BOUNTY_STATUSES.has(body.bountyStatus as AllowedBountyStatus)
    ) {
      return NextResponse.json({ error: "Invalid bountyStatus" }, { status: 400 });
    }
    const nextBountyStatus = body.bountyStatus as AllowedBountyStatus;
    if (typeof existingTask.bountyAmount !== "number" || existingTask.bountyAmount <= 0) {
      return NextResponse.json(
        { error: "Cannot update bounty status on a task without a bounty" },
        { status: 400 }
      );
    }
    if (existingTask.bountyStatus === "PAID") {
      return NextResponse.json(
        { error: "Paid bounties cannot be modified" },
        { status: 400 }
      );
    }
    if (existingTask.bountyStatus === "CLAIMED" && nextBountyStatus === "OPEN") {
      const project = await Project.findById(existingTask.projectId).select("ownerId").lean();
      if (!project || !sameObjectId(project.ownerId, user._id)) {
        return NextResponse.json(
          { error: "Only the project owner can reopen a claimed bounty" },
          { status: 403 }
        );
      }
    }
    updateData.bountyStatus = nextBountyStatus;
  }
  if (Object.keys(updateData).length === 0) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  const filter: Record<string, unknown> = { _id: existingTask._id };
  if (updateData.bountyStatus !== undefined) {
    filter.bountyStatus = existingTask.bountyStatus ?? { $exists: false };
  }

  const task = await Task.findOneAndUpdate(filter, { $set: updateData }, { new: true });
  if (!task) {
    return NextResponse.json(
      { error: "Task bounty status changed; please refresh and try again" },
      { status: 409 }
    );
  }
  return NextResponse.json({
    id: task._id.toString(),
    title: task.title,
    description: task.description,
    status: task.status,
    assignedTo: task.assignedTo?.toString(),
    dueDate: task.dueDate,
    projectId: task.projectId.toString(),
    bountyAmount: task.bountyAmount,
    bountyStatus: task.bountyStatus,
    createdAt: task.createdAt,
  });
}
