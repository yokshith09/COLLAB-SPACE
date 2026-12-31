import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  safeTimingEqual,
  isCronAuthorized,
  isValidObjectId,
  sameObjectId,
} from "../src/lib/auth-guards";
import { checkRateLimit } from "../src/lib/rate-limit";
import { escapeRegex, formatDate, timeAgo, daysLeft } from "../src/lib/utils";
import {
  stripMarkdown,
  truncateText,
  buildProjectSharePayload,
} from "../src/lib/share";
import {
  normalizeQueryParam,
  sanitizeCallbackPath,
  parseHttpUrl,
  isSafeHttpUrl,
  parseAllowedMediaUrl,
  isSafeMediaOrHttpUrl,
  parseValidDate,
  sanitizeStringArray,
} from "../src/lib/validation";
import { getDatabaseDiagnostic } from "../src/lib/database-diagnostics";

describe("auth-guards", () => {
  it("safeTimingEqual matches identical strings and rejects mismatches", () => {
    assert.equal(safeTimingEqual("abc123", "abc123"), true);
    assert.equal(safeTimingEqual("abc123", "abc124"), false);
    assert.equal(safeTimingEqual("short", "much-longer-string"), false);
    assert.equal(safeTimingEqual("", ""), true);
    assert.equal(safeTimingEqual("a", ""), false);
  });

  it("isCronAuthorized requires non-empty trimmed CRON_SECRET and exact Bearer header", () => {
    const prev = process.env.CRON_SECRET;
    try {
      delete process.env.CRON_SECRET;
      assert.equal(
        isCronAuthorized(new Request("http://localhost/api/cron/expire-apps")),
        false
      );

      process.env.CRON_SECRET = "   ";
      assert.equal(
        isCronAuthorized(
          new Request("http://localhost/api/cron/expire-apps", {
            headers: { authorization: "Bearer    " },
          })
        ),
        false
      );

      process.env.CRON_SECRET = "super-secret-value";
      assert.equal(
        isCronAuthorized(new Request("http://localhost/api/cron/expire-apps")),
        false
      );
      assert.equal(
        isCronAuthorized(
          new Request("http://localhost/api/cron/expire-apps", {
            headers: { authorization: "Bearer wrong-secret" },
          })
        ),
        false
      );
      assert.equal(
        isCronAuthorized(
          new Request("http://localhost/api/cron/expire-apps", {
            headers: { authorization: "Bearer super-secret-value" },
          })
        ),
        true
      );
    } finally {
      if (prev === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = prev;
    }
  });

  it("isValidObjectId validates 24-char MongoDB ObjectIds only", () => {
    assert.equal(isValidObjectId("507f1f77bcf86cd799439011"), true);
    assert.equal(isValidObjectId("not-an-id"), false);
    assert.equal(isValidObjectId("507f1f77bcf86cd79943901"), false);
    assert.equal(isValidObjectId(null), false);
    assert.equal(isValidObjectId(undefined), false);
  });

  it("sameObjectId matches lowercase and uppercase hex ObjectIds equally", () => {
    assert.equal(
      sameObjectId("507f1f77bcf86cd799439011", "507F1F77BCF86CD799439011"),
      true
    );
    assert.equal(
      sameObjectId("507f1f77bcf86cd799439011", "507f1f77bcf86cd799439012"),
      false
    );
    assert.equal(sameObjectId("invalid", "507f1f77bcf86cd799439011"), false);
    assert.equal(sameObjectId(null, "507f1f77bcf86cd799439011"), false);
  });
});

describe("validation helpers", () => {
  it("normalizeQueryParam handles arrays, missing values, and caps length", () => {
    assert.equal(normalizeQueryParam(["first", "second"]), "first");
    assert.equal(normalizeQueryParam("  hello  ", 3), "hel");
    assert.equal(normalizeQueryParam(undefined), "");
  });

  it("sanitizeCallbackPath blocks cross-origin, protocol-relative, backslash, and control chars", () => {
    assert.equal(sanitizeCallbackPath("/projects"), "/projects");
    assert.equal(sanitizeCallbackPath("/projects/123?tab=chat"), "/projects/123?tab=chat");
    assert.equal(sanitizeCallbackPath("https://evil.example"), "/dashboard");
    assert.equal(sanitizeCallbackPath("//evil.example"), "/dashboard");
    assert.equal(sanitizeCallbackPath("/\\evil.example"), "/dashboard");
    assert.equal(sanitizeCallbackPath("/ok\nheader"), "/dashboard");
    assert.equal(sanitizeCallbackPath(123), "/dashboard");
  });

  it("parseHttpUrl & isSafeHttpUrl allow only http(s) URLs", () => {
    assert.equal(isSafeHttpUrl("https://github.com/org/repo"), true);
    assert.equal(isSafeHttpUrl("http://example.com"), true);
    assert.equal(isSafeHttpUrl("javascript:alert(1)"), false);
    assert.equal(isSafeHttpUrl("data:text/html,<script>alert(1)</script>"), false);
    assert.equal(isSafeHttpUrl("vbscript:msgbox(1)"), false);
    assert.equal(parseHttpUrl("not-a-url"), null);
  });

  it("parseAllowedMediaUrl enforces MIME allowlist and magic bytes", () => {
    const validPng = `data:image/png;base64,${Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00,
    ]).toString("base64")}`;
    const validPdf = `data:application/pdf;base64,${Buffer.from("%PDF-1.7 test").toString("base64")}`;
    const fakePng = `data:image/png;base64,${Buffer.from("not a png").toString("base64")}`;
    const svg = `data:image/svg+xml;base64,${Buffer.from("<svg/>").toString("base64")}`;
    const html = `data:text/html;base64,${Buffer.from("<script/>").toString("base64")}`;

    assert.equal(parseAllowedMediaUrl(validPng, "avatar").valid, true);
    assert.equal(parseAllowedMediaUrl(validPdf, "avatar").valid, false);
    assert.equal(parseAllowedMediaUrl(validPdf, "resume").valid, true);
    assert.equal(parseAllowedMediaUrl(fakePng, "avatar").valid, false);
    assert.equal(parseAllowedMediaUrl(svg, "avatar").valid, false);
    assert.equal(parseAllowedMediaUrl(html, "resume").valid, false);
    assert.equal(parseAllowedMediaUrl("javascript:alert(1)", "resume").valid, false);
    assert.equal(parseAllowedMediaUrl(null, "avatar").valid, true);
    assert.equal(parseAllowedMediaUrl(null, "avatar").value, undefined);
    assert.equal(isSafeMediaOrHttpUrl(validPdf, "avatar"), false);
    assert.equal(isSafeMediaOrHttpUrl(validPdf, "resume"), true);
    assert.equal(isSafeMediaOrHttpUrl(html, "resume"), false);
  });

  it("parseValidDate rejects Epoch-coerced non-strings and invalid dates", () => {
    assert.equal(parseValidDate(null), null);
    assert.equal(parseValidDate(0), null);
    assert.equal(parseValidDate(true), null);
    assert.equal(parseValidDate("not-a-date"), null);
    assert.ok(parseValidDate("2026-12-31T12:00:00.000Z") instanceof Date);
  });

  it("sanitizeStringArray filters non-strings, enforces bounds, and dedupes", () => {
    const out = sanitizeStringArray(
      ["React", "react", 123, "  ", "TypeScript", "x".repeat(60), "Node.js"],
      { maxItems: 2, maxItemLength: 30, dedupeCaseInsensitive: true }
    );
    assert.deepEqual(out, ["React", "TypeScript"]);
    assert.deepEqual(sanitizeStringArray("not-array", { maxItems: 5, maxItemLength: 10 }), []);
  });
});

describe("utils & diagnostics", () => {
  it("escapeRegex escapes regex metacharacters safely", () => {
    const input = "C++ (Next.js) [v16] $100*?";
    const escaped = escapeRegex(input);
    const re = new RegExp(escaped);
    assert.equal(re.test(input), true);
    assert.doesNotThrow(() => new RegExp(escapeRegex("[(unclosed")));
  });

  it("date helpers return empty string instead of throwing on invalid dates", () => {
    assert.equal(formatDate("invalid-date"), "");
    assert.equal(timeAgo("invalid-date"), "");
    assert.equal(daysLeft("invalid-date"), "");
  });

  it("getDatabaseDiagnostic never leaks raw DB error details", () => {
    const res = getDatabaseDiagnostic(new Error("mongodb://internal-host.local:27017 secret_col"));
    assert.equal(res.code, "DB_ERROR");
    assert.equal(res.message.includes("internal-host"), false);
    assert.equal(res.message.includes("secret_col"), false);
  });
});

describe("share helpers", () => {
  it("stripMarkdown removes syntax while keeping readable text and identifiers", () => {
    const cleaned = stripMarkdown(
      "# Title\nWe solve **real_time** bugs using [Next.js](https://nextjs.org) and `snake_case_id`."
    );
    assert.equal(cleaned.includes("#"), false);
    assert.equal(cleaned.includes("**"), false);
    assert.equal(cleaned.includes("https://nextjs.org"), false);
    assert.equal(cleaned.includes("Next.js"), true);
    assert.equal(cleaned.includes("snake_case_id"), true);
  });

  it("stripMarkdown handles large pathological unclosed fences quickly", () => {
    const start = Date.now();
    const out = stripMarkdown("```".repeat(4000));
    assert.ok(Date.now() - start < 250);
    assert.equal(typeof out, "string");
  });

  it("truncateText truncates cleanly at word boundary with ellipsis", () => {
    const out = truncateText("one two three four five six seven", 18);
    assert.ok(out.length <= 18);
    assert.ok(out.endsWith("…"));
  });

  it("buildProjectSharePayload produces valid URLs, brief post, and paste flags", () => {
    const payload = buildProjectSharePayload({
      title: "Campus Transit Tracker",
      problemStatement:
        "Students waste **20+ minutes** waiting for buses because live arrival telemetry is fragmented across three apps.",
      domain: "Web Dev",
      builderName: "Sarah Chen",
      openSeats: 2,
      teamSizeMax: 5,
      url: "https://collabspace.app/projects/507f1f77bcf86cd799439011",
      skills: ["React", "TypeScript", "Node.js", "MongoDB", "Docker"],
    });

    assert.ok(payload.shortText.length <= 240);
    assert.ok(payload.shortText.includes("Campus Transit Tracker"));
    assert.ok(payload.shortText.includes("Sarah Chen"));
    assert.ok(payload.longDraft.includes("Campus Transit Tracker"));
    assert.ok(payload.longDraft.includes("Sarah Chen"));
    assert.ok(payload.longDraft.includes("React"));
    assert.equal(payload.longDraft.includes("Docker"), false);
    assert.ok(payload.urls.x.startsWith("https://x.com/intent/tweet?"));
    assert.ok(payload.urls.reddit.startsWith("https://www.reddit.com/submit?"));
    assert.ok(
      payload.urls.linkedin.startsWith(
        "https://www.linkedin.com/sharing/share-offsite/?"
      )
    );
    assert.equal(payload.urls.medium, "https://medium.com/new-story");
    assert.equal(payload.urls.substack, "https://substack.com/notes");
    assert.deepEqual(payload.needsClipboardPaste, {
      x: false,
      reddit: false,
      linkedin: true,
      medium: true,
      substack: true,
    });
  });
});

describe("rate-limit", () => {
  it("allows requests within quota and blocks once exceeded", () => {
    const key = `test-limit-${Date.now()}`;
    assert.equal(checkRateLimit(key, 2, 60_000).allowed, true);
    assert.equal(checkRateLimit(key, 2, 60_000).allowed, true);
    const blocked = checkRateLimit(key, 2, 60_000);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds >= 1);
  });
});
