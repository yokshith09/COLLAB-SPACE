"use client";

import { useState } from "react";
import { Check, Loader2, Plus } from "lucide-react";
import { endorseSkill, removeEndorsement } from "@/actions/user";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";

interface SkillEndorsement {
  skill: string;
  endorsers: string[];
}

interface ProfileSkillsProps {
  userId: string;
  skills: string[];
  endorsements: SkillEndorsement[];
  endorserNames?: Record<string, string>;
  currentUserId?: string;
  currentUserName?: string;
  isOwnProfile?: boolean;
  canEndorse: boolean;
}

function findEntry(
  list: SkillEndorsement[],
  skill: string
): SkillEndorsement | undefined {
  const lower = skill.trim().toLowerCase();
  return list.find((entry) => entry.skill.trim().toLowerCase() === lower);
}

function resolveEndorserLabel(
  ids: string[],
  endorserNames: Record<string, string>,
  currentUserId?: string,
  currentUserName?: string
): { tooltip: string; preview: string } {
  const names = ids.map((id) => {
    if (endorserNames[id]) return endorserNames[id];
    if (currentUserId && id === currentUserId) return currentUserName || "You";
    return "Builder";
  });

  if (names.length === 0) {
    return { tooltip: "", preview: "" };
  }

  const tooltip = `Endorsed by ${names.join(", ")}`;
  if (names.length <= 2) {
    return { tooltip, preview: names.join(", ") };
  }

  return {
    tooltip,
    preview: `${names.slice(0, 2).join(", ")} +${names.length - 2}`,
  };
}

export function ProfileSkills({
  userId,
  skills,
  endorsements,
  endorserNames = {},
  currentUserId,
  currentUserName,
  isOwnProfile = false,
  canEndorse,
}: ProfileSkillsProps) {
  const { toast } = useToast();
  const [localEndorsements, setLocalEndorsements] =
    useState<SkillEndorsement[]>(endorsements);
  const [loadingSkill, setLoadingSkill] = useState<string | null>(null);

  const totalEndorsements = localEndorsements.reduce(
    (sum, entry) => sum + entry.endorsers.length,
    0
  );

  const handleToggleEndorsement = async (skill: string) => {
    if (!canEndorse || !currentUserId || loadingSkill !== null) return;

    const previous = localEndorsements;
    const entry = findEntry(previous, skill);
    const alreadyEndorsed = Boolean(entry?.endorsers.includes(currentUserId));
    const lower = skill.trim().toLowerCase();

    const optimistic: SkillEndorsement[] = alreadyEndorsed
      ? previous
          .map((item) =>
            item.skill.trim().toLowerCase() === lower
              ? {
                  ...item,
                  endorsers: item.endorsers.filter((id) => id !== currentUserId),
                }
              : item
          )
          .filter((item) => item.endorsers.length > 0)
      : entry
        ? previous.map((item) =>
            item.skill.trim().toLowerCase() === lower
              ? { ...item, endorsers: [...item.endorsers, currentUserId] }
              : item
          )
        : [...previous, { skill, endorsers: [currentUserId] }];

    setLocalEndorsements(optimistic);
    setLoadingSkill(skill);

    try {
      const res = alreadyEndorsed
        ? await removeEndorsement(userId, skill)
        : await endorseSkill(userId, skill);

      if (res?.error) {
        setLocalEndorsements(previous);
        toast({
          title: alreadyEndorsed
            ? "Could not remove endorsement"
            : "Failed to endorse",
          description: res.error,
          variant: "destructive",
        });
      } else {
        toast({
          title: alreadyEndorsed
            ? "Removed endorsement"
            : `Endorsed ${res?.skill || skill}`,
          description: alreadyEndorsed
            ? `Removed your endorsement for ${skill}`
            : undefined,
        });
      }
    } catch {
      setLocalEndorsements(previous);
      toast({
        title: "Something went wrong",
        description: "Please try again in a moment.",
        variant: "destructive",
      });
    } finally {
      setLoadingSkill(null);
    }
  };

  if (skills.length === 0) {
    return (
      <p className="text-[13px] text-[#56565c]">
        No skills listed yet.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {skills.map((skill) => {
          const entry = findEntry(localEndorsements, skill);
          const endorserIds = entry?.endorsers ?? [];
          const count = endorserIds.length;
          const endorsedByMe = Boolean(
            currentUserId && endorserIds.includes(currentUserId)
          );
          const isLoading = loadingSkill === skill;
          const { tooltip, preview } = resolveEndorserLabel(
            endorserIds,
            endorserNames,
            currentUserId,
            currentUserName
          );

          const tileContent = (
            <>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-medium text-[#111113]">
                    {skill}
                  </div>
                  <div className="mt-0.5 truncate text-[12px] text-[#56565c]">
                    {preview
                      ? preview
                      : canEndorse
                        ? "Be the first to endorse"
                        : "No endorsements yet"}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <span
                    className={cn(
                      "inline-flex min-w-[26px] items-center justify-center rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium tabular",
                      count > 0
                        ? endorsedByMe
                          ? "border-[#1d4ed8]/30 bg-[#1d4ed8] text-white"
                          : "border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8]"
                        : "border-[#e5e5e0] bg-[#f4f4f0] text-[#56565c]"
                    )}
                    title={tooltip || undefined}
                  >
                    {count}
                  </span>

                  {canEndorse && (
                    <span
                      className={cn(
                        "flex h-6 w-6 items-center justify-center rounded-full border transition-colors",
                        endorsedByMe
                          ? "border-[#1d4ed8] bg-[#eff6ff] text-[#1d4ed8]"
                          : "border-[#e5e5e0] bg-white text-[#56565c] group-hover:border-[#1d4ed8]/40 group-hover:text-[#1d4ed8]"
                      )}
                      aria-hidden="true"
                    >
                      {isLoading ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : endorsedByMe ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Plus className="h-3 w-3" />
                      )}
                    </span>
                  )}
                </div>
              </div>
            </>
          );

          if (canEndorse) {
            return (
              <button
                key={skill}
                type="button"
                onClick={() => handleToggleEndorsement(skill)}
                disabled={loadingSkill !== null}
                title={
                  tooltip
                    ? `${tooltip} — click to ${endorsedByMe ? "remove your endorsement" : "endorse"}`
                    : `Click to endorse ${skill}`
                }
                aria-pressed={endorsedByMe}
                className={cn(
                  "group w-full rounded-xl border p-3.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]/40 disabled:cursor-not-allowed disabled:opacity-70",
                  endorsedByMe
                    ? "border-[#1d4ed8]/40 bg-[#eff6ff]/60 hover:border-[#1d4ed8]/60 hover:bg-[#eff6ff]"
                    : "border-[#e5e5e0] bg-[#fafaf8] hover:border-[#1d4ed8]/40 hover:bg-white"
                )}
              >
                {tileContent}
              </button>
            );
          }

          return (
            <div
              key={skill}
              title={tooltip || undefined}
              className="rounded-xl border border-[#e5e5e0] bg-[#fafaf8] p-3.5"
            >
              {tileContent}
            </div>
          );
        })}
      </div>

      {/* Subtle helper caption */}
      <p className="text-[12px] text-[#56565c]">
        {isOwnProfile ? (
          totalEndorsements > 0 ? (
            <>
              <span className="font-mono font-medium text-[#111113] tabular">
                {totalEndorsements}
              </span>{" "}
              {totalEndorsements === 1 ? "endorsement" : "endorsements"} across{" "}
              <span className="font-mono font-medium text-[#111113] tabular">
                {skills.length}
              </span>{" "}
              {skills.length === 1 ? "skill" : "skills"}.
            </>
          ) : (
            "No endorsements yet. Collaborate on projects to earn endorsements from teammates."
          )
        ) : currentUserId && !canEndorse ? (
          "Collaborate on a project together to endorse skills."
        ) : canEndorse ? (
          "Click any skill tile to endorse or remove your endorsement."
        ) : null}
      </p>
    </div>
  );
}
