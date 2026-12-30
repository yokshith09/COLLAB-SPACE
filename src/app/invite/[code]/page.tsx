import mongoose from "mongoose";
import Link from "next/link";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongoose";
import { Project, TeamMember } from "@/lib/models";
import { Button } from "@/components/ui/button";

interface LeanInviteProject {
  _id: mongoose.Types.ObjectId;
  title: string;
  status: string;
  teamSizeMax: number;
  ownerId?: { name?: string } | null;
}

export default async function InvitePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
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

  let userId: string | null = null;
  try {
    const session = await auth();
    userId = session?.user?.id ?? null;
  } catch {
    userId = null;
  }

  await connectDB();
  const rawProject = await Project.findOne({ inviteCode: trimmedCode })
    .select("title status teamSizeMax ownerId")
    .populate("ownerId", "name")
    .lean();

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
  const teamCount = await TeamMember.countDocuments({
    projectId: p._id,
    removedAt: { $exists: false },
  });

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
        {!userId ? (
          <div className="space-y-2 pt-2">
            <Button asChild className="w-full rounded-full bg-[#1d4ed8] text-white hover:bg-[#1e40af]">
              <Link href="/sign-up">Sign up to join</Link>
            </Button>
            <Button asChild variant="outline" className="w-full rounded-full">
              <Link href="/sign-in">Sign in</Link>
            </Button>
          </div>
        ) : (
          <Button asChild className="w-full rounded-full bg-[#111113] text-white hover:bg-[#1d4ed8]">
            <Link href={`/projects/${p._id.toString()}`}>View project</Link>
          </Button>
        )}
      </div>
    </div>
  );
}
