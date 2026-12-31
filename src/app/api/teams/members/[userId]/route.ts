import { auth } from "@/auth";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongoose";
import { User, Project, TeamMember } from "@/lib/models";
import { isValidObjectId, sameObjectId } from "@/lib/auth-guards";

export async function DELETE(req: Request, { params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  if (!isValidObjectId(userId)) {
    return NextResponse.json({ error: "Invalid userId" }, { status: 400 });
  }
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

  const body = await req.json().catch(() => null);
  const projectId = typeof body?.projectId === "string" ? body.projectId : "";
  if (!isValidObjectId(projectId)) {
    return NextResponse.json({ error: "Invalid projectId" }, { status: 400 });
  }

  let removalReason: string | undefined;
  if (
    body?.removalReason !== undefined &&
    body?.removalReason !== null &&
    body?.removalReason !== ""
  ) {
    if (typeof body.removalReason !== "string") {
      return NextResponse.json({ error: "Invalid removalReason" }, { status: 400 });
    }
    const trimmed = body.removalReason.trim();
    if (trimmed.length > 500) {
      return NextResponse.json(
        { error: "Removal reason must be 500 characters or fewer" },
        { status: 400 }
      );
    }
    removalReason = trimmed || undefined;
  }

  const project = await Project.findById(projectId).select("ownerId").lean();
  if (!project || !sameObjectId(project.ownerId, user._id)) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }
  if (sameObjectId(userId, project.ownerId)) {
    return NextResponse.json({ error: "Project owner cannot be removed" }, { status: 400 });
  }
  const removed = await TeamMember.findOneAndUpdate(
    { userId, projectId, removedAt: { $exists: false } },
    { $set: { removedAt: new Date(), removalReason } },
    { new: true }
  );
  if (!removed) {
    return NextResponse.json({ error: "Active team member not found" }, { status: 404 });
  }
  return NextResponse.json({ success: true });
}
