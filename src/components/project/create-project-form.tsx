"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/use-toast";
import { createProject } from "@/actions/project";

interface Props {
  skills: string[];
  domains: string[];
  activeCount: number;
  maxActive: number;
  userId: string;
}

export function CreateProjectForm({ skills, domains }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [problemStatement, setProblemStatement] = useState("");
  const [domain, setDomain] = useState("");
  const [teamSizeMax, setTeamSizeMax] = useState(5);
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
    });

    setLoading(false);

    if (result.error) {
      toast({ title: "Error", description: result.error, variant: "destructive" });
    } else if (result.id) {
      toast({ title: "Project created!" });
      router.push(`/projects/${result.id}`);
      router.refresh();
    }
  }

  function toggleSkill(skill: string) {
    setSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="title">Project Title</Label>
        <Input
          id="title"
          name="title"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Smart Campus App"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="description">
          Description <span className="text-muted-foreground font-normal">(Markdown supported)</span>
        </Label>
        <Textarea
          id="description"
          name="description"
          required
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Brief overview of what you are building..."
          rows={3}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="problemStatement">
          Problem Statement <span className="text-muted-foreground font-normal">(Markdown supported)</span>
        </Label>
        <Textarea
          id="problemStatement"
          name="problemStatement"
          required
          value={problemStatement}
          onChange={(e) => setProblemStatement(e.target.value)}
          placeholder="What problem are you solving and who is it for?"
          rows={3}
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
          <Label htmlFor="teamSizeMax">Team Size (2–8)</Label>
          <Input
            id="teamSizeMax"
            name="teamSizeMax"
            type="number"
            min={2}
            max={8}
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
        {loading ? "Creating Project..." : "Create Project"}
      </Button>
    </form>
  );
}
