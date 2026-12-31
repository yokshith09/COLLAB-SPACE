import type mongoose from "mongoose";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { connectDB } from "@/lib/mongoose";
import { User, Project, TeamMember, Application } from "@/lib/models";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { MailOpen, Plus, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { InvitationCard } from "@/components/notifications/invitation-card";

interface LeanRecommendedProject {
  _id: mongoose.Types.ObjectId;
  title: string;
  problemStatement: string;
  requiredSkills?: string[];
  matchScore?: number;
}

interface LeanOwnedProject {
  _id: mongoose.Types.ObjectId;
  title: string;
  status: string;
  teamSizeMax: number;
}

interface PopulatedProjectRef {
  _id: mongoose.Types.ObjectId;
  title: string;
  ownerId?: mongoose.Types.ObjectId | null;
}

interface PopulatedUserRef {
  name?: string;
  avatar?: string;
}

interface LeanMembership {
  _id: mongoose.Types.ObjectId;
  role: string;
  projectId: PopulatedProjectRef | null;
}

interface LeanInvitation {
  _id: mongoose.Types.ObjectId;
  message: string;
  roleRequested?: string;
  status: string;
  createdAt: Date | string;
  projectId: PopulatedProjectRef | null;
  invitedBy?: PopulatedUserRef | null;
}

interface LeanApplication {
  _id: mongoose.Types.ObjectId;
  status: string;
  projectId: PopulatedProjectRef | null;
}

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user?.email) redirect("/sign-in");

  await connectDB();
  const user = await User.findOne({ email: session.user.email });
  if (!user) redirect("/sign-in");

  const uid = user._id;
  const { getRecommendedProjects } = await import("@/lib/matching");
  let recommendedProjects: LeanRecommendedProject[] = await getRecommendedProjects(
    uid.toString()
  );

  if (recommendedProjects.length === 0) {
    recommendedProjects = (await Project.find({
      status: "OPEN",
      ownerId: { $ne: uid },
      isPrivate: { $ne: true },
    })
      .sort({ createdAt: -1 })
      .limit(6)
      .lean()) as unknown as LeanRecommendedProject[];
  }

  const [ownedProjectsRaw, membershipsRaw, receivedInvitationsRaw, submittedApplicationsRaw] =
    await Promise.all([
      Project.find({ ownerId: uid }).sort({ createdAt: -1 }).lean(),
      TeamMember.find({ userId: uid, removedAt: { $exists: false } })
        .populate("projectId", "title ownerId")
        .lean(),
      Application.find({ userId: uid, type: "INVITATION" })
        .populate("projectId", "title ownerId")
        .populate("invitedBy", "name avatar")
        .sort({ createdAt: -1 })
        .lean(),
      Application.find({ userId: uid, type: { $ne: "INVITATION" } })
        .populate("projectId", "title")
        .sort({ createdAt: -1 })
        .lean(),
    ]);

  const ownedProjects = ownedProjectsRaw as unknown as LeanOwnedProject[];
  const memberships = (membershipsRaw as unknown as LeanMembership[]).filter(
    (t): t is LeanMembership & { projectId: PopulatedProjectRef } => Boolean(t.projectId?._id)
  );
  const receivedInvitations = (receivedInvitationsRaw as unknown as LeanInvitation[]).filter(
    (inv): inv is LeanInvitation & { projectId: PopulatedProjectRef } => Boolean(inv.projectId?._id)
  );
  const submittedApplications = (
    submittedApplicationsRaw as unknown as LeanApplication[]
  ).filter((a): a is LeanApplication & { projectId: PopulatedProjectRef } =>
    Boolean(a.projectId?._id)
  );

  const ownedProjectIds = ownedProjects.map((p) => p._id);
  const teamAgg =
    ownedProjectIds.length > 0
      ? await TeamMember.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
          {
            $match: {
              projectId: { $in: ownedProjectIds },
              removedAt: { $exists: false },
            },
          },
          { $group: { _id: "$projectId", count: { $sum: 1 } } },
        ])
      : [];
  const teamCounts = new Map(teamAgg.map((row) => [row._id.toString(), row.count]));

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6">
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Welcome back, {user.name}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/projects/new">
            <Button size="sm" className="gap-1.5 rounded-full">
              <Plus className="h-4 w-4" /> New Project
            </Button>
          </Link>
          <Link href="/projects">
            <Button variant="outline" size="sm" className="rounded-full">
              Explore Projects
            </Button>
          </Link>
          <Link href={`/profile/${uid}`}>
            <Button variant="ghost" size="sm" className="rounded-full">
              Profile
            </Button>
          </Link>
        </div>
      </div>

      {/* Recommended Projects */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-primary" />
          <h2 className="font-display text-lg font-semibold">Recommended Projects</h2>
        </div>
        {recommendedProjects.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No matching projects available right now.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {recommendedProjects.map((p) => (
              <Link key={p._id.toString()} href={`/projects/${p._id}`}>
                <div className="flex h-full flex-col rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/40 hover:bg-accent/40">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display font-semibold text-foreground">
                      {p.title}
                    </h3>
                    {p.matchScore && (
                      <Badge variant="secondary" className="shrink-0 text-[10px]">
                        {p.matchScore} Match
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1.5 line-clamp-2 flex-1 text-xs text-muted-foreground">
                    {p.problemStatement}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1">
                    {(p.requiredSkills || []).slice(0, 3).map((s: string) => (
                      <Badge key={s} variant="outline" className="h-5 text-[10px]">
                        {s}
                      </Badge>
                    ))}
                    {(p.requiredSkills?.length ?? 0) > 3 && (
                      <Badge variant="outline" className="h-5 text-[10px]">
                        +{(p.requiredSkills?.length ?? 0) - 3}
                      </Badge>
                    )}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Owned Projects */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold">
          Your Projects ({ownedProjects.length})
        </h2>
        {ownedProjects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-8 text-center">
            <p className="mb-3 text-sm text-muted-foreground">No projects yet.</p>
            <Link href="/projects/new">
              <Button variant="outline" size="sm" className="rounded-full">
                Create your first project
              </Button>
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {ownedProjects.map((p) => (
              <Link key={p._id.toString()} href={`/projects/${p._id}`}>
                <div className="group rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/40">
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="font-display font-semibold transition-colors group-hover:text-primary">
                      {p.title}
                    </h3>
                    <Badge variant="outline" className="text-[10px]">
                      {p.status}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {teamCounts.get(p._id.toString()) ?? 0}/{p.teamSizeMax} members
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Team Memberships */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold">
          Team Memberships ({memberships.length})
        </h2>
        {memberships.length === 0 ? (
          <p className="text-sm text-muted-foreground">Not part of any team yet.</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {memberships.map((t) => (
              <Link key={t._id.toString()} href={`/team/${t.projectId._id}`}>
                <div className="group rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/40">
                  <h3 className="font-display font-semibold transition-colors group-hover:text-primary">
                    {t.projectId.title}
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">Role: {t.role}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Invitations */}
      {receivedInvitations.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <MailOpen className="h-5 w-5 text-primary" />
            <h2 className="font-display text-lg font-semibold">
              Team Invitations ({receivedInvitations.length})
            </h2>
          </div>
          <div className="space-y-3">
            {receivedInvitations.map((inv) => (
              <InvitationCard
                key={inv._id.toString()}
                invite={{
                  id: inv._id.toString(),
                  projectId: inv.projectId._id.toString(),
                  projectTitle: inv.projectId.title,
                  message: inv.message,
                  roleRequested: inv.roleRequested,
                  status: inv.status,
                  invitedByName: inv.invitedBy?.name || "Project Owner",
                  invitedByAvatar: inv.invitedBy?.avatar,
                  createdAt: inv.createdAt,
                }}
              />
            ))}
          </div>
        </section>
      )}

      {/* Submitted Applications */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold">
          Submitted Applications ({submittedApplications.length})
        </h2>
        {submittedApplications.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No applications submitted yet.
          </p>
        ) : (
          <div className="space-y-2">
            {submittedApplications.map((a) => (
              <Link key={a._id.toString()} href={`/projects/${a.projectId._id}`}>
                <div className="flex items-center justify-between rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40">
                  <span className="font-medium">{a.projectId.title}</span>
                  <Badge variant="outline" className="text-xs">
                    {a.status}
                  </Badge>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
