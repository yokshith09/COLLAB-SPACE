import { auth } from "@/auth";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongoose";
import { User, Note } from "@/lib/models";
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
  const content = typeof body?.content === "string" ? body.content.trim() : "";
  if (!isValidObjectId(projectId)) {
    return NextResponse.json({ error: "Invalid projectId" }, { status: 400 });
  }
  if (!title || !content) {
    return NextResponse.json({ error: "Title and content are required" }, { status: 400 });
  }
  const membership = await getActiveTeamMembership(user._id.toString(), projectId);
  if (!membership) return NextResponse.json({ error: "Not a team member" }, { status: 403 });
  const note = await Note.create({ title, content, projectId, createdBy: user._id });
  return NextResponse.json({
    ...note.toObject(),
    id: note._id.toString(),
    author: { id: user._id.toString(), name: user.name },
  }, { status: 201 });
}
