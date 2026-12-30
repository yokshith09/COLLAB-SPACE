import { auth } from "@/auth";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongoose";
import { Task, User } from "@/lib/models";
import { getActiveTeamMembership, isValidObjectId } from "@/lib/auth-guards";

type AllowedTaskStatus = "TODO" | "IN_PROGRESS" | "DONE";
type AllowedBountyStatus = "OPEN" | "CLAIMED";

const ALLOWED_STATUSES = new Set<AllowedTaskStatus>(["TODO", "IN_PROGRESS", "DONE"]);
const ALLOWED_BOUNTY_STATUSES = new Set<AllowedBountyStatus>(["OPEN", "CLAIMED"]);

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isValidObjectId(id)) return NextResponse.json({ error: "Invalid task ID" }, { status: 400 });
  await connectDB();
  const user = await User.findOne({ email: session.user.email }).select("_id").lean();
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  const existingTask = await Task.findById(id);
  if (!existingTask) return NextResponse.json({ error: "Task not found" }, { status: 404 });
  const membership = await getActiveTeamMembership(
    user._id.toString(),
    existingTask.projectId.toString()
  );
  if (!membership) return NextResponse.json({ error: "Not a team member" }, { status: 403 });

  const body = await req.json().catch(() => null);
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
    updateData.bountyStatus = body.bountyStatus as AllowedBountyStatus;
  }
  if (Object.keys(updateData).length === 0) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  const task = await Task.findByIdAndUpdate(id, updateData, { new: true });
  if (!task) return NextResponse.json({ error: "Task not found" }, { status: 404 });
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
