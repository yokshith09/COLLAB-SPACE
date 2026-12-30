import { auth } from "@/auth";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongoose";
import { User, Project, TeamMember } from "@/lib/models";
import { isValidObjectId } from "@/lib/auth-guards";

export async function DELETE(req: Request, { params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  if (!isValidObjectId(userId)) {
    return NextResponse.json({ error: "Invalid userId" }, { status: 400 });
  }
  const session = await auth();
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await connectDB();
  const user = await User.findOne({ email: session.user.email });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  const body = await req.json().catch(() => null);
  const projectId = typeof body?.projectId === "string" ? body.projectId : "";
  const removalReason = typeof body?.removalReason === "string" ? body.removalReason.trim() || undefined : undefined;
  if (!isValidObjectId(projectId)) {
    return NextResponse.json({ error: "Invalid projectId" }, { status: 400 });
  }
  const project = await Project.findById(projectId);
  if (!project || project.ownerId.toString() !== user._id.toString()) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }
  if (userId === project.ownerId.toString()) {
    return NextResponse.json({ error: "Project owner cannot be removed" }, { status: 400 });
  }
  await TeamMember.findOneAndUpdate(
    { userId, projectId, removedAt: { $exists: false } },
    { removedAt: new Date(), removalReason }
  );
  return NextResponse.json({ success: true });
}
