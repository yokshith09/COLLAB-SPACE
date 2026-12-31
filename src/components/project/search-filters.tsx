"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Search, Trophy, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

const STATUS_OPTIONS = [
  { value: "OPEN", label: "Open" },
  { value: "ACTIVE", label: "Building" },
  { value: "FULL", label: "Full" },
];

const SORT_OPTIONS = [
  { value: "newest", label: "Newest" },
  { value: "closing", label: "Closing soon" },
  { value: "seats", label: "Most open seats" },
];

interface SearchSuggestion {
  id: string;
  title: string;
  domain: string;
  description: string;
}

export function SearchFilters({ domains }: { domains: string[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const currentSearchParam = params.get("search") || "";
  const activeDomain = params.get("domain") || "";
  const activeStatus = params.get("status") || "";
  const activeType = (params.get("type") || "").toUpperCase();
  const isHackathonActive = activeType === "HACKATHON";
  const activeSort = params.get("sort") || "newest";

  const [search, setSearch] = useState(currentSearchParam);
  const [searchResults, setSearchResults] = useState<SearchSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed.length < 2) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}&limit=5`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const data = (await res.json()) as { results?: SearchSuggestion[] };
          setSearchResults(data.results || []);
        }
      } catch (err) {
        if ((err as { name?: string })?.name !== "AbortError") {
          setSearchResults([]);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  function updateQuery(updates: Record<string, string | null>) {
    const sp = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (!value) sp.delete(key);
      else sp.set(key, value);
    }
    const qs = sp.toString();
    router.push(qs ? `/projects?${qs}` : "/projects");
  }

  function toggleFilter(key: "domain" | "status", value: string) {
    const next = params.get(key) === value ? null : value;
    updateQuery({ [key]: next });
  }

  function clearFilters() {
    setSearch("");
    setSearchResults([]);
    setShowSuggestions(false);
    router.push("/projects");
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setShowSuggestions(false);
    updateQuery({ search: search.trim() || null });
  }

  const hasFilters = Boolean(
    currentSearchParam || activeDomain || activeStatus || activeType || activeSort !== "newest"
  );

  return (
    <div className="space-y-4">
      {/* Top control bar: Search + Status pills + Sort */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div ref={containerRef} className="relative flex-1">
          <form onSubmit={handleSearchSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748b]" />
              <Input
                aria-label="Search projects"
                placeholder="Search by title, stack, or skill..."
                className="h-11 rounded-full border-[#e5e5e0] bg-white pl-10 pr-10 text-[14px] text-[#111113] placeholder:text-[#94a3b8] focus-visible:border-[#1d4ed8] focus-visible:ring-[#1d4ed8]/20"
                value={search}
                onChange={(e) => {
                  const next = e.target.value;
                  setSearch(next);
                  setShowSuggestions(true);
                  if (next.trim().length < 2) {
                    setSearchResults([]);
                    setLoading(false);
                  }
                }}
                onFocus={() => setShowSuggestions(true)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setShowSuggestions(false);
                }}
              />
              {loading && (
                <Loader2 className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#64748b]" />
              )}
              {!loading && search && (
                <button
                  type="button"
                  aria-label="Clear search text"
                  onClick={() => {
                    setSearch("");
                    setSearchResults([]);
                    if (currentSearchParam) updateQuery({ search: null });
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#64748b] hover:bg-[#f4f4f0] hover:text-[#111113]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </form>

          {showSuggestions && searchResults.length > 0 && (
            <div className="absolute top-full z-40 mt-2 w-full overflow-hidden rounded-2xl border border-[#e5e5e0] bg-white shadow-[0_18px_40px_-18px_rgba(17,17,19,0.22)]">
              {searchResults.map((project) => (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => {
                    setShowSuggestions(false);
                    router.push(`/projects/${project.id}`);
                  }}
                  className="flex w-full items-start justify-between gap-3 border-b border-[#f1f1ec] px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-[#fafaf8]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium text-[#111113]">
                      {project.title}
                    </p>
                    <p className="truncate text-[12px] text-[#64748b]">
                      {project.description}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#f4f4f0] px-2 py-0.5 text-[11px] font-medium text-[#334155]">
                    {project.domain}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={isHackathonActive}
            onClick={() => updateQuery({ type: isHackathonActive ? null : "HACKATHON" })}
            className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-semibold transition-colors ${
              isHackathonActive
                ? "border-amber-400 bg-amber-50 text-amber-800 shadow-sm"
                : "border-[#e5e5e0] bg-white text-[#56565c] hover:border-amber-300 hover:bg-amber-50/40 hover:text-amber-800"
            }`}
          >
            <Trophy
              className={`h-3.5 w-3.5 ${
                isHackathonActive ? "text-amber-600" : "text-amber-500"
              }`}
            />
            Hackathon
          </button>

          {/* Segmented status track */}
          <div className="inline-flex items-center rounded-full bg-[#f4f4f0] p-1">
            {STATUS_OPTIONS.map((opt) => {
              const active = activeStatus === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => toggleFilter("status", opt.value)}
                  className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
                    active
                      ? "bg-white text-[#111113] shadow-sm"
                      : "text-[#56565c] hover:text-[#111113]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <select
            aria-label="Sort projects"
            value={activeSort}
            onChange={(e) =>
              updateQuery({ sort: e.target.value === "newest" ? null : e.target.value })
            }
            className="h-10 rounded-full border border-[#e5e5e0] bg-white px-4 text-[13px] font-medium text-[#111113] outline-none transition-colors hover:border-[#cbd5e1] focus:border-[#1d4ed8]"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {hasFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearFilters}
              className="h-9 gap-1 rounded-full px-3 text-[12px] text-[#56565c] hover:text-[#111113]"
            >
              <X className="h-3.5 w-3.5" /> Reset
            </Button>
          )}
        </div>
      </div>

      {/* Domain pill row */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => updateQuery({ domain: null })}
          className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
            !activeDomain
              ? "border-[#111113] bg-[#111113] text-white"
              : "border-[#e5e5e0] bg-white text-[#56565c] hover:border-[#111113]/40 hover:text-[#111113]"
          }`}
        >
          All domains
        </button>
        {domains.map((d) => {
          const active = activeDomain === d;
          return (
            <button
              key={d}
              type="button"
              onClick={() => toggleFilter("domain", d)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
                active
                  ? "border-[#1d4ed8] bg-[#1d4ed8] text-white"
                  : "border-[#e5e5e0] bg-white text-[#56565c] hover:border-[#1d4ed8]/45 hover:text-[#111113]"
              }`}
            >
              {d}
            </button>
          );
        })}
      </div>
    </div>
  );
}
