/**
 * FoxScore UA Dashboard — Store & Business Logic
 * Design: "Obsidian Ops" Premium Dark Dashboard
 * 
 * RULES (from spec):
 * - Week: Monday → Sunday, compare with previous week
 * - Month: 1st → last day, compare with previous month
 * - CPI Product = Total Cost / New Users
 * - CPA Product = Total Cost / NReg
 * - CVR = NReg / New Users
 * - Daily RU % = sum(DailyRU) / sum(DAU) for period (tổng kỳ)
 * - NReg % = NReg / sum(DAU) for period (tổng kỳ)
 * - CPI Platform = Platform Cost / Platform Installs
 * - Tỷ trọng = Platform Cost / Total Cost
 */

import { DEFAULT_DATA } from './data';
import type { AppData, BackendRow, FBRow, TTRow, ASARow, GGRow } from './data';
export type { AppData, BackendRow, FBRow, TTRow, ASARow, GGRow } from './data';

const STORAGE_KEY = 'foxscore-ua-data-v4';

// ===== HELPERS =====
export const fmt = (n: number | null | undefined, type: 'number' | 'currency' | 'percent' | 'decimal' = 'number'): string => {
  if (n == null || isNaN(n)) return '–';
  if (type === 'currency') return new Intl.NumberFormat('vi-VN').format(Math.round(n)) + 'đ';
  if (type === 'percent') return (n * 100).toFixed(2) + '%';
  if (type === 'decimal') return n.toFixed(2);
  return new Intl.NumberFormat('vi-VN').format(Math.round(n));
};

export const fmtShort = (n: number | null | undefined): string => {
  if (n == null || isNaN(n)) return '–';
  if (Math.abs(n) >= 1e9) return (n / 1e9).toFixed(1) + 'B';
  if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(1) + 'M';
  if (Math.abs(n) >= 1e3) return (n / 1e3).toFixed(1) + 'K';
  return Math.round(n).toString();
};

export const dateFmt = (d: string): string => {
  if (!d) return '';
  const [y, m, day] = d.split('-');
  return `${day}/${m}`;
};

export const dateFmtFull = (d: string): string => {
  if (!d) return '';
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
};

// ===== PERIOD LOGIC =====
export interface DateRange {
  start: string; // YYYY-MM-DD
  end: string;
}

/** Get Monday→Sunday week containing the reference date */
export const getWeekRange = (refDate: string): DateRange => {
  const [y, m, d] = refDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dow = dt.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const daysSinceMonday = dow === 0 ? 6 : dow - 1;
  const monday = new Date(dt);
  monday.setDate(dt.getDate() - daysSinceMonday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return { start: fmtISO(monday), end: fmtISO(sunday) };
};

/** Get previous week (Mon→Sun before current week) */
export const getPrevWeekRange = (refDate: string): DateRange => {
  const curr = getWeekRange(refDate);
  const [y, m, d] = curr.start.split('-').map(Number);
  const prevSun = new Date(y, m - 1, d - 1);
  return getWeekRange(fmtISO(prevSun));
};

/** Get month range: 1st → last day */
export const getMonthRange = (refDate: string): DateRange => {
  const [y, m] = refDate.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const last = new Date(y, m, 0);
  return { start: fmtISO(first), end: fmtISO(last) };
};

/** Get previous month range */
export const getPrevMonthRange = (refDate: string): DateRange => {
  const [y, m] = refDate.split('-').map(Number);
  const prevFirst = new Date(y, m - 2, 1);
  const prevLast = new Date(y, m - 1, 0);
  return { start: fmtISO(prevFirst), end: fmtISO(prevLast) };
};

function fmtISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const inRange = (dateStr: string, range: DateRange): boolean => {
  return dateStr >= range.start && dateStr <= range.end;
};

// ===== AGGREGATION =====
export type PlatformFilter = 'all' | 'Android' | 'iOS';

export interface AggregatedMetrics {
  // Costs by platform
  fbCost: number;
  ttCost: number;
  asaCost: number;
  ggCost: number;
  totalCost: number;
  
  // Platform installs
  fbInstalls: number;
  ttInstalls: number;
  asaInstalls: number;
  ggInstalls: number;
  totalInstalls: number;
  
  // Backend metrics (tổng kỳ)
  newUsers: number;
  nreg: number;
  dauSum: number;
  ruSum: number;
  
  // Calculated
  cpiProduct: number;
  cpaProduct: number;
  cvr: number;
  dailyRUPct: number;
  nregPct: number;
  
  // Platform CPI
  fbCPI: number;
  ttCPI: number;
  asaCPI: number;
  ggCPI: number;
  
  // Tỷ trọng
  fbShare: number;
  ttShare: number;
  asaShare: number;
  ggShare: number;
  
  // Platform detail metrics
  fbImpressions: number;
  fbReach: number;
  fbClicks: number;
  fbEngagement: number;
  ttImpressions: number;
  ttClicks: number;
  asaImpressions: number;
  asaTaps: number;
  ggImpressions: number;
  ggClicks: number;
  
  days: number;
}

export const aggregateForRange = (data: AppData, range: DateRange, platform: PlatformFilter = 'all'): AggregatedMetrics => {
  const be = data.backend.filter(r => inRange(r.date, range) && (platform === 'all' || r.platform === platform));
  const fb = data.fb.filter(r => inRange(r.date, range) && (platform === 'all' || r.platform === platform));
  const tt = data.tt.filter(r => inRange(r.date, range) && (platform === 'all' || r.platform === platform));
  const asa = (platform === 'Android') ? [] : data.asa.filter(r => inRange(r.date, range));
  const gg = data.gg.filter(r => inRange(r.date, range) && (platform === 'all' || r.platform === platform));
  
  const fbCost = fb.reduce((s, r) => s + r.cost, 0);
  const ttCost = tt.reduce((s, r) => s + r.cost, 0);
  const asaCost = asa.reduce((s, r) => s + r.cost, 0);
  const ggCost = gg.reduce((s, r) => s + r.cost, 0);
  const totalCost = fbCost + ttCost + asaCost + ggCost;
  
  const fbInstalls = fb.reduce((s, r) => s + r.installs, 0);
  const ttInstalls = tt.reduce((s, r) => s + r.installs, 0);
  const asaInstalls = asa.reduce((s, r) => s + r.installs, 0);
  const ggInstalls = gg.reduce((s, r) => s + r.installs, 0);
  const totalInstalls = fbInstalls + ttInstalls + asaInstalls + ggInstalls;
  
  const newUsers = be.reduce((s, r) => s + r.newUsers, 0);
  const nreg = be.reduce((s, r) => s + r.nreg, 0);
  const dauSum = be.reduce((s, r) => s + r.dau, 0);
  const ruSum = be.reduce((s, r) => s + r.dailyRU, 0);
  
  const dates = new Set(be.map(r => r.date));
  const days = dates.size;
  
  return {
    fbCost, ttCost, asaCost, ggCost, totalCost,
    fbInstalls, ttInstalls, asaInstalls, ggInstalls, totalInstalls,
    newUsers, nreg, dauSum, ruSum,
    
    cpiProduct: newUsers > 0 ? totalCost / newUsers : 0,
    cpaProduct: nreg > 0 ? totalCost / nreg : 0,
    cvr: newUsers > 0 ? nreg / newUsers : 0,
    dailyRUPct: dauSum > 0 ? ruSum / dauSum : 0,
    nregPct: dauSum > 0 ? nreg / dauSum : 0,
    
    fbCPI: fbInstalls > 0 ? fbCost / fbInstalls : 0,
    ttCPI: ttInstalls > 0 ? ttCost / ttInstalls : 0,
    asaCPI: asaInstalls > 0 ? asaCost / asaInstalls : 0,
    ggCPI: ggInstalls > 0 ? ggCost / ggInstalls : 0,
    
    fbShare: totalCost > 0 ? fbCost / totalCost : 0,
    ttShare: totalCost > 0 ? ttCost / totalCost : 0,
    asaShare: totalCost > 0 ? asaCost / totalCost : 0,
    ggShare: totalCost > 0 ? ggCost / totalCost : 0,
    
    fbImpressions: fb.reduce((s, r) => s + r.impressions, 0),
    fbReach: fb.reduce((s, r) => s + r.reach, 0),
    fbClicks: fb.reduce((s, r) => s + r.clicks, 0),
    fbEngagement: fb.reduce((s, r) => s + r.engagement, 0),
    ttImpressions: tt.reduce((s, r) => s + r.impressions, 0),
    ttClicks: tt.reduce((s, r) => s + r.clicks, 0),
    asaImpressions: asa.reduce((s, r) => s + r.impressions, 0),
    asaTaps: asa.reduce((s, r) => s + r.taps, 0),
    ggImpressions: gg.reduce((s, r) => s + r.impressions, 0),
    ggClicks: gg.reduce((s, r) => s + r.clicks, 0),
    
    days,
  };
};

/** Compute % change between two values */
export const pctChange = (prev: number, curr: number): number | null => {
  if (prev === 0) return curr === 0 ? 0 : null;
  return (curr - prev) / prev;
};

// ===== DAILY PLATFORM DETAIL =====
export interface DailyPlatformRow {
  date: string;
  cost: number;
  impressions: number;
  clicks: number;
  installs: number;
  reach?: number;
  engagement?: number;
  taps?: number;
  ctr: number;
  cpc: number;
  cpm: number;
  cpi: number;
  cvr: number;
  frequency?: number;
}

function groupByDate<T extends { date: string }>(rows: T[]): Map<string, T[]> {
  const m = new Map<string, T[]>();
  rows.forEach(r => {
    const arr = m.get(r.date) || [];
    arr.push(r);
    m.set(r.date, arr);
  });
  return m;
}

export const getDailyFB = (data: AppData, range: DateRange, platform: PlatformFilter = 'all'): DailyPlatformRow[] => {
  const rows = data.fb.filter(r => inRange(r.date, range) && (platform === 'all' || r.platform === platform));
  return Array.from(groupByDate(rows).entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, dayRows]) => {
      const cost = dayRows.reduce((s, r) => s + r.cost, 0);
      const impressions = dayRows.reduce((s, r) => s + r.impressions, 0);
      const clicks = dayRows.reduce((s, r) => s + r.clicks, 0);
      const installs = dayRows.reduce((s, r) => s + r.installs, 0);
      const reach = dayRows.reduce((s, r) => s + r.reach, 0);
      const engagement = dayRows.reduce((s, r) => s + r.engagement, 0);
      return {
        date, cost, impressions, clicks, installs, reach, engagement,
        ctr: impressions > 0 ? clicks / impressions : 0,
        cpc: clicks > 0 ? cost / clicks : 0,
        cpm: impressions > 0 ? (cost / impressions) * 1000 : 0,
        cpi: installs > 0 ? cost / installs : 0,
        cvr: clicks > 0 ? installs / clicks : 0,
        frequency: reach > 0 ? impressions / reach : 0,
      };
    });
};

export const getDailyTT = (data: AppData, range: DateRange, platform: PlatformFilter = 'all'): DailyPlatformRow[] => {
  const rows = data.tt.filter(r => inRange(r.date, range) && (platform === 'all' || r.platform === platform));
  return Array.from(groupByDate(rows).entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, dayRows]) => {
      const cost = dayRows.reduce((s, r) => s + r.cost, 0);
      const impressions = dayRows.reduce((s, r) => s + r.impressions, 0);
      const clicks = dayRows.reduce((s, r) => s + r.clicks, 0);
      const installs = dayRows.reduce((s, r) => s + r.installs, 0);
      return {
        date, cost, impressions, clicks, installs,
        ctr: impressions > 0 ? clicks / impressions : 0,
        cpc: clicks > 0 ? cost / clicks : 0,
        cpm: impressions > 0 ? (cost / impressions) * 1000 : 0,
        cpi: installs > 0 ? cost / installs : 0,
        cvr: clicks > 0 ? installs / clicks : 0,
      };
    });
};

export const getDailyASA = (data: AppData, range: DateRange): DailyPlatformRow[] => {
  const rows = data.asa.filter(r => inRange(r.date, range));
  return Array.from(groupByDate(rows).entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, dayRows]) => {
      const cost = dayRows.reduce((s, r) => s + r.cost, 0);
      const impressions = dayRows.reduce((s, r) => s + r.impressions, 0);
      const taps = dayRows.reduce((s, r) => s + r.taps, 0);
      const installs = dayRows.reduce((s, r) => s + r.installs, 0);
      return {
        date, cost, impressions, clicks: taps, installs, taps,
        ctr: impressions > 0 ? taps / impressions : 0,
        cpc: taps > 0 ? cost / taps : 0,
        cpm: impressions > 0 ? (cost / impressions) * 1000 : 0,
        cpi: installs > 0 ? cost / installs : 0,
        cvr: taps > 0 ? installs / taps : 0,
      };
    });
};

export const getDailyGG = (data: AppData, range: DateRange, platform: PlatformFilter = 'all'): DailyPlatformRow[] => {
  const rows = data.gg.filter(r => inRange(r.date, range) && (platform === 'all' || r.platform === platform));
  return Array.from(groupByDate(rows).entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, dayRows]) => {
      const cost = dayRows.reduce((s, r) => s + r.cost, 0);
      const impressions = dayRows.reduce((s, r) => s + r.impressions, 0);
      const clicks = dayRows.reduce((s, r) => s + r.clicks, 0);
      const installs = dayRows.reduce((s, r) => s + r.installs, 0);
      return {
        date, cost, impressions, clicks, installs,
        ctr: impressions > 0 ? clicks / impressions : 0,
        cpc: clicks > 0 ? cost / clicks : 0,
        cpm: impressions > 0 ? (cost / impressions) * 1000 : 0,
        cpi: installs > 0 ? cost / installs : 0,
        cvr: clicks > 0 ? installs / clicks : 0,
      };
    });
};

// ===== DAILY BACKEND DETAIL =====
export interface BackendDailyRow {
  date: string;
  androidDAU: number;
  iosDAU: number;
  totalDAU: number;
  androidNew: number;
  iosNew: number;
  totalNew: number;
  androidRU: number;
  iosRU: number;
  totalRU: number;
  androidNReg: number;
  iosNReg: number;
  totalNReg: number;
  androidDailyRUPct: number;
  iosDailyRUPct: number;
  totalDailyRUPct: number;
  androidNRegPct: number;
  iosNRegPct: number;
  totalNRegPct: number;
  androidCVR: number;
  iosCVR: number;
  totalCVR: number;
}

export const getDailyBackend = (data: AppData, range: DateRange): BackendDailyRow[] => {
  const rows = data.backend.filter(r => inRange(r.date, range));
  const byDate = new Map<string, { android: typeof rows[0] | null; ios: typeof rows[0] | null }>();
  rows.forEach(r => {
    const entry = byDate.get(r.date) || { android: null, ios: null };
    if (r.platform === 'Android') entry.android = r;
    else if (r.platform === 'iOS') entry.ios = r;
    byDate.set(r.date, entry);
  });
  return Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, { android, ios }]) => {
      const aDAU = android?.dau || 0;
      const iDAU = ios?.dau || 0;
      const aNew = android?.newUsers || 0;
      const iNew = ios?.newUsers || 0;
      const aRU = android?.dailyRU || 0;
      const iRU = ios?.dailyRU || 0;
      const aNReg = android?.nreg || 0;
      const iNReg = ios?.nreg || 0;
      return {
        date,
        androidDAU: aDAU, iosDAU: iDAU, totalDAU: aDAU + iDAU,
        androidNew: aNew, iosNew: iNew, totalNew: aNew + iNew,
        androidRU: aRU, iosRU: iRU, totalRU: aRU + iRU,
        androidNReg: aNReg, iosNReg: iNReg, totalNReg: aNReg + iNReg,
        androidDailyRUPct: aDAU > 0 ? aRU / aDAU : 0,
        iosDailyRUPct: iDAU > 0 ? iRU / iDAU : 0,
        totalDailyRUPct: (aDAU + iDAU) > 0 ? (aRU + iRU) / (aDAU + iDAU) : 0,
        androidNRegPct: aDAU > 0 ? aNReg / aDAU : 0,
        iosNRegPct: iDAU > 0 ? iNReg / iDAU : 0,
        totalNRegPct: (aDAU + iDAU) > 0 ? (aNReg + iNReg) / (aDAU + iDAU) : 0,
        androidCVR: aNew > 0 ? aNReg / aNew : 0,
        iosCVR: iNew > 0 ? iNReg / iNew : 0,
        totalCVR: (aNew + iNew) > 0 ? (aNReg + iNReg) / (aNew + iNew) : 0,
      };
    });
};

// ===== CSV PARSING =====
export const parseCSVLine = (line: string): string[] => {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') { current += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else current += ch;
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ',') { result.push(current.trim()); current = ''; }
      else current += ch;
    }
  }
  result.push(current.trim());
  return result;
};

export const parseCSV = (text: string): Record<string, string>[] => {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return [];
  const headers = parseCSVLine(lines[0]);
  return lines.slice(1).map(line => {
    const vals = parseCSVLine(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => { obj[h.trim()] = vals[i] || ''; });
    return obj;
  });
};

export const parseNum = (v: string | number | null | undefined): number => {
  if (v == null || v === '') return 0;
  const n = parseFloat(String(v).replace(/,/g, ''));
  return isNaN(n) ? 0 : n;
};

export const parseDateStr = (v: any): string | null => {
  if (!v) return null;
  const s = String(v).trim();
  // Try YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  // Try DD/MM/YYYY
  const parts = s.split(/[\/\-\.]/);
  if (parts.length === 3) {
    if (parts[0].length === 4) return `${parts[0]}-${parts[1].padStart(2,'0')}-${parts[2].padStart(2,'0')}`;
    return `${parts[2]}-${parts[1].padStart(2,'0')}-${parts[0].padStart(2,'0')}`;
  }
  return null;
};

export const detectPlatformType = (headers: string[]): string => {
  const h = headers.map(x => x.toLowerCase());
  if (h.some(x => x.includes('tiếp cận') || x.includes('reach') || x.includes('tương tác'))) return 'FB';
  if (h.some(x => x.includes('video') || x.includes('phát'))) return 'TT';
  if (h.some(x => x.includes('chạm') || x.includes('tap'))) return 'ASA';
  if (h.some(x => x.includes('dau') || x.includes('ru0'))) return 'BACKEND';
  return 'GG';
};

// ===== DATA PERSISTENCE =====
export const loadData = (): AppData => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed.backend && parsed.fb) return parsed;
    }
  } catch { /* ignore */ }
  return DEFAULT_DATA;
};

export const saveData = (data: AppData): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch { /* ignore */ }
};

export const resetData = (): AppData => {
  localStorage.removeItem(STORAGE_KEY);
  return DEFAULT_DATA;
};

// ===== DATA DATE HELPERS =====
/** Get the last date that has actual data (cost > 0 or dau > 0) */
export const getLastDataDate = (data: AppData): string => {
  let lastDate = '2026-01-01';
  data.fb.forEach(r => { if (r.cost > 0 && r.date > lastDate) lastDate = r.date; });
  data.tt.forEach(r => { if (r.cost > 0 && r.date > lastDate) lastDate = r.date; });
  data.asa.forEach(r => { if (r.cost > 0 && r.date > lastDate) lastDate = r.date; });
  data.gg.forEach(r => { if (r.cost > 0 && r.date > lastDate) lastDate = r.date; });
  data.backend.forEach(r => { if (r.dau > 0 && r.date > lastDate) lastDate = r.date; });
  return lastDate;
};

/** Get the first date that has actual data */
export const getFirstDataDate = (data: AppData): string => {
  let firstDate = '9999-12-31';
  data.fb.forEach(r => { if (r.cost > 0 && r.date < firstDate) firstDate = r.date; });
  data.tt.forEach(r => { if (r.cost > 0 && r.date < firstDate) firstDate = r.date; });
  data.asa.forEach(r => { if (r.cost > 0 && r.date < firstDate) firstDate = r.date; });
  data.gg.forEach(r => { if (r.cost > 0 && r.date < firstDate) firstDate = r.date; });
  data.backend.forEach(r => { if (r.dau > 0 && r.date < firstDate) firstDate = r.date; });
  return firstDate === '9999-12-31' ? '2026-03-01' : firstDate;
};

/** Check if a date has any meaningful data */
export const dateHasData = (data: AppData, date: string): boolean => {
  if (data.backend.some(r => r.date === date && r.dau > 0)) return true;
  if (data.fb.some(r => r.date === date && r.cost > 0)) return true;
  if (data.tt.some(r => r.date === date && r.cost > 0)) return true;
  if (data.asa.some(r => r.date === date && r.cost > 0)) return true;
  if (data.gg.some(r => r.date === date && r.cost > 0)) return true;
  return false;
};

// ===== PLATFORM COLORS =====
export const PLATFORM_COLORS: Record<string, string> = {
  FB: '#3B82F6',   // Blue - Facebook brand
  TT: '#06B6D4',   // Cyan - TikTok
  ASA: '#EF4444',   // Red - Apple
  GG: '#22C55E',   // Green - Google
};

export const MONTHS_VI = ['Tháng 1','Tháng 2','Tháng 3','Tháng 4','Tháng 5','Tháng 6','Tháng 7','Tháng 8','Tháng 9','Tháng 10','Tháng 11','Tháng 12'];
