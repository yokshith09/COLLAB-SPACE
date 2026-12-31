import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { safeTimingEqual, isCronAuthorized, isValidObjectId } from "../src/lib/auth-guards";
import { checkRateLimit } from "../src/lib/rate-limit";
import { escapeRegex } from "../src/lib/utils";
import { stripMarkdown, truncateText, buildProjectSharePayload } from "../src/lib/share";

describe("auth-guards", () => {
  it("safeTimingEqual matches identical strings and rejects mismatches", () => {
    assert.equal(safeTimingEqual("abc123", "abc123"), true);
    assert.equal(safeTimingEqual("abc123", "abc124"), false);
    assert.equal(safeTimingEqual("short", "much-longer-string"), false);
    assert.equal(safeTimingEqual("", ""), true);
    assert.equal(safeTimingEqual("a", ""), false);
  });

  it("isCronAuthorized requires non-empty CRON_SECRET and exact Bearer header", () => {
    const prev = process.env.CRON_SECRET;
    try {
      delete process.env.CRON_SECRET;
      assert.equal(
        isCronAuthorized(new Request("http://localhost/api/cron/expire-apps")),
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
});

describe("utils", () => {
  it("escapeRegex escapes regex metacharacters safely", () => {
    const input = "C++ (Next.js) [v16] $100*?";
    const escaped = escapeRegex(input);
    const re = new RegExp(escaped);
    assert.equal(re.test(input), true);
    assert.doesNotThrow(() => new RegExp(escapeRegex("[(unclosed")));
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
    assert.ok(payload.urls.linkedin.startsWith("https://www.linkedin.com/sharing/share-offsite/?"));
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
