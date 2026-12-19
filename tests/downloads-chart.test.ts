import { describe, expect, it, vi } from "vitest";
import {
  buildDateChunks,
  buildMonotonePath,
  computeCumulativeSeries,
  computeNiceScale,
  fetchAllDownloads,
  fetchLatestPublishedDay,
  mergeDownloadHistory,
  renderDownloadsChartSvg
} from "../scripts/generate-downloads-chart.mjs";

describe("buildDateChunks", () => {
  it("keeps a short inclusive range in one request", () => {
    expect(buildDateChunks("2026-12-05", "2026-12-14")).toEqual([
      { start: "2026-12-05", end: "2026-12-14" }
    ]);
  });

  it("splits a multi-year range into consecutive chunks of at most 365 days", () => {
    expect(buildDateChunks("2024-01-01", "2026-01-03")).toEqual([
      { start: "2024-01-01", end: "2024-12-30" },
      { start: "2024-12-31", end: "2025-12-30" },
      { start: "2025-12-31", end: "2026-01-03" }
    ]);
    expect(buildDateChunks("2024-02-28", "2024-03-01", 2)).toEqual([
      { start: "2024-02-28", end: "2024-02-29" },
      { start: "2024-03-01", end: "2024-03-01" }
    ]);
  });

  it.each([
    ["2026-12-10", "2026-12-09"],
    ["2026-2-01", "2026-03-01"],
    ["2026-02-01", "2026-02-29"]
  ])("rejects invalid or reversed dates %s to %s", (start, end) => {
    expect(() => buildDateChunks(start, end)).toThrow();
  });
});

describe("computeCumulativeSeries", () => {
  it("trims leading zeros and measures summary windows in calendar days", () => {
    const series = computeCumulativeSeries([
      { day: "2026-11-30", downloads: 0 },
      { day: "2026-12-01", downloads: 0 },
      { day: "2026-12-02", downloads: 6 },
      { day: "2026-12-03", downloads: 5 },
      { day: "2026-12-04", downloads: 0 },
      { day: "2026-12-25", downloads: 9 },
      { day: "2026-12-26", downloads: 16 },
      { day: "2027-01-01", downloads: 12 }
    ]);

    expect(series).toMatchObject({
      total: 48,
      last7d: 28,
      last30d: 42,
      peakDaily: 16,
      firstDay: "2026-12-02",
      lastDay: "2027-01-01"
    });
    expect(series.points[0]).toEqual({ day: "2026-12-01", daily: 0, cumulative: 0 });
    expect(series.points[1]).toEqual({ day: "2026-12-02", daily: 6, cumulative: 6 });
    expect(series.points.find(({ day }) => day === "2026-12-04")).toEqual({
      day: "2026-12-04", daily: 0, cumulative: 11
    });
    expect(series.points.at(-1)).toEqual({ day: "2027-01-01", daily: 12, cumulative: 48 });
  });

  it("keeps an origin and a real point on launch day", () => {
    expect(computeCumulativeSeries([{ day: "2026-12-05", downloads: 648 }])).toEqual({
      points: [
        { day: "2026-12-04", daily: 0, cumulative: 0 },
        { day: "2026-12-05", daily: 648, cumulative: 648 }
      ],
      total: 648,
      last7d: 648,
      last30d: 648,
      peakDaily: 648,
      firstDay: "2026-12-05",
      lastDay: "2026-12-05"
    });
  });

  it.each([
    { label: "empty", days: [] },
    { label: "all-zero", days: [{ day: "2026-12-05", downloads: 0 }] }
  ])("returns a safe series for $label input", ({ days }) => {
    expect(computeCumulativeSeries(days)).toEqual({
      points: [], total: 0, last7d: 0, last30d: 0, peakDaily: 0, firstDay: null, lastDay: null
    });
  });
});

describe("computeNiceScale", () => {
  it.each([0, 7, 814, 57_493])("produces readable ticks for %i downloads", (value) => {
    const { max, step, ticks } = computeNiceScale(value);
    const normalizedStep = step / 10 ** Math.floor(Math.log10(step));

    expect(max).toBeGreaterThanOrEqual(value);
    expect(step).toBeGreaterThan(0);
    expect([1, 2, 2.5, 5]).toContain(normalizedStep);
    expect(ticks.length).toBeGreaterThan(1);
    expect(ticks[0]).toBe(0);
    expect(ticks.at(-1)).toBe(max);
    for (const [index, tick] of ticks.entries()) {
      expect(tick).toBeCloseTo(step * index);
    }
  });
});

describe("buildMonotonePath", () => {
  it("handles zero, one, and two points", () => {
    const first = { x: 0, y: 100 };
    const last = { x: 10, y: 30 };

    expect(buildMonotonePath([])).toBe("");
    expect(buildMonotonePath([first])).toMatch(/^M\s*0[\s,]+100$/);
    expect(buildMonotonePath([first, last])).toMatch(/^M\s*0[\s,]+100\s*L\s*10[\s,]+30$/);
  });

  it("keeps cubic control points monotone through steep jumps and plateaus", () => {
    const coords = [0, 648, 681, 721, 721, 748].map((downloads, index) => ({
      x: index * 10,
      y: 800 - downloads
    }));
    const cubics = Array.from(buildMonotonePath(coords).matchAll(/C\s*([^A-Z]+)/g));

    expect(cubics).toHaveLength(coords.length - 1);
    for (const [index, cubic] of cubics.entries()) {
      const control = cubic[1]?.trim().split(/[\s,]+/).map(Number) ?? [];
      expect(control).toHaveLength(6);
      const [, firstY, , secondY, , endY] = control;
      expect(firstY).toBeLessThanOrEqual(coords[index]!.y);
      expect(secondY).toBeLessThanOrEqual(firstY!);
      expect(secondY).toBeGreaterThanOrEqual(endY!);
      expect(endY).toBe(coords[index + 1]!.y);
    }
  });
});

describe("renderDownloadsChartSvg", () => {
  it.each([
    { theme: "light", canvas: "#ffffff", ink: "#000000", line: "#dd4528" },
    { theme: "dark", canvas: "#0d1117", ink: "#ffffff", line: "#f06449" }
  ] as const)("renders the $theme Star History style with xkcd filter and labels", ({ theme, canvas, ink, line }) => {
    const series = computeCumulativeSeries([
      { day: "2026-11-01", downloads: 12_840 },
      { day: "2026-11-08", downloads: 50 },
      { day: "2026-11-22", downloads: 167 },
      { day: "2026-12-01", downloads: 500 },
      { day: "2026-12-06", downloads: 1007 }
    ]);
    const svg = renderDownloadsChartSvg(series, { packageName: `@org/<a&"'>`, theme });

    expect(svg).toMatch(/^<svg\b[^>]*\bxmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    expect(svg.trimEnd()).toMatch(/<\/svg>$/);
    expect(svg).toContain('viewBox="0 0 800 533"');
    expect(svg).toMatch(/<svg\b[^>]*\brole="img"[^>]*\baria-label="[^"]+"/);
    expect(svg).toContain('id="xkcdify"');
    expect(svg).toContain('filter="url(#xkcdify)"');
    expect(svg).toContain(canvas);
    expect(svg).toContain(ink);
    expect(svg).toContain(line);
    expect(svg).toMatch(/@org\/&lt;a&amp;&quot;(?:&apos;|&#39;)&gt;/);
    expect(svg).toContain("Download History");
    expect(svg).toContain("npm Downloads");
    expect(svg).toContain(">Date</text>");
    expect(svg).toContain("14.6K");
    expect(svg).toContain("api.npmjs.org · 2026-12-06");
    expect(svg).toMatch(/Dec 0?6/);
    expect(svg).toMatch(/<path\b[^>]*\bd="M\s*[^"<>]*\bC\s/);
    expect(svg).not.toMatch(/NaN|Infinity/);
  });

  it("labels a long span with year and month ticks", () => {
    const series = computeCumulativeSeries([
      { day: "2025-01-02", downloads: 10 },
      { day: "2026-12-05", downloads: 1 }
    ]);
    const svg = renderDownloadsChartSvg(series, { packageName: "example", theme: "light" });

    expect(svg).toContain(">2025-01</text>");
    expect(svg).toContain(">2026-12</text>");
  });

  it("renders an empty series at custom dimensions", () => {
    const svg = renderDownloadsChartSvg(computeCumulativeSeries([]), {
      packageName: "example", theme: "dark", width: 720, height: 360
    });

    expect(svg).toContain('viewBox="0 0 720 360"');
    expect(svg).toContain("Download History");
    expect(svg).toContain("Waiting for npm download statistics...");
    expect(svg).not.toMatch(/NaN|Infinity/);
  });
});

describe("fetchLatestPublishedDay", () => {
  it("uses the published end date and URL-encodes scoped packages", async () => {
    const report = { package: "@scope/example", end: "2026-12-17" };
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json(report));

    await expect(fetchLatestPublishedDay(report.package, fetchImpl)).resolves.toBe(report.end);
    expect(fetchImpl).toHaveBeenCalledWith("https://api.npmjs.org/downloads/point/last-day/%40scope%2Fexample");
  });

  it("retries network and HTTP 503 failures", async () => {
    const fetchImpl = vi.fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError("network failure"))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ package: "example", end: "2026-12-17" }));

    await expect(fetchLatestPublishedDay("example", fetchImpl)).resolves.toBe("2026-12-17");
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("fails immediately on HTTP 404", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 404 }));

    await expect(fetchLatestPublishedDay("example", fetchImpl)).rejects.toThrow(/404/);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it.each([
    null,
    { package: "another", end: "2026-12-17" },
    { package: "example" },
    { package: "example", end: 20261217 },
    { package: "example", end: "2026-02-29" },
    { package: "example", end: "2026-2-09" }
  ])("rejects an invalid last-day report %j", async (report) => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json(report));
    await expect(fetchLatestPublishedDay("example", fetchImpl)).rejects.toThrow(/Invalid npm|Invalid UTC date/);
  });
});

describe("mergeDownloadHistory", () => {
  const archived = { day: "2026-11-01", downloads: 100 };
  const previous = [archived, { day: "2026-12-16", downloads: 10 }];

  it("keeps archived days and applies the latest corrections in date order", () => {
    const correction = { day: "2026-12-16", downloads: 8 };
    const latest = { day: "2026-12-17", downloads: 146 };
    const fetched = [latest, { day: correction.day, downloads: 9 }, correction];

    expect(mergeDownloadHistory(previous, fetched, latest.day)).toEqual([archived, correction, latest]);
  });

  it("rejects a regressed cutoff even if downloads increased", () => {
    const fetched = [{ day: "2026-12-15", downloads: 50 }];
    expect(() => mergeDownloadHistory(previous, fetched, "2026-12-15")).toThrow(/cutoff regressed/);
  });

  it("rejects a lower total even if the cutoff advanced", () => {
    const fetched = [{ day: "2026-12-16", downloads: 1 }, { day: "2026-12-17", downloads: 2 }];
    expect(() => mergeDownloadHistory(previous, fetched, "2026-12-17")).toThrow(/npm total dropped/);
  });
});

describe("fetchAllDownloads", () => {
  it("fetches consecutive ranges and returns sorted, unique days", async () => {
    const first = { day: "2025-01-01", downloads: 2 };
    const second = { day: "2025-12-31", downloads: 4 };
    const last = { day: "2026-01-02", downloads: 6 };
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ downloads: [second, first] }))
      .mockResolvedValueOnce(Response.json({ downloads: [last, second] }));

    await expect(fetchAllDownloads("@scope/example", "2025-01-01", "2026-01-02", fetchImpl))
      .resolves.toEqual([first, second, last]);
    expect(fetchImpl.mock.calls.map(([url]) => String(url))).toEqual([
      "https://api.npmjs.org/downloads/range/2025-01-01:2025-12-31/%40scope%2Fexample",
      "https://api.npmjs.org/downloads/range/2026-01-01:2026-01-02/%40scope%2Fexample"
    ]);
  });

  it("retries after network and HTTP 503 failures", async () => {
    const day = { day: "2026-12-05", downloads: 648 };
    const fetchImpl = vi.fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError("network failure"))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ downloads: [day] }));

    await expect(fetchAllDownloads("example", day.day, day.day, fetchImpl)).resolves.toEqual([day]);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("fails fast with the HTTP status on a permanent error", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 404 }));

    await expect(fetchAllDownloads("example", "2026-12-05", "2026-12-05", fetchImpl))
      .rejects.toThrow(/404/);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
