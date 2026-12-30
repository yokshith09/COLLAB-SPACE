import { auth } from "@/auth";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongoose";
import { User, Task, Notification } from "@/lib/models";
import { getActiveTeamMembership, isValidObjectId } from "@/lib/auth-guards";

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await connectDB();
  const user = await User.findOne({ email: session.user.email });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  const body = await req.json().catch(() => null);
  const projectId = typeof body?.projectId === "string" ? body.projectId : "";
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const description = typeof body?.description === "string" ? body.description : undefined;
  const assignedTo = body?.assignedTo ? String(body.assignedTo) : undefined;
  const dueDate = body?.dueDate;
  const bountyAmount = body?.bountyAmount;
  if (!isValidObjectId(projectId)) {
    return NextResponse.json({ error: "Invalid projectId" }, { status: 400 });
  }
  if (!title) {
    return NextResponse.json({ error: "Title is required" }, { status: 400 });
  }
  if (assignedTo && !isValidObjectId(assignedTo)) {
    return NextResponse.json({ error: "Invalid assignedTo" }, { status: 400 });
  }
  const membership = await getActiveTeamMembership(user._id.toString(), projectId);
  if (!membership) return NextResponse.json({ error: "Not a team member" }, { status: 403 });
  const parsedBounty = bountyAmount ? Number(bountyAmount) : undefined;
  const task = await Task.create({
    title,
    description: description || undefined,
    projectId,
    assignedTo: assignedTo || undefined,
    dueDate: dueDate ? new Date(dueDate) : undefined,
    bountyAmount: parsedBounty && Number.isFinite(parsedBounty) ? parsedBounty : undefined,
  });
  if (assignedTo && assignedTo !== user._id.toString()) {
    await Notification.create({
      userId: assignedTo,
      type: "task_assigned",
      message: `New task assigned: "${title}"`,
      link: `/team/${projectId}`,
    });
  }
  return NextResponse.json({ ...task.toObject(), id: task._id.toString() }, { status: 201 });
}
