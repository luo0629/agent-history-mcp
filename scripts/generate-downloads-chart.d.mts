export interface DateChunk {
  start: string;
  end: string;
}

export interface DailyDownload {
  day: string;
  downloads: number;
}

export interface CumulativePoint {
  day: string;
  daily: number;
  cumulative: number;
}

export interface CumulativeSeries {
  points: CumulativePoint[];
  total: number;
  last7d: number;
  last30d: number;
  peakDaily: number;
  firstDay: string | null;
  lastDay: string | null;
}

export interface NiceScale {
  max: number;
  step: number;
  ticks: number[];
}

export interface CurvePoint {
  x: number;
  y: number;
}

export interface RenderChartOptions {
  packageName: string;
  theme: "light" | "dark";
  width?: number;
  height?: number;
}

export function buildDateChunks(
  startDate: string,
  endDate: string,
  maxDaysPerChunk?: number
): DateChunk[];

export function fetchAllDownloads(
  packageName: string,
  startDate: string,
  endDate: string,
  fetchImpl?: typeof fetch
): Promise<DailyDownload[]>;

export function fetchLatestPublishedDay(packageName: string, fetchImpl?: typeof fetch): Promise<string>;

export function mergeDownloadHistory(
  previous: DailyDownload[],
  fetched: DailyDownload[],
  cutoff: string
): DailyDownload[];

export function computeCumulativeSeries(entries: DailyDownload[]): CumulativeSeries;

export function computeNiceScale(maxValue: number, targetTicks?: number): NiceScale;

export function buildMonotonePath(coords: CurvePoint[]): string;

export function renderDownloadsChartSvg(
  series: CumulativeSeries,
  options: RenderChartOptions
): string;
