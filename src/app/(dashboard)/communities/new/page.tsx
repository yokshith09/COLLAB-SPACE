import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { auth } from "@/auth";
import { CreateCommunityForm } from "@/components/community/create-community-form";

const DOMAINS = [
  "Web Dev",
  "AI/ML",
  "Mobile",
  "Blockchain",
  "DevOps",
  "Data Science",
  "Design",
  "Open Source",
  "IoT",
  "SaaS",
];

export default async function NewCommunityPage() {
  const session = await auth();
  if (!session?.user?.email) {
    redirect("/sign-in?callbackUrl=/communities/new");
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-4 sm:py-6">
      <div className="space-y-3">
        <Link
          href="/communities"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#56565c] transition-colors hover:text-[#111113]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to communities
        </Link>
        <div className="space-y-1.5">
          <span className="inline-flex items-center rounded-full bg-[#f4f4f0] px-3 py-1 font-mono text-[11px] font-medium text-[#111113]">
            New builder space
          </span>
          <h1 className="font-display text-[clamp(1.9rem,3.5vw,2.75rem)] font-normal leading-[1.06] tracking-[-0.03em] text-[#111113]">
            Launch a community.
          </h1>
          <p className="max-w-[54ch] text-[15px] leading-[1.55] text-[#56565c]">
            Gather builders around a domain, city, or recurring sprint. You can host events, assign moderators, and showcase linked projects right away.
          </p>
        </div>
      </div>

      <CreateCommunityForm domains={DOMAINS} />
    </div>
  );
}
