export type SharePlatform = "linkedin" | "substack" | "medium" | "x" | "reddit";

export interface ShareProjectInput {
  title: string;
  problemStatement: string;
  domain: string;
  builderName: string;
  openSeats: number;
  teamSizeMax: number;
  url: string;
  skills?: string[];
}

export interface SharePayload {
  shortText: string;
  longDraft: string;
  urls: Record<SharePlatform, string>;
  needsClipboardPaste: Record<SharePlatform, boolean>;
}

const NEEDS_CLIPBOARD_PASTE: Record<SharePlatform, boolean> = {
  x: false,
  reddit: false,
  linkedin: true,
  medium: true,
  substack: true,
};

export function stripMarkdown(input: string): string {
  if (!input) return "";

  return input
    .slice(0, 10_000)
    // Fenced code blocks -> keep inner text
    .replace(/```[^\n]*\n?([\s\S]*?)```/g, " $1 ")
    // Images -> alt text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    // Links -> link label
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    // Reference-style links -> link label
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, "$1")
    // Horizontal rules
    .replace(/^\s*([-*_]){3,}\s*$/gm, " ")
    // Headings
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    // Blockquotes
    .replace(/^\s{0,3}>\s?/gm, "")
    // Unordered & ordered list markers
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    // Inline code backticks
    .replace(/`([^`]*)`/g, "$1")
    // Bold / italic / strikethrough markers (preserve underscores inside words)
    .replace(/\*\*\*([^*]+)\*\*\*/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/(^|[\s([{"'])___([^_]+)___(?=$|[\s)\]}"'.,!?;:])/g, "$1$2")
    .replace(/(^|[\s([{"'])__([^_]+)__(?=$|[\s)\]}"'.,!?;:])/g, "$1$2")
    .replace(/(^|[\s([{"'])_([^_\n]+)_(?=$|[\s)\]}"'.,!?;:])/g, "$1$2")
    .replace(/~~([^~]+)~~/g, "$1")
    // Collapse whitespace
    .replace(/\s+/g, " ")
    .trim();
}

export function truncateText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (maxLen <= 0) return "";
  if (clean.length <= maxLen) return clean;
  if (maxLen === 1) return "…";

  const slice = clean.slice(0, maxLen - 1);
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace > Math.floor((maxLen - 1) * 0.4) ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[\s,;:\-–—]+$/, "")}…`;
}

export function buildProjectSharePayload(input: ShareProjectInput): SharePayload {
  const title = stripMarkdown(input.title) || "Untitled project";
  const problem = stripMarkdown(input.problemStatement);
  const domain = stripMarkdown(input.domain) || "Software";
  const builderName = stripMarkdown(input.builderName) || "a builder";
  const safeOpenSeats = Math.max(0, input.openSeats);
  const safeTeamMax = Math.max(1, input.teamSizeMax);
  const topSkills = (input.skills ?? [])
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 4);

  const cta =
    safeOpenSeats > 0
      ? `Looking for ${safeOpenSeats} collaborator${safeOpenSeats === 1 ? "" : "s"} to build together.`
      : "Follow the build or connect with the team.";

  const shortPrefix = `${title} by ${builderName}`;
  const shortSuffix =
    safeOpenSeats > 0
      ? `${safeOpenSeats} open seat${safeOpenSeats === 1 ? "" : "s"} — join in!`
      : "Check out the build.";

  let shortText = `${shortPrefix} — ${shortSuffix}`;
  if (problem) {
    // Reserve space for " — " + problem + " " + suffix
    const budget = 240 - shortPrefix.length - shortSuffix.length - 4;
    if (budget >= 24) {
      const excerpt = truncateText(problem, budget);
      shortText = `${shortPrefix}: ${excerpt} ${shortSuffix}`;
    }
  }
  if (shortText.length > 240) {
    shortText = truncateText(shortText, 240);
  }

  const problemExcerpt = problem ? truncateText(problem, 260) : "Building something new on CollabSpace.";
  const seatsLine =
    safeOpenSeats > 0
      ? `${safeOpenSeats} of ${safeTeamMax} seat${safeTeamMax === 1 ? "" : "s"} open`
      : `Team full (${safeTeamMax}/${safeTeamMax})`;

  const longDraftParts = [
    title,
    "",
    `Problem: ${problemExcerpt}`,
    "",
    `Builder: ${builderName}`,
    `Domain: ${domain}`,
    ...(topSkills.length > 0 ? [`Skills: ${topSkills.join(", ")}`] : []),
    `Team: ${seatsLine}`,
    "",
    cta,
    input.url,
  ];
  const longDraft = longDraftParts.join("\n");

  const redditTitle = truncateText(
    `${title} — by ${builderName}${safeOpenSeats > 0 ? ` (${safeOpenSeats} open seat${safeOpenSeats === 1 ? "" : "s"})` : ""}`,
    280
  );
  const redditTextParts = [
    problemExcerpt,
    "",
    `Builder: ${builderName} · Domain: ${domain} · ${seatsLine}`,
    ...(topSkills.length > 0 ? [`Skills: ${topSkills.join(", ")}`] : []),
    "",
    cta,
    input.url,
  ];
  const redditText = redditTextParts.join("\n");

  const encodedUrl = encodeURIComponent(input.url);
  const urls: Record<SharePlatform, string> = {
    x: `https://x.com/intent/tweet?text=${encodeURIComponent(shortText)}&url=${encodedUrl}&hashtags=buildinpublic,CollabSpace`,
    reddit: `https://www.reddit.com/submit?url=${encodedUrl}&title=${encodeURIComponent(redditTitle)}&text=${encodeURIComponent(redditText)}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
    medium: "https://medium.com/new-story",
    substack: "https://substack.com/notes",
  };

  return {
    shortText,
    longDraft,
    urls,
    needsClipboardPaste: { ...NEEDS_CLIPBOARD_PASTE },
  };
}
