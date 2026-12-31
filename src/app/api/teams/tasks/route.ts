import { auth } from "@/auth";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongoose";
import { User, Task, Notification } from "@/lib/models";
import { getActiveTeamMembership, isValidObjectId, sameObjectId } from "@/lib/auth-guards";
import { checkRateLimit } from "@/lib/rate-limit";
import { parseValidDate } from "@/lib/validation";

export async function POST(req: Request) {
  const session = await auth();
  const sessionEmail = session?.user?.email;
  const sessionId = session?.user?.id;
  if (!sessionEmail && !sessionId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await connectDB();
  const user = sessionEmail
    ? await User.findOne({ email: sessionEmail }).select("_id").lean()
    : sessionId && isValidObjectId(sessionId)
      ? await User.findById(sessionId).select("_id").lean()
      : null;
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const rl = checkRateLimit(`team-task:${user._id.toString()}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Please retry in ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: Record<string, unknown> | null = null;
  try {
    const parsed = await req.json();
    body = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const projectId = typeof body?.projectId === "string" ? body.projectId : "";
  if (!isValidObjectId(projectId)) {
    return NextResponse.json({ error: "Invalid projectId" }, { status: 400 });
  }
  if (typeof body?.title !== "string") {
    return NextResponse.json({ error: "Title is required" }, { status: 400 });
  }
  const title = body.title.trim();
  if (!title || title.length > 160) {
    return NextResponse.json(
      { error: "Title must be between 1 and 160 characters" },
      { status: 400 }
    );
  }

  let description: string | undefined;
  if (body?.description !== undefined && body?.description !== null && body?.description !== "") {
    if (typeof body.description !== "string") {
      return NextResponse.json({ error: "Invalid description" }, { status: 400 });
    }
    const trimmed = body.description.trim();
    if (trimmed.length > 4000) {
      return NextResponse.json(
        { error: "Description must be 4000 characters or fewer" },
        { status: 400 }
      );
    }
    description = trimmed || undefined;
  }

  let assignedTo: string | undefined;
  if (body?.assignedTo !== undefined && body?.assignedTo !== null && body?.assignedTo !== "") {
    if (typeof body.assignedTo !== "string" || !isValidObjectId(body.assignedTo)) {
      return NextResponse.json({ error: "Invalid assignedTo" }, { status: 400 });
    }
    assignedTo = body.assignedTo;
  }

  let parsedDueDate: Date | undefined;
  if (body?.dueDate !== undefined && body?.dueDate !== null && body?.dueDate !== "") {
    const due = parseValidDate(body.dueDate);
    if (!due) {
      return NextResponse.json({ error: "Invalid dueDate" }, { status: 400 });
    }
    parsedDueDate = due;
  }

  let parsedBounty: number | undefined;
  if (
    body?.bountyAmount !== undefined &&
    body?.bountyAmount !== null &&
    body?.bountyAmount !== ""
  ) {
    const num =
      typeof body.bountyAmount === "number"
        ? body.bountyAmount
        : typeof body.bountyAmount === "string"
          ? Number(body.bountyAmount.trim())
          : NaN;
    if (!Number.isFinite(num) || num <= 0 || num > 1_000_000) {
      return NextResponse.json(
        { error: "Bounty amount must be greater than 0 and at most 1,000,000" },
        { status: 400 }
      );
    }
    parsedBounty = num;
  }

  const membership = await getActiveTeamMembership(user._id.toString(), projectId);
  if (!membership) return NextResponse.json({ error: "Not a team member" }, { status: 403 });

  if (assignedTo) {
    const assigneeMembership = await getActiveTeamMembership(assignedTo, projectId);
    if (!assigneeMembership) {
      return NextResponse.json(
        { error: "Assignee must be an active team member" },
        { status: 400 }
      );
    }
  }

  const task = await Task.create({
    title,
    description,
    projectId,
    assignedTo,
    dueDate: parsedDueDate,
    bountyAmount: parsedBounty,
    ...(parsedBounty !== undefined ? { bountyStatus: "OPEN" as const } : {}),
  });

  if (assignedTo && !sameObjectId(assignedTo, user._id)) {
    await Notification.create({
      userId: assignedTo,
      type: "task_assigned",
      message: `New task assigned: "${title}"`,
      link: `/team/${projectId}`,
    });
  }

  return NextResponse.json(
    {
      id: task._id.toString(),
      title: task.title,
      description: task.description ?? "",
      status: task.status,
      assignedTo: task.assignedTo?.toString() ?? "",
      dueDate: task.dueDate ? task.dueDate.toISOString() : null,
      projectId: task.projectId.toString(),
      bountyAmount: task.bountyAmount ?? null,
      bountyStatus: task.bountyAmount ? (task.bountyStatus ?? "OPEN") : null,
      createdAt: task.createdAt.toISOString(),
    },
    { status: 201 }
  );
}
