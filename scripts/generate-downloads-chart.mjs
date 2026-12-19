import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const DAY_MS = 86_400_000;
const REFRESH_DAYS = 30;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_PACKAGE = "agent-history-mcp";
const DEFAULT_START = "2026-12-05";

function formatDay(time) {
  return new Date(time).toISOString().split("T")[0];
}

function parseDay(day) {
  const time = Date.parse(`${day}T00:00:00Z`);
  if (!DATE_PATTERN.test(day) || !Number.isFinite(time) || formatDay(time) !== day) {
    throw new Error(`Invalid UTC date "${day}". Expected YYYY-MM-DD.`);
  }
  return time;
}

export function buildDateChunks(startDate, endDate, maxDaysPerChunk = 365) {
  const start = parseDay(startDate);
  const end = parseDay(endDate);
  if (start > end) throw new Error(`Start date ${startDate} is after end date ${endDate}.`);
  if (!Number.isSafeInteger(maxDaysPerChunk) || maxDaysPerChunk < 1) {
    throw new Error("Chunk size must be a positive integer number of days.");
  }

  const chunks = [];
  for (let chunkStart = start; chunkStart <= end;) {
    const chunkEnd = Math.min(chunkStart + (maxDaysPerChunk - 1) * DAY_MS, end);
    chunks.push({ start: formatDay(chunkStart), end: formatDay(chunkEnd) });
    chunkStart = chunkEnd + DAY_MS;
  }
  return chunks;
}

async function fetchJson(url, fetchImpl) {
  for (let attempt = 0; ; attempt++) {
    let response;
    try {
      response = await fetchImpl(url);
    } catch (cause) {
      if (attempt >= 2) throw new Error(`Network error fetching npm downloads from ${url}`, { cause });
    }

    if (response?.ok) return response.json();

    if (response && (attempt >= 2 || (response.status !== 429 && response.status < 500))) {
      throw new Error(`Could not fetch npm downloads from ${url} (HTTP ${response.status}).`);
    }

    await new Promise((resolve) => setTimeout(resolve, 200 * 2 ** attempt));
  }
}

async function fetchChunk(url, fetchImpl) {
  const payload = await fetchJson(url, fetchImpl);
  if (!Array.isArray(payload?.downloads)) throw new Error(`Missing npm downloads data from ${url}`);
  return payload.downloads;
}

export async function fetchLatestPublishedDay(packageName, fetchImpl = fetch) {
  const url = `https://api.npmjs.org/downloads/point/last-day/${encodeURIComponent(packageName)}`;
  const payload = await fetchJson(url, fetchImpl);
  if (!payload || typeof payload !== "object" || payload.package !== packageName || typeof payload.end !== "string") {
    throw new Error(`Invalid npm last-day report for ${packageName} from ${url}`);
  }
  parseDay(payload.end);
  return payload.end;
}

function addDownloads(byDay, entries, source) {
  for (const entry of entries) {
    const { day, downloads } = entry ?? {};
    parseDay(day);
    if (!Number.isSafeInteger(downloads) || downloads < 0) {
      throw new Error(`Invalid npm download count for ${day} from ${source}`);
    }
    byDay.set(day, { day, downloads });
  }
}

function sortedDownloads(byDay) {
  return [...byDay.values()].sort((left, right) => left.day.localeCompare(right.day));
}

export async function fetchAllDownloads(packageName, startDate, endDate, fetchImpl = fetch) {
  const name = encodeURIComponent(packageName);
  const byDay = new Map();
  for (const { start, end } of buildDateChunks(startDate, endDate)) {
    const url = `https://api.npmjs.org/downloads/range/${start}:${end}/${name}`;
    addDownloads(byDay, await fetchChunk(url, fetchImpl), url);
  }
  return sortedDownloads(byDay);
}

export function mergeDownloadHistory(previous, fetched, cutoff) {
  const end = parseDay(cutoff);
  const byDay = new Map();
  addDownloads(byDay, previous, "daily.json");
  const archived = sortedDownloads(byDay);
  if (archived.length && end < parseDay(archived.at(-1).day)) {
    throw new Error(`Incomplete npm data: cutoff regressed from ${archived.at(-1).day} to ${cutoff}.`);
  }

  addDownloads(byDay, fetched, "npm");
  const history = sortedDownloads(byDay);
  const previousTotal = archived.reduce((sum, row) => sum + row.downloads, 0);
  const nextTotal = history.reduce((sum, row) => sum + row.downloads, 0);
  if (previous.length && nextTotal < previousTotal) {
    throw new Error(`npm total dropped from ${previousTotal} to ${nextTotal}.`);
  }
  return history;
}

export function computeCumulativeSeries(entries) {
  const firstIndex = entries.findIndex(({ downloads }) => downloads > 0);
  if (firstIndex === -1) {
    return { points: [], total: 0, last7d: 0, last30d: 0, peakDaily: 0, firstDay: null, lastDay: null };
  }

  const firstDay = entries[firstIndex].day;
  const lastDay = entries.at(-1).day;
  const end = parseDay(lastDay);
  const weekStart = end - 6 * DAY_MS;
  const monthStart = end - 29 * DAY_MS;
  const points = [{ day: formatDay(parseDay(firstDay) - DAY_MS), daily: 0, cumulative: 0 }];
  let total = 0;
  let last7d = 0;
  let last30d = 0;
  let peakDaily = 0;

  for (let i = firstIndex; i < entries.length; i++) {
    const { day, downloads } = entries[i];
    const time = parseDay(day);
    const daily = Math.max(0, downloads);
    total += daily;
    peakDaily = Math.max(peakDaily, daily);
    if (time >= weekStart) last7d += daily;
    if (time >= monthStart) last30d += daily;
    points.push({ day, daily, cumulative: total });
  }
  return { points, total, last7d, last30d, peakDaily, firstDay, lastDay };
}

export function computeNiceScale(maxValue, targetTicks = 4) {
  if (maxValue === 0) return { max: 10, step: 5, ticks: [0, 5, 10] };
  if (!Number.isFinite(maxValue) || maxValue < 0) throw new Error("Scale maximum must be nonnegative and finite.");
  if (!Number.isSafeInteger(targetTicks) || targetTicks < 1) throw new Error("Target ticks must be a positive integer.");

  const paddedMax = maxValue * 1.1;
  const minStep = Math.max(1, paddedMax / targetTicks);
  const magnitude = 10 ** Math.floor(Math.log10(minStep));
  const factor = [1, 2, 2.5, 5, 10].find((value) => value * magnitude >= minStep);
  const step = factor * magnitude;
  const intervals = Math.ceil(paddedMax / step);
  const ticks = Array.from({ length: intervals + 1 }, (_, index) => index * step);
  return { max: ticks.at(-1), step, ticks };
}

function formatCoord(x, y) {
  return `${Number(x.toFixed(2))} ${Number(y.toFixed(2))}`;
}

export function buildMonotonePath(coords) {
  if (coords.length === 0) return "";
  const origin = `M ${formatCoord(coords[0].x, coords[0].y)}`;
  if (coords.length === 1) return origin;
  if (coords.length === 2) return `${origin} L ${formatCoord(coords[1].x, coords[1].y)}`;

  const slopes = coords.slice(1).map((right, index) => {
    const left = coords[index];
    if (right.x <= left.x) throw new Error("Curve x coordinates must be strictly increasing.");
    return (right.y - left.y) / (right.x - left.x);
  });
  const tangents = [slopes[0]];
  for (let i = 1; i < slopes.length; i++) {
    const left = slopes[i - 1];
    const right = slopes[i];
    tangents.push(Math.sign(left) === Math.sign(right) ? (left + right) / 2 : 0);
  }
  tangents.push(slopes.at(-1));

  // This conservative Fritsch–Carlson bound also keeps the Bézier control points ordered.
  for (let i = 0; i < slopes.length; i++) {
    const slope = slopes[i];
    if (slope === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
      continue;
    }

    const relativeSum = (tangents[i] + tangents[i + 1]) / slope;
    if (relativeSum > 3) {
      tangents[i] *= 3 / relativeSum;
      tangents[i + 1] *= 3 / relativeSum;
    }
  }

  const segments = [origin];
  for (let i = 0; i < slopes.length; i++) {
    const left = coords[i];
    const right = coords[i + 1];
    const run = (right.x - left.x) / 3;
    const control1 = formatCoord(left.x + run, left.y + run * tangents[i]);
    const control2 = formatCoord(right.x - run, right.y - run * tangents[i + 1]);
    segments.push(`C ${control1} ${control2} ${formatCoord(right.x, right.y)}`);
  }
  return segments.join(" ");
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const THEMES = {
  light: {
    canvas: "#ffffff",
    ink: "#000000",
    muted: "#666666",
    line: "#dd4528",
    legendBg: "#ffffff",
    legendStroke: "#000000"
  },
  dark: {
    canvas: "#0d1117",
    ink: "#ffffff",
    muted: "#8b949e",
    line: "#f06449",
    legendBg: "#0d1117",
    legendStroke: "#ffffff"
  }
};

function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function formatCompact(value) {
  const safe = Math.max(0, Math.round(value));
  if (safe >= 1_000_000) {
    const millions = safe / 1_000_000;
    return `${millions >= 10 ? millions.toFixed(0) : millions.toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (safe >= 10_000) {
    const thousands = safe / 1_000;
    return `${thousands >= 100 ? thousands.toFixed(0) : thousands.toFixed(1).replace(/\.0$/, "")}K`;
  }
  return safe.toLocaleString("en-US");
}

function formatAxisTick(value) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(Math.round(value));
}

function formatDateLabel(day, spanDays) {
  if (spanDays > 180) return day.slice(0, 7);
  const monthIndex = Number(day.slice(5, 7)) - 1;
  const dayNum = day.slice(8, 10);
  return `${MONTHS[monthIndex] ?? day.slice(5, 7)} ${dayNum}`;
}

function buildXAxisTicks(points, plotLeft, plotWidth) {
  if (points.length === 0) return [];
  const minTime = parseDay(points[0].day);
  const maxTime = parseDay(points.at(-1).day);
  const spanMs = Math.max(DAY_MS, maxTime - minTime);
  const spanDays = Math.round(spanMs / DAY_MS);

  const desiredCount = Math.min(6, Math.max(2, spanDays + 1));
  const rawTicks = [];
  for (let i = 0; i < desiredCount; i++) {
    const ratio = desiredCount === 1 ? 0 : i / (desiredCount - 1);
    const snappedDays = Math.round((ratio * spanMs) / DAY_MS);
    const time = Math.min(maxTime, minTime + snappedDays * DAY_MS);
    const day = formatDay(time);
    const x = plotLeft + ((time - minTime) / spanMs) * plotWidth;
    rawTicks.push({ x, label: formatDateLabel(day, spanDays), isEdge: i === 0 || i === desiredCount - 1 });
  }

  const filtered = [];
  const minGapPx = 76;
  for (let i = 0; i < rawTicks.length; i++) {
    const tick = rawTicks[i];
    const prev = filtered.at(-1);
    if (!prev) {
      filtered.push(tick);
      continue;
    }
    if (tick.isEdge) {
      while (filtered.length > 1 && (tick.x - filtered.at(-1).x < minGapPx || filtered.at(-1).label === tick.label)) {
        filtered.pop();
      }
      if (filtered.at(-1).label !== tick.label || filtered.length === 1) {
        filtered.push(tick);
      }
    } else if (tick.x - prev.x >= minGapPx && tick.label !== prev.label) {
      filtered.push(tick);
    }
  }
  return filtered;
}

export function renderDownloadsChartSvg(series, options) {
  const packageName = options?.packageName ?? DEFAULT_PACKAGE;
  const themeName = options?.theme === "dark" ? "dark" : "light";
  const palette = THEMES[themeName];
  const width = Math.max(560, Math.round(options?.width ?? 800));
  const height = Math.max(320, Math.round(options?.height ?? 533));

  const plotLeft = 76;
  const plotRight = width - 34;
  const plotTop = 64;
  const plotBottom = height - 66;
  const plotWidth = Math.max(160, plotRight - plotLeft);
  const plotHeight = Math.max(120, plotBottom - plotTop);

  const safePkg = escapeXml(packageName);
  const totalFormatted = formatCompact(series.total);
  const legendText = series.total > 0 ? `${packageName} (${totalFormatted})` : packageName;
  const legendWidth = Math.min(plotWidth - 24, Math.max(176, Math.round(legendText.length * 8.6 + 38)));
  const legendX = plotLeft + 14;
  const legendY = plotTop + 10;

  const { max: yMax, ticks: yTicks } = computeNiceScale(series.total, 4);
  const yTicksMarkup = yTicks
    .filter((tick) => tick > 0)
    .map((tick) => {
      const y = Number((plotBottom - (tick / yMax) * plotHeight).toFixed(2));
      return [
        `  <line x1="${plotLeft - 6}" y1="${y}" x2="${plotLeft}" y2="${y}" stroke="${palette.ink}" stroke-width="2" filter="url(#xkcdify)"/>`,
        `  <text x="${plotLeft - 12}" y="${Number((y + 5).toFixed(2))}" text-anchor="end" class="hand" fill="${palette.ink}" font-size="14.5">${escapeXml(formatAxisTick(tick))}</text>`
      ].join("\n");
    })
    .join("\n");

  let lineMarkup = "";
  let xTicksMarkup = "";

  if (series.points.length >= 2) {
    const minTime = parseDay(series.points[0].day);
    const maxTime = parseDay(series.points.at(-1).day);
    const spanMs = Math.max(DAY_MS, maxTime - minTime);

    const coords = series.points.map((point) => {
      const x = plotLeft + ((parseDay(point.day) - minTime) / spanMs) * plotWidth;
      const y = plotBottom - (point.cumulative / yMax) * plotHeight;
      return { x, y };
    });

    const linePath = buildMonotonePath(coords);
    lineMarkup = `  <path d="${linePath}" fill="none" stroke="${palette.line}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" filter="url(#xkcdify)"/>`;

    const xTicks = buildXAxisTicks(series.points, plotLeft, plotWidth);
    xTicksMarkup = xTicks
      .map((tick, index) => {
        const x = Number(tick.x.toFixed(2));
        const anchor = index === 0 ? "start" : index === xTicks.length - 1 ? "end" : "middle";
        return [
          `  <line x1="${x}" y1="${plotBottom}" x2="${x}" y2="${plotBottom + 6}" stroke="${palette.ink}" stroke-width="2" filter="url(#xkcdify)"/>`,
          `  <text x="${x}" y="${plotBottom + 24}" text-anchor="${anchor}" class="hand" fill="${palette.ink}" font-size="14.5">${escapeXml(tick.label)}</text>`
        ].join("\n");
      })
      .join("\n");
  } else {
    const centerX = Number((plotLeft + plotWidth / 2).toFixed(2));
    const centerY = Number((plotTop + plotHeight / 2).toFixed(2));
    lineMarkup = `  <text x="${centerX}" y="${centerY}" text-anchor="middle" class="hand" fill="${palette.muted}" font-size="16">Waiting for npm download statistics...</text>`;
  }

  const titleX = Number((width / 2).toFixed(2));
  const yLabelY = Number((plotTop + plotHeight / 2).toFixed(2));
  const xLabelX = Number((plotLeft + plotWidth / 2).toFixed(2));
  const watermark = series.lastDay ? `api.npmjs.org · ${series.lastDay}` : "api.npmjs.org";

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${safePkg} npm Download History (${escapeXml(totalFormatted)} total)">`,
    "  <defs>",
    `    <filter id="xkcdify" x="-10" y="-10" width="${width + 20}" height="${height + 20}" filterUnits="userSpaceOnUse">`,
    '      <feTurbulence type="fractalNoise" baseFrequency="0.05" result="noise"/>',
    '      <feDisplacementMap in="SourceGraphic" in2="noise" scale="4.5" xChannelSelector="R" yChannelSelector="G"/>',
    "    </filter>",
    "  </defs>",
    "  <style>",
    '    .hand { font-family: "Virgil", "Comic Neue", "Segoe Print", "Chalkboard SE", "Bradley Hand", "Comic Sans MS", cursive, sans-serif; }',
    "  </style>",
    `  <rect x="0" y="0" width="${width}" height="${height}" fill="${palette.canvas}"/>`,
    `  <g transform="translate(${titleX - 114}, 16)">`,
    `    <circle cx="11" cy="11" r="10.5" fill="${palette.line}" filter="url(#xkcdify)"/>`,
    `    <path d="M 11 5.5 L 11 14 M 7.5 11.2 L 11 14.8 L 14.5 11.2 M 7 16.5 L 15 16.5" fill="none" stroke="#ffffff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>`,
    "  </g>",
    `  <text x="${titleX + 12}" y="34" text-anchor="middle" class="hand" fill="${palette.ink}" font-size="22" font-weight="700">Download History</text>`,
    `  <path d="M ${plotLeft} ${plotTop} L ${plotLeft} ${plotBottom} L ${plotRight} ${plotBottom}" fill="none" stroke="${palette.ink}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" filter="url(#xkcdify)"/>`,
    yTicksMarkup,
    xTicksMarkup,
    lineMarkup,
    `  <g transform="translate(${legendX}, ${legendY})">`,
    `    <rect x="0" y="0" width="${legendWidth}" height="34" rx="5" ry="5" fill="${palette.legendBg}" fill-opacity="0.88" stroke="${palette.legendStroke}" stroke-width="2" filter="url(#xkcdify)"/>`,
    `    <rect x="10" y="12" width="10" height="10" rx="2" ry="2" fill="${palette.line}" filter="url(#xkcdify)"/>`,
    `    <text x="27" y="22" class="hand" fill="${palette.ink}" font-size="14.5">${escapeXml(legendText)}</text>`,
    "  </g>",
    `  <text x="${xLabelX}" y="${height - 14}" text-anchor="middle" class="hand" fill="${palette.ink}" font-size="17">Date</text>`,
    `  <text x="22" y="${yLabelY}" text-anchor="middle" class="hand" fill="${palette.ink}" font-size="17" transform="rotate(-90 22 ${yLabelY})">npm Downloads</text>`,
    `  <text x="${plotRight}" y="${height - 14}" text-anchor="end" class="hand" fill="${palette.muted}" font-size="13.5">${escapeXml(watermark)}</text>`,
    "</svg>",
    ""
  ]
    .filter((line) => line !== "")
    .join("\n") + "\n";
}

function parseCliArgs(argv) {
  const args = {
    packageName: DEFAULT_PACKAGE,
    start: DEFAULT_START,
    end: null,
    outDir: "charts-preview"
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    const [flag, inlineValue] = token.split("=", 2);
    const nextValue = () => {
      if (inlineValue !== undefined) return inlineValue;
      const value = argv[++i];
      if (!value) throw new Error(`Missing value for ${flag}`);
      return value;
    };

    if (flag === "--package") args.packageName = nextValue();
    else if (flag === "--start") args.start = nextValue();
    else if (flag === "--end") args.end = nextValue();
    else if (flag === "--out-dir") args.outDir = nextValue();
    else throw new Error(`Unknown argument: ${token}`);
  }
  return args;
}

async function readHistory(path) {
  let entries;
  try {
    entries = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  if (!Array.isArray(entries)) throw new Error(`Expected an array of daily downloads in ${path}.`);
  const byDay = new Map();
  addDownloads(byDay, entries, path);
  return sortedDownloads(byDay);
}

async function main() {
  const { packageName, start, end, outDir } = parseCliArgs(process.argv.slice(2));
  const effectiveEnd = end ?? await fetchLatestPublishedDay(packageName);
  const startTime = parseDay(start);
  const endTime = parseDay(effectiveEnd);
  if (startTime > endTime) throw new Error(`Start date ${start} is after npm cutoff ${effectiveEnd}.`);

  const historyPath = join(outDir, "daily.json");
  const previous = await readHistory(historyPath);
  const refreshStart = previous.length
    ? parseDay(previous.at(-1).day) - (REFRESH_DAYS - 1) * DAY_MS
    : startTime;
  const fetchStartTime = Math.min(endTime, Math.max(startTime, refreshStart));
  const fetchStart = formatDay(fetchStartTime);
  const fetched = await fetchAllDownloads(packageName, fetchStart, effectiveEnd);
  const expectedDays = (endTime - fetchStartTime) / DAY_MS + 1;
  if (fetched.length !== expectedDays || fetched[0].day !== fetchStart || fetched.at(-1).day !== effectiveEnd) {
    throw new Error(`Incomplete npm data for ${fetchStart}..${effectiveEnd}.`);
  }
  const history = mergeDownloadHistory(previous, fetched, effectiveEnd);
  const series = computeCumulativeSeries(history);
  if (previous.length && series.total === 0) throw new Error("Refusing to overwrite existing charts with empty npm data.");

  await mkdir(outDir, { recursive: true });
  const lightSvg = renderDownloadsChartSvg(series, { packageName, theme: "light" });
  const darkSvg = renderDownloadsChartSvg(series, { packageName, theme: "dark" });

  await Promise.all([
    writeFile(join(outDir, "downloads-light.svg"), lightSvg, "utf8"),
    writeFile(join(outDir, "downloads-dark.svg"), darkSvg, "utf8"),
    writeFile(historyPath, JSON.stringify(history, null, 2) + "\n", "utf8")
  ]);

  console.log(
    `Generated downloads-light.svg, downloads-dark.svg and daily.json in ${outDir} ` +
    `(total: ${series.total}, last30d: ${series.last30d}, range: ${series.firstDay ?? start}..${effectiveEnd})`
  );
}

const isMainModule =
  Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
