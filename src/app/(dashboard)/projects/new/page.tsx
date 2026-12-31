import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { connectDB } from "@/lib/mongoose";
import { Community, CommunityMember, Project, User } from "@/lib/models";
import { PLANS, type PlanType } from "@/lib/plans";
import { normalizeQueryParam } from "@/lib/validation";
import { CreateProjectForm } from "@/components/project/create-project-form";

const SKILLS = ["React","TypeScript","Python","Node.js","UI/UX Design","MongoDB","Docker","Machine Learning","Mobile Dev","Solidity","Rust","Go","AWS","GraphQL","Next.js"];
const DOMAINS = ["Web Dev","AI/ML","Mobile","Blockchain","DevOps","Data Science","Design","Open Source","IoT","SaaS"];

interface NewProjectPageProps {
  searchParams: Promise<{
    type?: string | string[];
    event?: string | string[];
    community?: string | string[];
  }>;
}

export default async function NewProjectPage({ searchParams }: NewProjectPageProps) {
  const session = await auth();
  if (!session?.user?.email) redirect("/sign-in");

  const sp = await searchParams;
  const defaultType = normalizeQueryParam(sp.type, 20) === "HACKATHON" ? "HACKATHON" : "PROJECT";
  const defaultEventName = normalizeQueryParam(sp.event, 120);
  const communitySlug = normalizeQueryParam(sp.community, 100).toLowerCase();

  await connectDB();
  const user = await User.findOne({ email: session.user.email });
  if (!user) redirect("/sign-in");

  const planType = (user.plan as PlanType) || "FREE";
  const planLimits = PLANS[planType]?.limits || PLANS.FREE.limits;
  const maxActiveProjects = planLimits.maxActiveProjects;
  const maxTeamSize = planLimits.maxTeamSize;

  let defaultCommunity: { id: string; name: string; slug: string } | null = null;
  if (communitySlug) {
    const communityDoc = await Community.findOne({ slug: communitySlug })
      .select("_id name slug creatorId")
      .lean();
    if (communityDoc) {
      const isCreator = communityDoc.creatorId?.toString() === user._id.toString();
      const isMember = isCreator
        ? true
        : Boolean(
            await CommunityMember.exists({
              communityId: communityDoc._id,
              userId: user._id,
            })
          );
      if (isMember) {
        defaultCommunity = {
          id: communityDoc._id.toString(),
          name: communityDoc.name,
          slug: communityDoc.slug,
        };
      }
    }
  }

  const activeCount = await Project.countDocuments({
    ownerId: user._id,
    status: { $in: ["OPEN", "FULL", "ACTIVE"] },
  });

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold">
          {defaultType === "HACKATHON" ? "Register Hackathon Team" : "New Project"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {activeCount} of {maxActiveProjects} active projects used
          {activeCount >= maxActiveProjects && <span className="text-red-500 ml-1">(max reached)</span>}
        </p>
      </div>
      {activeCount >= maxActiveProjects ? (
        <div className="p-4 rounded-xl border bg-amber-50 dark:bg-amber-950 text-amber-800 dark:text-amber-200 text-sm">
          You have {maxActiveProjects} active projects on the {planType} plan. Complete or close one before starting another.
        </div>
      ) : (
        <CreateProjectForm
          skills={SKILLS}
          domains={DOMAINS}
          activeCount={activeCount}
          maxActive={maxActiveProjects}
          maxTeamSize={maxTeamSize}
          userId={user._id.toString()}
          defaultType={defaultType}
          defaultEventName={defaultEventName}
          defaultCommunity={defaultCommunity}
        />
      )}
    </div>
  );
}
