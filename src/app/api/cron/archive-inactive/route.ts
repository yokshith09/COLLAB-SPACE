import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongoose";
import { Project, Message, Task, Note } from "@/lib/models";
import { isCronAuthorized } from "@/lib/auth-guards";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  if (!isCronAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    await connectDB();
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const candidateProjects = await Project.find({
      status: { $in: ["OPEN", "FULL", "ACTIVE"] },
      updatedAt: { $lte: thirtyDaysAgo },
    }).select("_id title");

    const candidateIds = candidateProjects.map((p) => p._id);
    if (candidateIds.length === 0) {
      return NextResponse.json({ archived: 0, projects: [] });
    }

    const [recentMessages, recentTasks, recentNotes] = await Promise.all([
      Message.find({
        projectId: { $in: candidateIds },
        createdAt: { $gte: thirtyDaysAgo },
      })
        .select("projectId")
        .lean(),
      Task.find({
        projectId: { $in: candidateIds },
        createdAt: { $gte: thirtyDaysAgo },
      })
        .select("projectId")
        .lean(),
      Note.find({
        projectId: { $in: candidateIds },
        $or: [
          { updatedAt: { $gte: thirtyDaysAgo } },
          { createdAt: { $gte: thirtyDaysAgo } },
        ],
      })
        .select("projectId")
        .lean(),
    ]);

    const activeProjectIds = new Set<string>([
      ...recentMessages.map((m) => m.projectId.toString()),
      ...recentTasks.map((t) => t.projectId.toString()),
      ...recentNotes.map((n) => n.projectId.toString()),
    ]);
    const inactiveProjects = candidateProjects.filter(
      (p) => !activeProjectIds.has(p._id.toString())
    );

    let archived = 0;
    if (inactiveProjects.length > 0) {
      const result = await Project.updateMany(
        {
          _id: { $in: inactiveProjects.map((p) => p._id) },
          status: { $in: ["OPEN", "FULL", "ACTIVE"] },
          updatedAt: { $lte: thirtyDaysAgo },
        },
        { $set: { status: "CANCELLED" } }
      );
      archived = result.modifiedCount;
    }

    return NextResponse.json({
      archived,
      projects: inactiveProjects.map((p) => p.title),
    });
  } catch (error) {
    console.error(
      "archive-inactive cron failed:",
      error instanceof Error ? error.name : "UnknownError"
    );
    return NextResponse.json(
      { error: "Failed to archive inactive projects" },
      { status: 500 }
    );
  }
}
