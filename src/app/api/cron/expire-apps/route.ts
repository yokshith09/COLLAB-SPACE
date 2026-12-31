import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongoose";
import { Application, Notification, Project } from "@/lib/models";
import { isCronAuthorized } from "@/lib/auth-guards";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  if (!isCronAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    await connectDB();
    const now = new Date();

    const expiredApps = await Application.find({
      status: "PENDING",
      expiresAt: { $lte: now },
    })
      .select("_id userId projectId type")
      .lean();

    if (expiredApps.length === 0) {
      return NextResponse.json({ expired: 0, notified: 0 });
    }

    const result = await Application.updateMany(
      {
        _id: { $in: expiredApps.map((a) => a._id) },
        status: "PENDING",
        expiresAt: { $lte: now },
      },
      { $set: { status: "EXPIRED" } }
    );

    if (result.modifiedCount === 0) {
      return NextResponse.json({ expired: 0, notified: 0 });
    }

    const projectIds = Array.from(
      new Set(expiredApps.map((a) => a.projectId.toString()))
    );
    const projects = await Project.find({ _id: { $in: projectIds } })
      .select("_id title")
      .lean();
    const projectTitleMap = new Map(
      projects.map((p) => [p._id.toString(), p.title])
    );

    const notifications = expiredApps
      .map((app) => {
        const title = projectTitleMap.get(app.projectId.toString());
        if (!title) return null;
        const isInvitation = app.type === "INVITATION";
        return {
          userId: app.userId,
          type: isInvitation ? "invitation_expired" : "application_expired",
          message: isInvitation
            ? `Your invitation to "${title}" expired (no response in 14 days)`
            : `Your application to "${title}" expired (no response in 14 days)`,
          link: `/projects/${app.projectId}`,
        };
      })
      .filter((n): n is NonNullable<typeof n> => n !== null);

    if (notifications.length > 0) {
      await Notification.insertMany(notifications, { ordered: false });
    }

    return NextResponse.json({
      expired: result.modifiedCount,
      notified: notifications.length,
    });
  } catch (error) {
    console.error(
      "expire-apps cron failed:",
      error instanceof Error ? error.name : "UnknownError"
    );
    return NextResponse.json(
      { error: "Failed to expire applications" },
      { status: 500 }
    );
  }
}
