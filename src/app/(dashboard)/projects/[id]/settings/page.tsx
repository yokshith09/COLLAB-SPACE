import mongoose from "mongoose";
import { auth } from "@/auth";
import { notFound, redirect } from "next/navigation";
import { connectDB } from "@/lib/mongoose";
import { User, Project, TeamMember } from "@/lib/models";
import { PLANS, type PlanType } from "@/lib/plans";
import { ProjectSettingsForm } from "@/components/project/project-settings-form";

const SKILLS = ["React","TypeScript","Python","Node.js","UI/UX Design","MongoDB","Docker","Machine Learning","Mobile Dev","Solidity","Rust","Go","AWS","GraphQL","Next.js"];
const DOMAINS = ["Web Dev","AI/ML","Mobile","Blockchain","DevOps","Data Science","Design","Open Source","IoT","SaaS"];

interface LeanSettingsProject {
  _id: mongoose.Types.ObjectId;
  ownerId: mongoose.Types.ObjectId;
  title: string;
  description: string;
  problemStatement: string;
  domain: string;
  requiredSkills?: string[];
  teamSizeMax: number;
  status: string;
  deadline?: Date;
  isPrivate: boolean;
  inviteCode?: string;
  githubWebhookSecret?: string;
}

export default async function ProjectSettingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: projectId } = await params;
  if (!mongoose.isValidObjectId(projectId)) notFound();

  const session = await auth();
  if (!session?.user?.email) redirect("/sign-in");

  await connectDB();
  const user = await User.findOne({ email: session.user.email });
  if (!user) redirect("/sign-in");

  const planType = (user.plan as PlanType) || "FREE";
  const maxTeamSize = PLANS[planType]?.limits.maxTeamSize || PLANS.FREE.limits.maxTeamSize;

  const rawProject = await Project.findById(projectId).lean();
  if (!rawProject) notFound();
  const p = rawProject as unknown as LeanSettingsProject;
  if (p.ownerId.toString() !== user._id.toString()) notFound();

  const teamMembers = await TeamMember.find({
    projectId,
    removedAt: { $exists: false },
  })
    .populate("userId", "name avatar")
    .lean();

  const project = {
    id: p._id.toString(),
    title: p.title,
    description: p.description,
    problemStatement: p.problemStatement,
    domain: p.domain,
    requiredSkills: p.requiredSkills ?? [],
    teamSizeMax: p.teamSizeMax,
    status: p.status,
    deadline: p.deadline ? p.deadline.toISOString() : null,
    isPrivate: p.isPrivate,
    inviteCode: p.inviteCode ?? null,
    hasWebhookSecret: Boolean(p.githubWebhookSecret),
    teamCount: teamMembers.length,
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#111113]">Project Settings</h1>
          <p className="text-sm text-[#56565c]">{project.title}</p>
        </div>
      </div>
      <ProjectSettingsForm
        project={project}
        allSkills={SKILLS}
        allDomains={DOMAINS}
        maxTeamSize={maxTeamSize}
      />
    </div>
  );
}
