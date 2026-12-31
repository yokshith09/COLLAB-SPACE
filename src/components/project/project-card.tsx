import Link from "next/link";
import { ArrowUpRight, Calendar, Trophy, Users } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { daysLeft, getHealthStatus } from "@/lib/utils";

interface ProjectCardProps {
  project: {
    id: string;
    title: string;
    description: string;
    domain: string;
    status: string;
    teamSizeMax: number;
    teamCount: number;
    openSeats: number;
    requiredSkills: string[];
    deadline?: string | null;
    lastMessageAt?: string | null;
    projectType?: string;
    hackathon?: {
      eventName?: string;
      track?: string;
      prizeOrGoal?: string;
    } | null;
    owner: {
      name: string;
      avatar?: string;
      lastLoginAt: string;
    };
  };
}

const STATUS_META: Record<string, { label: string; className: string }> = {
  OPEN: {
    label: "Open for builders",
    className: "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]",
  },
  FULL: {
    label: "Team full",
    className: "border-[#fde68a] bg-[#fffbeb] text-[#b45309]",
  },
  ACTIVE: {
    label: "Building",
    className: "border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8]",
  },
  COMPLETED: {
    label: "Shipped",
    className: "border-[#cbd5e1] bg-[#f1f5f9] text-[#334155]",
  },
  CANCELLED: {
    label: "Archived",
    className: "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]",
  },
};

export function ProjectCard({ project }: ProjectCardProps) {
  const health = getHealthStatus(project.owner.lastLoginAt, project.lastMessageAt ?? undefined);
  const statusMeta = STATUS_META[project.status] ?? {
    label: project.status,
    className: "border-[#e2e8f0] bg-[#f8fafc] text-[#334155]",
  };
  const capacityPct = Math.min(
    100,
    Math.round((project.teamCount / Math.max(project.teamSizeMax, 1)) * 100)
  );
  const countdown = project.deadline ? daysLeft(project.deadline) : null;
  const isUrgent = Boolean(
    countdown && (countdown === "Today" || countdown === "1 day left" || /^[2-5] days left$/.test(countdown))
  );

  return (
    <Link
      href={`/projects/${project.id}`}
      className="group flex h-full flex-col rounded-2xl border border-[#e5e5e0] bg-white p-5 transition-all duration-200 hover:border-[#1d4ed8]/45 hover:shadow-[0_12px_32px_-16px_rgba(17,17,19,0.18)]"
    >
      {/* Top badges row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-[#f4f4f0] px-2.5 py-0.5 text-[11px] font-medium text-[#111113]">
            {project.domain}
          </span>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.className}`}
          >
            {statusMeta.label}
          </span>
          {project.projectType === "HACKATHON" && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
              <Trophy className="h-3 w-3 text-amber-600" />
              Hackathon
            </span>
          )}
        </div>

        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#56565c]">
          <span className={`h-1.5 w-1.5 rounded-full ${health.color}`} />
          {health.label}
        </span>
      </div>

      {/* Host line + Title + Description */}
      <div className="mt-4 space-y-2">
        <div className="flex items-center gap-2 text-[12px] text-[#64748b]">
          <Avatar className="h-5 w-5 border border-[#e5e5e0]">
            <AvatarImage src={project.owner.avatar || ""} alt={project.owner.name} />
            <AvatarFallback className="bg-[#f4f4f0] text-[9px] font-semibold text-[#111113]">
              {project.owner.name[0]}
            </AvatarFallback>
          </Avatar>
          <span className="truncate">by {project.owner.name}</span>
        </div>

        {project.projectType === "HACKATHON" && project.hackathon?.eventName && (
          <p className="inline-flex max-w-full items-center gap-1.5 truncate font-mono text-[11px] font-medium text-amber-800">
            <Trophy className="h-3 w-3 shrink-0 text-amber-600" />
            <span className="truncate">
              {project.hackathon.eventName}
              {project.hackathon.track ? ` · ${project.hackathon.track}` : ""}
            </span>
          </p>
        )}

        <h3 className="line-clamp-1 text-[18px] font-semibold leading-snug tracking-[-0.02em] text-[#111113] transition-colors group-hover:text-[#1d4ed8]">
          {project.title}
        </h3>

        <p className="line-clamp-2 text-[14px] leading-[1.55] text-[#56565c]">
          {project.description}
        </p>
      </div>

      {/* Skills */}
      {project.requiredSkills.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {project.requiredSkills.slice(0, 3).map((skill) => (
            <span
              key={skill}
              className="rounded-md border border-[#e5e5e0] bg-[#fafaf8] px-2 py-0.5 text-[11px] font-medium text-[#334155]"
            >
              {skill}
            </span>
          ))}
          {project.requiredSkills.length > 3 && (
            <span className="rounded-md bg-[#f4f4f0] px-2 py-0.5 text-[11px] font-medium text-[#64748b]">
              +{project.requiredSkills.length - 3}
            </span>
          )}
        </div>
      )}

      <div className="flex-1" />

      {/* Seat bar + Metadata footer */}
      <div className="mt-5 space-y-3 border-t border-[#efefe9] pt-4">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#111113] tabular">
              <Users className="h-3.5 w-3.5 text-[#64748b]" />
              {project.teamCount}/{project.teamSizeMax} seats
            </span>
            <span className="text-[#64748b] tabular">
              {project.openSeats > 0
                ? `${project.openSeats} open`
                : "No seats left"}
            </span>
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-[#f1f5f9]">
            <div
              className="h-full rounded-full bg-[#1d4ed8] transition-all"
              style={{ width: `${capacityPct}%` }}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-[12px]">
          {countdown ? (
            <span
              className={`inline-flex items-center gap-1.5 font-medium ${
                countdown === "Expired"
                  ? "text-[#b91c1c]"
                  : isUrgent
                    ? "text-[#b45309]"
                    : "text-[#56565c]"
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              {countdown === "Expired" ? "Deadline passed" : `Closes in ${countdown.replace(" left", "")}`}
            </span>
          ) : (
            <span className="text-[#64748b]">Rolling applications</span>
          )}

          <span className="inline-flex items-center gap-1 font-semibold text-[#111113] transition-colors group-hover:text-[#1d4ed8]">
            View
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </div>
      </div>
    </Link>
  );
}
