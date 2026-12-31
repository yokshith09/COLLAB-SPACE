import {
  Blocks,
  BrainCircuit,
  CloudCog,
  Code2,
  Cpu,
  Database,
  GitBranch,
  Globe,
  Palette,
  Smartphone,
  type LucideIcon,
} from "lucide-react";

export interface DomainMeta {
  name: string;
  tagline: string;
  Icon: LucideIcon;
  badgeBg: string;
  badgeText: string;
  hoverBorder: string;
}

export const PROJECT_DOMAINS: DomainMeta[] = [
  {
    name: "Web Dev",
    tagline: "Apps, dashboards & platforms",
    Icon: Globe,
    badgeBg: "bg-[#eff6ff]",
    badgeText: "text-[#1d4ed8]",
    hoverBorder: "hover:border-[#1d4ed8]",
  },
  {
    name: "AI/ML",
    tagline: "Agents, models & evals",
    Icon: BrainCircuit,
    badgeBg: "bg-[#f5f3ff]",
    badgeText: "text-[#6d28d9]",
    hoverBorder: "hover:border-[#6d28d9]",
  },
  {
    name: "Mobile",
    tagline: "iOS, Android & cross-platform",
    Icon: Smartphone,
    badgeBg: "bg-[#ecfdf5]",
    badgeText: "text-[#047857]",
    hoverBorder: "hover:border-[#047857]",
  },
  {
    name: "Blockchain",
    tagline: "Contracts, wallets & infra",
    Icon: Blocks,
    badgeBg: "bg-[#fffbeb]",
    badgeText: "text-[#b45309]",
    hoverBorder: "hover:border-[#b45309]",
  },
  {
    name: "DevOps",
    tagline: "CI/CD, cloud & observability",
    Icon: CloudCog,
    badgeBg: "bg-[#f0f9ff]",
    badgeText: "text-[#0369a1]",
    hoverBorder: "hover:border-[#0369a1]",
  },
  {
    name: "Data Science",
    tagline: "Pipelines, analytics & viz",
    Icon: Database,
    badgeBg: "bg-[#eef2ff]",
    badgeText: "text-[#4338ca]",
    hoverBorder: "hover:border-[#4338ca]",
  },
  {
    name: "Design",
    tagline: "Design systems & prototypes",
    Icon: Palette,
    badgeBg: "bg-[#fff1f2]",
    badgeText: "text-[#be123c]",
    hoverBorder: "hover:border-[#be123c]",
  },
  {
    name: "Open Source",
    tagline: "Libraries, CLIs & tooling",
    Icon: GitBranch,
    badgeBg: "bg-[#f4f4f0]",
    badgeText: "text-[#111113]",
    hoverBorder: "hover:border-[#111113]",
  },
  {
    name: "IoT",
    tagline: "Hardware, sensors & edge",
    Icon: Cpu,
    badgeBg: "bg-[#ecfeff]",
    badgeText: "text-[#0e7490]",
    hoverBorder: "hover:border-[#0e7490]",
  },
  {
    name: "SaaS",
    tagline: "B2B tools & micro-products",
    Icon: Code2,
    badgeBg: "bg-[#fff7ed]",
    badgeText: "text-[#c2410c]",
    hoverBorder: "hover:border-[#c2410c]",
  },
];

export const DOMAIN_NAMES = PROJECT_DOMAINS.map((d) => d.name);

export const DOMAIN_META_MAP = new Map<string, DomainMeta>(
  PROJECT_DOMAINS.map((d) => [d.name, d])
);
