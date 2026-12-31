"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/use-toast";
import { createCommunity } from "@/actions/community";

interface CreateCommunityFormProps {
  domains: string[];
}

export function CreateCommunityForm({ domains }: CreateCommunityFormProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [name, setName] = useState("");
  const [tagline, setTagline] = useState("");
  const [description, setDescription] = useState("");
  const [domain, setDomain] = useState(domains[0] ?? "Web Dev");
  const [location, setLocation] = useState("Online");
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [rulesText, setRulesText] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function addTagsFromRaw(raw: string): boolean {
    const incoming = raw
      .split(",")
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    if (incoming.length === 0) return true;

    const tooLong = incoming.find((item) => item.length > 30);
    if (tooLong) {
      setError("Each tag must be 30 characters or fewer.");
      return false;
    }

    const next = [...tags];
    for (const tag of incoming) {
      if (next.some((existing) => existing.toLowerCase() === tag.toLowerCase())) {
        continue;
      }
      if (next.length >= 10) {
        setError("You can add up to 10 tags.");
        return false;
      }
      next.push(tag);
    }

    setError(null);
    setTags(next);
    return true;
  }

  function handleTagKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      if (addTagsFromRaw(tagInput)) {
        setTagInput("");
      }
    }
  }

  function removeTag(tagToRemove: string) {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const pendingTags = tagInput
      .split(",")
      .map((t) => t.trim())
      .filter((t) => t.length > 0);
    if (pendingTags.some((t) => t.length > 30)) {
      const msg = "Each tag must be 30 characters or fewer.";
      setError(msg);
      toast({ title: "Invalid tag", description: msg, variant: "destructive" });
      return;
    }

    const seenTags = new Set<string>();
    const finalTags: string[] = [];
    for (const tag of [...tags, ...pendingTags]) {
      const key = tag.toLowerCase();
      if (seenTags.has(key)) continue;
      seenTags.add(key);
      finalTags.push(tag);
    }
    if (finalTags.length > 10) {
      const msg = "You can add up to 10 tags.";
      setError(msg);
      toast({ title: "Too many tags", description: msg, variant: "destructive" });
      return;
    }

    const rules = rulesText
      .split("\n")
      .map((line) => line.replace(/^\d+[.)]\s*/, "").trim())
      .filter((line) => line.length > 0);
    if (rules.some((line) => line.length > 280)) {
      const msg = "Each community rule must be 280 characters or fewer.";
      setError(msg);
      toast({ title: "Rule too long", description: msg, variant: "destructive" });
      return;
    }
    if (rules.length > 20) {
      const msg = "You can add up to 20 community rules.";
      setError(msg);
      toast({ title: "Too many rules", description: msg, variant: "destructive" });
      return;
    }

    setSubmitting(true);
    try {
      const result = await createCommunity({
        name: name.trim(),
        tagline: tagline.trim(),
        description: description.trim(),
        domain,
        location: location.trim() || "Online",
        tags: finalTags,
        rules,
        isPrivate,
      });

      if (result.error) {
        setError(result.error);
        toast({
          title: "Could not create community",
          description: result.error,
          variant: "destructive",
        });
        return;
      }

      if (result.slug) {
        toast({
          title: "Community created",
          description: "You are now the admin of this space.",
        });
        router.push(`/communities/${result.slug}`);
        router.refresh();
      }
    } catch {
      const msg = "Could not create community right now. Please try again.";
      setError(msg);
      toast({
        title: "Could not create community",
        description: msg,
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-6 rounded-2xl border border-[#e5e5e0] bg-white p-6 sm:p-8"
    >
      {error && (
        <div className="rounded-xl border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-[13px] font-medium text-[#b91c1c]">
          {error}
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="community-name" className="text-[13px] font-medium text-[#111113]">
            Community name
          </Label>
          <Input
            id="community-name"
            required
            minLength={2}
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Delhi AI Builders"
            className="h-11 rounded-xl border-[#e5e5e0] bg-[#fafaf8] focus-visible:border-[#1d4ed8] focus-visible:ring-[#1d4ed8]/20"
          />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="community-tagline" className="text-[13px] font-medium text-[#111113]">
              Tagline
            </Label>
            <span className="font-mono text-[11px] text-[#64748b] tabular">
              {tagline.length}/140
            </span>
          </div>
          <Input
            id="community-tagline"
            required
            minLength={10}
            maxLength={140}
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            placeholder="Weekend build nights, shipping practical AI agents and open tools."
            className="h-11 rounded-xl border-[#e5e5e0] bg-[#fafaf8] focus-visible:border-[#1d4ed8] focus-visible:ring-[#1d4ed8]/20"
          />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="community-description" className="text-[13px] font-medium text-[#111113]">
            About this community
          </Label>
          <Textarea
            id="community-description"
            required
            minLength={20}
            maxLength={4000}
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Share what members build together, how often you host sessions, and who should join."
            className="rounded-xl border-[#e5e5e0] bg-[#fafaf8] focus-visible:border-[#1d4ed8] focus-visible:ring-[#1d4ed8]/20"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="community-domain" className="text-[13px] font-medium text-[#111113]">
            Primary domain
          </Label>
          <select
            id="community-domain"
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            className="flex h-11 w-full rounded-xl border border-[#e5e5e0] bg-[#fafaf8] px-3 py-2 text-[14px] text-[#111113] transition-colors focus:border-[#1d4ed8] focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/20"
          >
            {domains.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="community-location" className="text-[13px] font-medium text-[#111113]">
            Location
          </Label>
          <Input
            id="community-location"
            maxLength={100}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Online or city (e.g. Bengaluru, IN)"
            className="h-11 rounded-xl border-[#e5e5e0] bg-[#fafaf8] focus-visible:border-[#1d4ed8] focus-visible:ring-[#1d4ed8]/20"
          />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="community-tags" className="text-[13px] font-medium text-[#111113]">
              Tags
            </Label>
            <span className="font-mono text-[11px] text-[#64748b] tabular">
              {tags.length}/10
            </span>
          </div>
          <div className="flex gap-2">
            <Input
              id="community-tags"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={handleTagKeyDown}
              placeholder="Comma-separated, e.g. hackathons, rust, campus"
              className="h-11 rounded-xl border-[#e5e5e0] bg-[#fafaf8] focus-visible:border-[#1d4ed8] focus-visible:ring-[#1d4ed8]/20"
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (addTagsFromRaw(tagInput)) {
                  setTagInput("");
                }
              }}
              className="h-11 shrink-0 gap-1.5 rounded-xl border-[#e5e5e0] bg-white px-4 text-[#111113] hover:bg-[#f4f4f0]"
            >
              <Plus className="h-4 w-4" /> Add
            </Button>
          </div>
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-full border border-[#e5e5e0] bg-[#f4f4f0] px-2.5 py-1 text-[12px] font-medium text-[#111113]"
                >
                  #{tag}
                  <button
                    type="button"
                    onClick={() => removeTag(tag)}
                    aria-label={`Remove ${tag}`}
                    className="rounded-full p-0.5 text-[#64748b] transition-colors hover:bg-white hover:text-[#111113]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="community-rules" className="text-[13px] font-medium text-[#111113]">
            Community rules{" "}
            <span className="font-normal text-[#64748b]">(one per line, optional)</span>
          </Label>
          <Textarea
            id="community-rules"
            rows={4}
            value={rulesText}
            onChange={(e) => setRulesText(e.target.value)}
            placeholder={"Ship something or share feedback every sprint\nKeep critiques constructive and specific\nNo spam or unprompted promos"}
            className="rounded-xl border-[#e5e5e0] bg-[#fafaf8] focus-visible:border-[#1d4ed8] focus-visible:ring-[#1d4ed8]/20"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] p-4 transition-colors hover:border-[#d4d4ce]">
            <input
              type="checkbox"
              checked={isPrivate}
              onChange={(e) => setIsPrivate(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-[#d4d4ce] accent-[#1d4ed8]"
            />
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-[14px] font-semibold text-[#111113]">
                <Lock className="h-3.5 w-3.5 text-[#1d4ed8]" />
                Private invite-only community
              </div>
              <p className="text-[13px] text-[#56565c]">
                Hidden from the public directory. Only invited members with your private link can view and join.
              </p>
            </div>
          </label>
        </div>
      </div>

      <div className="flex flex-col-reverse items-stretch justify-end gap-2.5 border-t border-[#efefe9] pt-5 sm:flex-row sm:items-center">
        <Button
          type="button"
          variant="outline"
          onClick={() => router.back()}
          className="h-11 rounded-full border-[#e5e5e0] px-5 text-[#111113] hover:bg-[#f4f4f0]"
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={submitting}
          className="h-11 rounded-full bg-[#111113] px-6 text-[14px] font-medium text-white transition-colors hover:bg-[#1d4ed8]"
        >
          {submitting ? "Creating..." : "Create community"}
        </Button>
      </div>
    </form>
  );
}
