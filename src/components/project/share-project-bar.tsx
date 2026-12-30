"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { Check, ChevronDown, ChevronUp, Copy, FileText, Link2, RotateCcw, Share2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { buildProjectSharePayload, type SharePlatform } from "@/lib/share";

interface ShareProjectBarProps {
  projectId: string;
  title: string;
  problemStatement: string;
  domain: string;
  builderName: string;
  openSeats: number;
  teamSizeMax: number;
  skills?: string[];
  compact?: boolean;
}

const emptySubscribe = () => () => {};
const getClientOrigin = () => window.location.origin;
const getServerOrigin = () => "";

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy textarea fallback
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function LinkedInIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </svg>
  );
}

function SubstackIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
      <path d="M22.539 8.242H1.46V5.406h21.08v2.836zM1.46 10.812V24L12 18.11 22.54 24V10.812H1.46zM22.54 0H1.46v2.836h21.08V0z" />
    </svg>
  );
}

function MediumIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
      <path d="M13.54 12a6.8 6.8 0 0 1-6.77 6.82A6.8 6.8 0 0 1 0 12a6.8 6.8 0 0 1 6.77-6.82A6.8 6.8 0 0 1 13.54 12zm7.42 0c0 3.54-1.51 6.42-3.38 6.42-1.87 0-3.39-2.88-3.39-6.42s1.52-6.42 3.39-6.42 3.38 2.88 3.38 6.42M24 12c0 3.17-.53 5.75-1.19 5.75-.66 0-1.19-2.58-1.19-5.75s.53-5.75 1.19-5.75C23.47 6.25 24 8.83 24 12z" />
    </svg>
  );
}

function XIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function RedditIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
      <path d="M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.754.786 1.754 1.754 0 .716-.435 1.333-1.01 1.614a3.111 3.111 0 0 1 .042.52c0 2.694-3.13 4.87-7.004 4.87-3.874 0-7.004-2.176-7.004-4.87 0-.183.015-.366.043-.534A1.748 1.748 0 0 1 4.028 12c0-.968.786-1.754 1.754-1.754.463 0 .898.196 1.207.49 1.207-.883 2.878-1.43 4.744-1.487l.885-4.182a.342.342 0 0 1 .14-.197.35.35 0 0 1 .238-.042l2.906.617a1.214 1.214 0 0 1 1.108-.701zM9.25 12C8.561 12 8 12.562 8 13.25c0 .687.561 1.248 1.25 1.248.687 0 1.248-.561 1.248-1.249 0-.688-.561-1.249-1.249-1.249zm5.5 0c-.687 0-1.248.561-1.248 1.25 0 .687.561 1.248 1.249 1.248.688 0 1.249-.561 1.249-1.249 0-.687-.562-1.249-1.25-1.249zm-5.466 3.99a.327.327 0 0 0-.231.094.33.33 0 0 0 0 .463c.842.842 2.484.913 2.961.913.477 0 2.105-.056 2.961-.913a.361.361 0 0 0 .029-.463.33.33 0 0 0-.464 0c-.547.533-1.684.73-2.512.73-.828 0-1.979-.196-2.512-.73a.326.326 0 0 0-.232-.095z" />
    </svg>
  );
}

const PLATFORMS: Array<{
  id: SharePlatform;
  label: string;
  colorClass: string;
  Icon: () => React.JSX.Element;
}> = [
  {
    id: "linkedin",
    label: "LinkedIn",
    colorClass:
      "border-[#0a66c2]/25 bg-[#0a66c2]/10 text-[#0a66c2] hover:border-[#0a66c2] hover:bg-[#0a66c2] hover:text-white",
    Icon: LinkedInIcon,
  },
  {
    id: "substack",
    label: "Substack",
    colorClass:
      "border-[#ff6719]/30 bg-[#ff6719]/10 text-[#c94a0a] hover:border-[#ff6719] hover:bg-[#ff6719] hover:text-white",
    Icon: SubstackIcon,
  },
  {
    id: "medium",
    label: "Medium",
    colorClass:
      "border-[#111113]/20 bg-[#111113]/6 text-[#111113] hover:border-[#111113] hover:bg-[#111113] hover:text-white",
    Icon: MediumIcon,
  },
  {
    id: "x",
    label: "X",
    colorClass:
      "border-[#0f172a]/20 bg-[#0f172a]/6 text-[#0f172a] hover:border-[#0f172a] hover:bg-[#0f172a] hover:text-white",
    Icon: XIcon,
  },
  {
    id: "reddit",
    label: "Reddit",
    colorClass:
      "border-[#ff4500]/25 bg-[#ff4500]/10 text-[#cc3700] hover:border-[#ff4500] hover:bg-[#ff4500] hover:text-white",
    Icon: RedditIcon,
  },
];

export function ShareProjectBar({
  projectId,
  title,
  problemStatement,
  domain,
  builderName,
  openSeats,
  teamSizeMax,
  skills = [],
  compact = false,
}: ShareProjectBarProps) {
  const { toast } = useToast();
  const origin = useSyncExternalStore(emptySubscribe, getClientOrigin, getServerOrigin);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [editedDraft, setEditedDraft] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedDraft, setCopiedDraft] = useState(false);

  const shareUrl = origin ? `${origin}/projects/${projectId}` : `/projects/${projectId}`;

  const payload = useMemo(
    () =>
      buildProjectSharePayload({
        title,
        problemStatement,
        domain,
        builderName,
        openSeats,
        teamSizeMax,
        url: shareUrl,
        skills,
      }),
    [title, problemStatement, domain, builderName, openSeats, teamSizeMax, shareUrl, skills]
  );

  const activeDraft = editedDraft ?? payload.longDraft;

  function handlePlatformClick(platform: (typeof PLATFORMS)[number]) {
    const resolvedUrl = shareUrl.startsWith("http")
      ? shareUrl
      : `${window.location.origin}/projects/${projectId}`;

    const clickPayload =
      resolvedUrl === shareUrl
        ? payload
        : buildProjectSharePayload({
            title,
            problemStatement,
            domain,
            builderName,
            openSeats,
            teamSizeMax,
            url: resolvedUrl,
            skills,
          });

    const targetUrl = clickPayload.urls[platform.id];
    const draftToCopy =
      editedDraft !== null ? editedDraft : clickPayload.longDraft;

    // Open synchronously inside the click gesture so popup blockers allow the tab.
    window.open(targetUrl, "_blank", "noopener,noreferrer");

    if (clickPayload.needsClipboardPaste[platform.id]) {
      void copyTextToClipboard(draftToCopy).then((copied) => {
        if (copied) {
          toast({
            title: `Post draft copied — paste it into your ${platform.label} post`,
            description: `Opened ${platform.label} in a new tab with the project brief ready.`,
          });
        } else {
          toast({
            title: `Opened ${platform.label}`,
            description: "Clipboard unavailable — expand Preview post to copy the brief manually.",
          });
        }
      });
    }
  }

  async function handleCopyLink() {
    const resolvedUrl = shareUrl.startsWith("http")
      ? shareUrl
      : `${window.location.origin}/projects/${projectId}`;
    const ok = await copyTextToClipboard(resolvedUrl);
    if (ok) {
      setCopiedLink(true);
      toast({ title: "Project link copied" });
      setTimeout(() => setCopiedLink(false), 1800);
    } else {
      toast({
        title: "Could not copy link",
        description: "Please copy the URL from your browser address bar.",
        variant: "destructive",
      });
    }
  }

  async function handleCopyDraft() {
    const ok = await copyTextToClipboard(activeDraft);
    if (ok) {
      setCopiedDraft(true);
      toast({ title: "Post draft copied" });
      setTimeout(() => setCopiedDraft(false), 1800);
    } else {
      toast({
        title: "Could not copy draft",
        description: "Select and copy the text inside Preview post.",
        variant: "destructive",
      });
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[#93c5fd] bg-white shadow-[0_14px_36px_-22px_rgba(29,78,216,0.35)]">
      <div
        className={`flex justify-between gap-2.5 border-b border-[#dbeafe] bg-gradient-to-r from-[#eff6ff] via-[#eef2ff] to-[#fff7ed] ${
          compact ? "flex-col p-4" : "flex-col p-5 sm:flex-row sm:items-center sm:px-6"
        }`}
      >
        <div className="flex items-start gap-2.5">
          <span
            className={`inline-flex shrink-0 items-center justify-center rounded-xl bg-[#1d4ed8] text-white shadow-xs ${
              compact ? "h-8 w-8" : "h-9 w-9"
            }`}
          >
            <Share2 className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
          </span>
          <div className="space-y-0.5">
            <h2 className={`${compact ? "text-[14px]" : "text-[16px]"} font-semibold tracking-[-0.01em] text-[#111113]`}>
              Share this project
            </h2>
            <p className={`${compact ? "text-[12px]" : "text-[13px]"} leading-snug text-[#475569]`}>
              {compact
                ? "Brief with problem statement & builder."
                : "Post a ready-made brief with the problem statement, builder, and link."}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setPreviewOpen((prev) => !prev)}
          aria-expanded={previewOpen}
          className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-[#bfdbfe] bg-white px-3 py-1 text-[11.5px] font-medium text-[#1d4ed8] shadow-xs transition-colors hover:bg-[#1d4ed8] hover:text-white"
        >
          <FileText className="h-3 w-3" />
          <span>Preview post</span>
          {previewOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>
      </div>

      <div className={compact ? "space-y-3 p-4" : "space-y-4 p-5 sm:px-6"}>
        {/* Platform Buttons in Requested Order */}
        <div className={`flex flex-wrap items-center ${compact ? "gap-1.5" : "gap-2.5"}`}>
          {PLATFORMS.map((platform) => {
            const { Icon } = platform;
            return (
              <button
                key={platform.id}
                type="button"
                onClick={() => handlePlatformClick(platform)}
                className={`inline-flex items-center rounded-full border font-semibold transition-all duration-150 hover:-translate-y-0.5 hover:shadow-xs ${
                  compact
                    ? "h-8 gap-1.5 px-2.5 text-[12px]"
                    : "h-10 gap-2 px-4 text-[13px]"
                } ${platform.colorClass}`}
              >
                <Icon />
                <span>{platform.label}</span>
              </button>
            );
          })}
        </div>

        {/* Secondary Copy Actions */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[#efefe9] pt-3">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex h-7 items-center gap-1.5 rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-2.5 text-[11.5px] font-medium text-[#1e3a8a] transition-colors hover:border-[#1d4ed8] hover:bg-[#dbeafe]"
          >
            {copiedLink ? <Check className="h-3 w-3 text-[#047857]" /> : <Link2 className="h-3 w-3" />}
            <span>{copiedLink ? "Link copied" : "Copy link"}</span>
          </button>

          <button
            type="button"
            onClick={handleCopyDraft}
            className="inline-flex h-7 items-center gap-1.5 rounded-full border border-[#e5e5e0] bg-[#fafaf8] px-2.5 text-[11.5px] font-medium text-[#3f3f46] transition-colors hover:border-[#1d4ed8]/40 hover:bg-[#eff6ff] hover:text-[#1d4ed8]"
          >
            {copiedDraft ? <Check className="h-3 w-3 text-[#047857]" /> : <Copy className="h-3 w-3" />}
            <span>{copiedDraft ? "Draft copied" : "Copy draft"}</span>
          </button>

          {!compact && (
            <span className="ml-auto hidden font-mono text-[11px] text-[#64748b] sm:inline">
              LinkedIn, Substack &amp; Medium copy draft on click
            </span>
          )}
        </div>

        {/* Preview / Tweak Drawer */}
        {previewOpen && (
          <div className="space-y-2.5 rounded-xl border border-[#bfdbfe] bg-[#f8fbff] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={`share-draft-${projectId}`}
                className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#1e40af]"
              >
                Generated post brief
              </label>
              {editedDraft !== null && (
                <button
                  type="button"
                  onClick={() => setEditedDraft(null)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1d4ed8] hover:underline"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              )}
            </div>
            <textarea
              id={`share-draft-${projectId}`}
              value={activeDraft}
              onChange={(e) => setEditedDraft(e.target.value)}
              rows={8}
              className="w-full resize-y rounded-lg border border-[#bfdbfe] bg-white p-3 font-mono text-[12px] leading-relaxed text-[#111113] focus:border-[#1d4ed8] focus:outline-none focus:ring-1 focus:ring-[#1d4ed8]/30"
            />
            <p className="text-[11px] text-[#64748b]">
              Edits apply to Copy post draft and LinkedIn, Substack, or Medium shares. X and Reddit use the auto-prefilled URL params.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
