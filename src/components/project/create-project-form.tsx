"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Layers, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/use-toast";
import { createProject } from "@/actions/project";
import { linkProjectToCommunity } from "@/actions/community";
import type { ProjectType } from "@/lib/models/Project";

interface DefaultCommunity {
  id: string;
  name: string;
  slug: string;
}

interface Props {
  skills: string[];
  domains: string[];
  activeCount: number;
  maxActive: number;
  maxTeamSize?: number;
  userId: string;
  defaultType?: ProjectType;
  defaultEventName?: string;
  defaultCommunity?: DefaultCommunity | null;
}

export function CreateProjectForm({
  skills,
  domains,
  maxTeamSize = 8,
  defaultType = "PROJECT",
  defaultEventName = "",
  defaultCommunity = null,
}: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [projectType, setProjectType] = useState<ProjectType>(
    defaultType === "HACKATHON" ? "HACKATHON" : "PROJECT"
  );
  const [eventName, setEventName] = useState(defaultEventName);
  const [track, setTrack] = useState("");
  const [prizeOrGoal, setPrizeOrGoal] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [problemStatement, setProblemStatement] = useState("");
  const [domain, setDomain] = useState("");
  const [teamSizeMax, setTeamSizeMax] = useState(Math.min(5, maxTeamSize));
  const [deadline, setDeadline] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const result = await createProject({
      title: title.trim(),
      description: description.trim(),
      problemStatement: problemStatement.trim(),
      domain,
      teamSizeMax: Number(teamSizeMax) || 5,
      requiredSkills: selectedSkills,
      deadline: deadline ? new Date(deadline) : null,
      isPrivate,
      projectType,
      hackathon:
        projectType === "HACKATHON"
          ? {
              eventName: eventName.trim() || undefined,
              track: track.trim() || undefined,
              prizeOrGoal: prizeOrGoal.trim() || undefined,
            }
          : undefined,
    });

    if (result.error) {
      setLoading(false);
      toast({ title: "Error", description: result.error, variant: "destructive" });
      return;
    }

    if (result.id) {
      if (defaultCommunity?.id) {
        try {
          const linkResult = await linkProjectToCommunity(defaultCommunity.id, result.id);
          if (linkResult.error) {
            toast({
              title: "Project created, but community link failed",
              description: linkResult.error,
              variant: "destructive",
            });
          } else {
            toast({
              title:
                projectType === "HACKATHON"
                  ? "Hackathon team registered!"
                  : "Project created!",
              description: `Linked to ${defaultCommunity.name}.`,
            });
          }
        } catch {
          toast({
            title: "Project created, but community link failed",
            description: `You can link it manually inside ${defaultCommunity.name}.`,
            variant: "destructive",
          });
        }
      } else {
        toast({
          title:
            projectType === "HACKATHON"
              ? "Hackathon team created!"
              : "Project created!",
        });
      }
      setLoading(false);
      router.push(`/projects/${result.id}`);
      router.refresh();
      return;
    }

    setLoading(false);
  }

  function toggleSkill(skill: string) {
    setSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {defaultCommunity && (
        <div className="flex items-center gap-3 rounded-xl border border-[#E5E5E0] bg-[#FAFAF8] px-4 py-3 text-sm text-[#111113] dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-100">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300">
            <Trophy className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium leading-snug">
              Registering team inside{" "}
              <span className="font-semibold text-[#1D4ED8] dark:text-blue-400">
                {defaultCommunity.name}
              </span>
            </p>
            <p className="font-mono text-[11px] text-[#56565c] dark:text-zinc-400">
              Automatically linked to this community on creation
            </p>
          </div>
        </div>
      )}

      <div className="space-y-2.5">
        <Label>Project Type</Label>
        <div
          role="radiogroup"
          aria-label="Project type"
          className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
        >
          <button
            type="button"
            role="radio"
            aria-checked={projectType === "PROJECT"}
            onClick={() => setProjectType("PROJECT")}
            className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-all ${
              projectType === "PROJECT"
                ? "border-[#111113] bg-[#FFFFFF] text-[#111113] shadow-[0_1px_2px_rgba(17,17,19,0.06)] ring-1 ring-[#111113]"
                : "border-[#E5E5E0] bg-[#FAFAF8] text-[#56565c] hover:border-[#111113]/35 hover:text-[#111113]"
            }`}
          >
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                projectType === "PROJECT"
                  ? "border-[#E5E5E0] bg-[#F4F4F0] text-[#111113]"
                  : "border-[#E5E5E0] bg-[#FFFFFF] text-[#64748b]"
              }`}
            >
              <Layers className="h-4 w-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold leading-tight">
                Regular Project
              </span>
              <span className="block text-xs text-[#64748b]">
                Open-ended build or campus collab
              </span>
            </span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={projectType === "HACKATHON"}
            onClick={() => setProjectType("HACKATHON")}
            className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-all ${
              projectType === "HACKATHON"
                ? "border-amber-500/80 bg-amber-50/70 text-[#111113] shadow-[0_1px_2px_rgba(217,119,6,0.12)] ring-1 ring-amber-500/70"
                : "border-[#E5E5E0] bg-[#FAFAF8] text-[#56565c] hover:border-amber-400/70 hover:text-[#111113]"
            }`}
          >
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                projectType === "HACKATHON"
                  ? "border-amber-200 bg-amber-100 text-amber-700"
                  : "border-[#E5E5E0] bg-[#FFFFFF] text-amber-600"
              }`}
            >
              <Trophy className="h-4 w-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold leading-tight">
                Hackathon Team
              </span>
              <span className="block text-xs text-[#64748b]">
                Event sprint with track &amp; goal
              </span>
            </span>
          </button>
        </div>

        <AnimatePresence initial={false}>
          {projectType === "HACKATHON" && (
            <motion.div
              key="hackathon-details"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="mt-1 space-y-4 rounded-xl border border-amber-200/90 bg-[#FAFAF8] p-4">
                <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.06em] text-amber-800">
                  <Trophy className="h-3.5 w-3.5 text-amber-600" />
                  <span>Hackathon details</span>
                  <span className="font-normal normal-case tracking-normal text-[#64748b]">
                    (optional)
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="hackathon-eventName" className="text-xs font-medium text-[#111113]">
                      Hackathon name
                    </Label>
                    <Input
                      id="hackathon-eventName"
                      name="hackathonEventName"
                      maxLength={120}
                      value={eventName}
                      onChange={(e) => setEventName(e.target.value)}
                      placeholder="SIH 2026 / Code Kshetra"
                      className="border-[#E5E5E0] bg-[#FFFFFF] text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="hackathon-track" className="text-xs font-medium text-[#111113]">
                      Track / Theme
                    </Label>
                    <Input
                      id="hackathon-track"
                      name="hackathonTrack"
                      maxLength={100}
                      value={track}
                      onChange={(e) => setTrack(e.target.value)}
                      placeholder="AI Agents / FinTech"
                      className="border-[#E5E5E0] bg-[#FFFFFF] text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="hackathon-prizeOrGoal" className="text-xs font-medium text-[#111113]">
                      Prize or goal
                    </Label>
                    <Input
                      id="hackathon-prizeOrGoal"
                      name="hackathonPrizeOrGoal"
                      maxLength={120}
                      value={prizeOrGoal}
                      onChange={(e) => setPrizeOrGoal(e.target.value)}
                      placeholder="$5,000 prize / Finalist ship"
                      className="border-[#E5E5E0] bg-[#FFFFFF] text-sm"
                    />
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="space-y-2">
        <Label htmlFor="title">Project Title</Label>
        <Input
          id="title"
          name="title"
          required
          maxLength={100}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Smart Campus App"
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="description">
            Description <span className="text-muted-foreground font-normal">(Markdown supported)</span>
          </Label>
          <span className="font-mono text-[11px] text-[#64748b] tabular">
            {description.length}/5000
          </span>
        </div>
        <Textarea
          id="description"
          name="description"
          required
          maxLength={5000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Brief overview of what you are building..."
          rows={4}
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="problemStatement">
            Problem Statement <span className="text-muted-foreground font-normal">(Markdown supported)</span>
          </Label>
          <span className="font-mono text-[11px] text-[#64748b] tabular">
            {problemStatement.length}/2500
          </span>
        </div>
        <Textarea
          id="problemStatement"
          name="problemStatement"
          required
          maxLength={2500}
          value={problemStatement}
          onChange={(e) => setProblemStatement(e.target.value)}
          placeholder="What problem are you solving and who is it for?"
          rows={4}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="domain">Domain</Label>
          <select
            id="domain"
            name="domain"
            required
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">Select domain</option>
            {domains.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="teamSizeMax">Team Size (2–{maxTeamSize})</Label>
          <Input
            id="teamSizeMax"
            name="teamSizeMax"
            type="number"
            min={2}
            max={maxTeamSize}
            value={teamSizeMax}
            onChange={(e) => setTeamSizeMax(Number(e.target.value))}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label>Required Skills</Label>
        <div className="flex flex-wrap gap-2">
          {skills.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => toggleSkill(s)}
              className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                selectedSkills.includes(s)
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background hover:bg-muted"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
        {selectedSkills.length > 0 && (
          <p className="text-xs text-muted-foreground">{selectedSkills.length} selected</p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="deadline">Deadline (optional)</Label>
          <Input
            id="deadline"
            name="deadline"
            type="date"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
          />
        </div>
        <div className="flex items-end pb-2">
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              name="isPrivate"
              checked={isPrivate}
              onChange={(e) => setIsPrivate(e.target.checked)}
              className="rounded border-input text-primary"
            />
            Private / Invite-only
          </label>
        </div>
      </div>

      <Button type="submit" disabled={loading} className="w-full h-11 text-sm font-semibold">
        {loading
          ? projectType === "HACKATHON"
            ? "Registering Team..."
            : "Creating Project..."
          : projectType === "HACKATHON"
            ? "Register Hackathon Team"
            : "Create Project"}
      </Button>
    </form>
  );
}
