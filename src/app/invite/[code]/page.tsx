import mongoose from "mongoose";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongoose";
import { Application, Project, TeamMember, User } from "@/lib/models";
import { getActiveTeamMembership, sameObjectId } from "@/lib/auth-guards";
import { checkRateLimit } from "@/lib/rate-limit";
import { Button } from "@/components/ui/button";

interface LeanInviteProject {
  _id: mongoose.Types.ObjectId;
  title: string;
  status: string;
  teamSizeMax: number;
  isPrivate: boolean;
  ownerId?: { _id?: mongoose.Types.ObjectId; name?: string } | null;
}

export default async function InvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { code } = await params;
  const sp = await searchParams;
  const trimmedCode = (code || "").trim();
  if (!trimmedCode || trimmedCode.length > 128) {
    return (
      <div className="flex min-h-[70svh] items-center justify-center p-4">
        <div className="max-w-md space-y-3 rounded-2xl border border-[#e5e5e0] bg-white p-8 text-center">
          <h1 className="text-xl font-semibold text-[#111113]">Invalid link</h1>
          <p className="text-sm text-[#56565c]">This invite link is invalid or expired.</p>
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/projects">Browse projects</Link>
          </Button>
        </div>
      </div>
    );
  }

  let sessionEmail: string | null = null;
  try {
    const session = await auth();
    sessionEmail = session?.user?.email ?? null;
  } catch {
    sessionEmail = null;
  }

  await connectDB();
  const [rawProject, dbUser] = await Promise.all([
    Project.findOne({ inviteCode: trimmedCode })
      .select("title status teamSizeMax isPrivate ownerId")
      .populate("ownerId", "name")
      .lean(),
    sessionEmail ? User.findOne({ email: sessionEmail }).select("_id").lean() : Promise.resolve(null),
  ]);

  if (!rawProject) {
    return (
      <div className="flex min-h-[70svh] items-center justify-center p-4">
        <div className="max-w-md space-y-3 rounded-2xl border border-[#e5e5e0] bg-white p-8 text-center">
          <h1 className="text-xl font-semibold text-[#111113]">Invalid link</h1>
          <p className="text-sm text-[#56565c]">This invite link is invalid or expired.</p>
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/projects">Browse projects</Link>
          </Button>
        </div>
      </div>
    );
  }

  const p = rawProject as unknown as LeanInviteProject;
  const projectId = p._id.toString();
  const userId = dbUser?._id?.toString() ?? null;

  const [teamCount, existingMembership, existingApp] = await Promise.all([
    TeamMember.countDocuments({
      projectId: p._id,
      removedAt: { $exists: false },
    }),
    userId ? getActiveTeamMembership(userId, projectId) : Promise.resolve(null),
    userId
      ? Application.findOne({ userId: dbUser!._id, projectId: p._id })
          .select("type status")
          .lean()
      : Promise.resolve(null),
  ]);

  const isOwner = Boolean(userId && sameObjectId(p.ownerId?._id, userId));
  const isMember = Boolean(existingMembership);
  const hasPendingInvite = Boolean(
    existingApp &&
      (existingApp as { type?: string; status?: string }).type === "INVITATION" &&
      (existingApp as { status?: string }).status === "PENDING"
  );
  const canViewDirectly = !p.isPrivate || isOwner || isMember || hasPendingInvite;
  const hasBlockingApplication = Boolean(existingApp && !hasPendingInvite);

  async function redeemInviteAction(formData: FormData) {
    "use server";

    const submittedCode = String(formData.get("inviteCode") || "").trim();
    if (!submittedCode || submittedCode.length > 128) {
      redirect("/projects");
    }

    const actionSession = await auth();
    if (!actionSession?.user?.email) {
      redirect("/sign-in");
    }

    await connectDB();
    const user = await User.findOne({ email: actionSession.user.email }).select("_id").lean();
    if (!user) {
      redirect("/sign-in");
    }

    const rl = checkRateLimit(`invite-link:${user._id.toString()}`, 10, 15 * 60 * 1000);
    if (!rl.allowed) {
      redirect(`/invite/${encodeURIComponent(submittedCode)}?notice=ratelimit`);
    }

    const project = await Project.findOne({ inviteCode: submittedCode })
      .select("_id ownerId isPrivate status")
      .lean();
    if (!project) {
      redirect("/projects");
    }

    const targetProjectId = project._id.toString();
    if (sameObjectId(project.ownerId, user._id)) {
      redirect(`/projects/${targetProjectId}`);
    }

    const member = await getActiveTeamMembership(user._id.toString(), targetProjectId);
    if (member) {
      redirect(`/projects/${targetProjectId}`);
    }

    const currentApp = await Application.findOne({
      userId: user._id,
      projectId: project._id,
    })
      .select("type status")
      .lean();

    if (currentApp) {
      if (
        (currentApp as { type?: string }).type === "INVITATION" &&
        (currentApp as { status?: string }).status === "PENDING"
      ) {
        redirect(`/projects/${targetProjectId}`);
      }
      if (!project.isPrivate) {
        redirect(`/projects/${targetProjectId}`);
      }
      redirect(`/invite/${encodeURIComponent(submittedCode)}?notice=exists`);
    }

    if (project.isPrivate) {
      try {
        await Application.create({
          userId: user._id,
          projectId: project._id,
          type: "INVITATION",
          invitedBy: project.ownerId,
          message: "Accessed via private invite link.",
          roleRequested: "member",
          status: "PENDING",
          expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        });
      } catch (err) {
        const isDuplicate = Boolean(
          err && typeof err === "object" && "code" in err && (err as { code?: number }).code === 11000
        );
        if (!isDuplicate) {
          throw err;
        }
      }
    }

    redirect(`/projects/${targetProjectId}`);
  }

  return (
    <div className="flex min-h-[70svh] items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-[#e5e5e0] bg-white p-8 text-center">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#1d4ed8]">
          Private invite
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-[#111113]">{p.title}</h1>
        <p className="text-sm text-[#56565c]">by {p.ownerId?.name ?? "Project lead"}</p>
        <p className="text-sm text-[#56565c] tabular">
          {teamCount}/{p.teamSizeMax} seats · {p.status}
        </p>
        {sp.notice === "ratelimit" && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Too many invite attempts. Please try again in a few minutes.
          </p>
        )}
        {(sp.notice === "exists" || (userId && hasBlockingApplication && p.isPrivate && !canViewDirectly)) && (
          <p className="rounded-lg bg-[#f4f4f0] px-3 py-2 text-xs text-[#56565c]">
            You already have a prior request on this project. Contact the project lead for access.
          </p>
        )}
        {!userId ? (
          <div className="space-y-2 pt-2">
            <Button asChild className="w-full rounded-full bg-[#1d4ed8] text-white hover:bg-[#1e40af]">
              <Link href="/sign-up">Sign up to join</Link>
            </Button>
            <Button asChild variant="outline" className="w-full rounded-full">
              <Link href="/sign-in">Sign in</Link>
            </Button>
          </div>
        ) : canViewDirectly ? (
          <Button asChild className="w-full rounded-full bg-[#111113] text-white hover:bg-[#1d4ed8]">
            <Link href={`/projects/${projectId}`}>View project</Link>
          </Button>
        ) : hasBlockingApplication ? (
          <Button asChild variant="outline" className="w-full rounded-full">
            <Link href="/projects">Browse projects</Link>
          </Button>
        ) : (
          <form action={redeemInviteAction}>
            <input type="hidden" name="inviteCode" value={trimmedCode} />
            <Button type="submit" className="w-full rounded-full bg-[#111113] text-white hover:bg-[#1d4ed8]">
              Join / View project
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
