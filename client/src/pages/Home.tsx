/**
 * FoxScore UA Dashboard — Main Page
 * Design: "Obsidian Ops" Premium Dark Dashboard
 * 
 * RULES:
 * - Week: Monday → Sunday, compare with previous week
 * - Month: 1st → last day, compare with previous month
 * - DAU/RU are SUM for period (tổng kỳ), NOT average
 * - CPI Product = Total Cost / New Users
 * - CPA Product = Total Cost / NReg
 * - CVR = NReg / New Users
 * - Daily RU % = sum(DailyRU) / sum(DAU)
 * - NReg % = NReg / sum(DAU)
 */

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useTheme } from '@/contexts/ThemeContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useRole, ROLE_LABELS } from '@/contexts/RoleContext';
import { Sun, Moon, BarChart3, Database, LineChart, Layers, Upload, Calendar, RefreshCw, TrendingUp, TrendingDown, Minus, FileSpreadsheet, Globe, Shield, User } from 'lucide-react';
import { BarChart, Bar, LineChart as RLineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import {
  loadData, fmt, fmtShort, dateFmt, dateFmtFull,
  getWeekRange, getPrevWeekRange, getMonthRange, getPrevMonthRange, inRange,
  aggregateForRange, getDailyFB, getDailyTT, getDailyASA, getDailyGG, getDailyBackend,
  parseCSV, parseNum, parseDateStr, detectPlatformType,
  getLastDataDate, getFirstDataDate, dateHasData,
  PLATFORM_COLORS, MONTHS_VI,
  type AppData, type DateRange, type PlatformFilter, type AggregatedMetrics
} from '@/lib/store';
import { fetchDashboardData, saveDashboardData, resetDashboardData, subscribeDataUpdates } from '@/lib/api';
import type { Locale } from '@/lib/i18n';
import { LOCALE_LABELS } from '@/lib/i18n';

const LOGO_URL = '/manus-storage/foxscore-logo-blue_e95b10f4.png';

// ===== DELTA COMPONENT =====
const Delta = ({ current, previous, inverse = false }: { current: number; previous: number; inverse?: boolean }) => {
  if (previous === 0 && current === 0) return <span className="text-muted-foreground text-xs">–</span>;
  if (previous === 0) return <span className="text-muted-foreground text-xs">N/A</span>;
  const pct = ((current - previous) / Math.abs(previous)) * 100;
  const isPos = inverse ? pct < 0 : pct > 0;
  const isZero = Math.abs(pct) < 0.01;
  return (
    <div className="flex items-center gap-1 text-xs">
      {isZero ? <Minus size={12} className="text-muted-foreground" /> : isPos ? <TrendingUp size={12} className="text-emerald-500" /> : <TrendingDown size={12} className="text-rose-500" />}
      <span className={isZero ? 'text-muted-foreground' : isPos ? 'text-emerald-500' : 'text-rose-500'}>
        {pct >= 0 ? '+' : ''}{pct.toFixed(1)}%
      </span>
    </div>
  );
};

// ===== KPI CARD =====
const KPICard = ({ label, value, prevValue, format = 'number' as const, inverse = false, accent }: {
  label: string; value: number; prevValue?: number; format?: 'number' | 'currency' | 'percent' | 'decimal'; inverse?: boolean; accent?: string;
}) => (
  <div className="glass-card p-4 hover:border-primary/30 transition-all duration-200" style={{ borderTopColor: accent || undefined, borderTopWidth: accent ? 3 : undefined }}>
    <div className="text-muted-foreground text-xs font-medium uppercase tracking-wider mb-2">{label}</div>
    <div className="text-xl font-bold text-foreground mb-1 tabular-nums">{fmt(value, format)}</div>
    {prevValue !== undefined && <Delta current={value} previous={prevValue} inverse={inverse} />}
  </div>
);

// ===== MAIN COMPONENT =====
export default function Home() {
  const { theme, toggleTheme } = useTheme();
  const { locale, t, setLocale, toggleLocale } = useLanguage();
  const { user, logout, canInput, canEdit } = useRole();
  const [tab, setTab] = useState(0);
  const [mode, setMode] = useState<'week' | 'month' | 'custom'>('week');
  const [refDate, setRefDate] = useState('2026-04-26');
  const [customStart, setCustomStart] = useState('2026-04-14');
  const [customEnd, setCustomEnd] = useState('2026-04-20');
  const [customPrevStart, setCustomPrevStart] = useState('2026-04-07');
  const [customPrevEnd, setCustomPrevEnd] = useState('2026-04-13');
  const [chartMonth, setChartMonth] = useState('2026-04');
  const [data, setData] = useState<AppData>({ fb: [], tt: [], asa: [], gg: [], backend: [] });
  const [loading, setLoading] = useState(true);
  const [uploadStatus, setUploadStatus] = useState('');
  const [detailPlatform, setDetailPlatform] = useState('FB');
  const [detailMonth, setDetailMonth] = useState('all');
  const [inputMode, setInputMode] = useState<'manual' | 'csv'>('manual');
  const [entryDate, setEntryDate] = useState('2026-04-26');
  const [saveMsg, setSaveMsg] = useState('');
  const [saveError, setSaveError] = useState('');
  const isRealtimeSyncingRef = useRef(false);

  // Tab config using i18n
  const TABS = useMemo(() => [
    { label: t.tabDashboard, icon: BarChart3 },
    { label: t.tabDataInput, icon: Database },
    { label: t.tabPlatformDetail, icon: Layers },
    { label: t.tabCharts, icon: LineChart },
  ], [t]);

  // Manual form state
  const emptyForm = () => ({
    be: { Android: { dau: 0, newUsers: 0, ru0Unreg: 0, ru0Reg: 0, dailyRU: 0, nreg: 0 }, iOS: { dau: 0, newUsers: 0, ru0Unreg: 0, ru0Reg: 0, dailyRU: 0, nreg: 0 } },
    fb: { Android: { impressions: 0, reach: 0, cost: 0, installs: 0, clicks: 0, engagement: 0 }, iOS: { impressions: 0, reach: 0, cost: 0, installs: 0, clicks: 0, engagement: 0 } },
    tt: { Android: { impressions: 0, cost: 0, installs: 0, clicks: 0 }, iOS: { impressions: 0, cost: 0, installs: 0, clicks: 0 } },
    asa: { cost: 0, impressions: 0, taps: 0, installs: 0 },
    gg: { Android: { impressions: 0, cost: 0, installs: 0, clicks: 0 }, iOS: { impressions: 0, cost: 0, installs: 0, clicks: 0 } },
  });
  const [mf, setMf] = useState(emptyForm());

  const refreshDataFromServer = useCallback(async (syncDates: boolean): Promise<boolean> => {
    try {
      const remoteData = await fetchDashboardData();
      setData(remoteData);
      if (syncDates) {
        const lastDate = getLastDataDate(remoteData);
        setRefDate(lastDate);
        setEntryDate(lastDate);
      }
      setSaveError('');
      return true;
    } catch {
      if (syncDates) {
        const fallbackData = loadData();
        setData(fallbackData);
        const lastDate = getLastDataDate(fallbackData);
        setRefDate(lastDate);
        setEntryDate(lastDate);
      }
      return false;
    }
  }, []);

  // Load data
  useEffect(() => {
    let active = true;
    (async () => {
      const ok = await refreshDataFromServer(true);
      if (!ok && active) {
        setSaveError('Khong the tai du lieu tu server, dang dung du lieu local');
      }
      if (active) {
        setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshDataFromServer]);

  const persistData = useCallback(async (nextData: AppData): Promise<boolean> => {
    try {
      const saved = await saveDashboardData(nextData);
      setData(saved);
      setSaveError('');
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Khong the luu du lieu';
      setSaveError(message);
      return false;
    }
  }, []);

  useEffect(() => {
    if (!user) {
      return;
    }

    const unsubscribe = subscribeDataUpdates(async () => {
      if (isRealtimeSyncingRef.current) {
        return;
      }
      isRealtimeSyncingRef.current = true;
      try {
        await refreshDataFromServer(false);
      } finally {
        isRealtimeSyncingRef.current = false;
      }
    });

    return () => {
      unsubscribe();
    };
  }, [user, refreshDataFromServer]);

  // Load day data for manual form
  const loadDayData = useCallback((d: string) => {
    const form = emptyForm();
    data.backend.filter(x => x.date === d).forEach(r => {
      const p = r.platform as keyof typeof form.be;
      if (form.be[p]) {
        form.be[p] = { dau: r.dau, newUsers: r.newUsers, ru0Unreg: r.ru0Unreg, ru0Reg: r.ru0Reg, dailyRU: r.dailyRU, nreg: r.nreg };
      }
    });
    data.fb.filter(x => x.date === d).forEach(r => {
      const p = r.platform as 'Android' | 'iOS';
      if (form.fb[p]) form.fb[p] = { impressions: r.impressions, reach: r.reach, cost: r.cost, installs: r.installs, clicks: r.clicks, engagement: r.engagement };
    });
    data.tt.filter(x => x.date === d).forEach(r => {
      const p = r.platform as 'Android' | 'iOS';
      if (form.tt[p]) form.tt[p] = { impressions: r.impressions, cost: r.cost, installs: r.installs, clicks: r.clicks };
    });
    const asaRow = data.asa.find(x => x.date === d);
    if (asaRow) form.asa = { cost: asaRow.cost, impressions: asaRow.impressions, taps: asaRow.taps, installs: asaRow.installs };
    data.gg.filter(x => x.date === d).forEach(r => {
      const p = r.platform as 'Android' | 'iOS';
      if (form.gg[p]) form.gg[p] = { impressions: r.impressions, cost: r.cost, installs: r.installs, clicks: r.clicks };
    });
    setMf(form);
  }, [data]);

  useEffect(() => {
    if (tab === 1 && inputMode === 'manual') loadDayData(entryDate);
  }, [entryDate, tab, inputMode, loadDayData]);

  const updateField = (section: string, platform: string | null, field: string, value: string) => {
    const v = parseFloat(value) || 0;
    setMf(prev => {
      const next = JSON.parse(JSON.stringify(prev));
      if (platform) (next as any)[section][platform][field] = v;
      else (next as any)[section][field] = v;
      return next;
    });
  };

  const handleSaveManual = async () => {
    const d = entryDate;
    const newData = JSON.parse(JSON.stringify(data)) as AppData;

    (['Android', 'iOS'] as const).forEach(p => {
      const f = mf.be[p];
      const idx = newData.backend.findIndex(r => r.date === d && r.platform === p);
      const row = { date: d, platform: p as 'Android' | 'iOS', dau: f.dau, newUsers: f.newUsers, ru0Unreg: f.ru0Unreg, ru0Reg: f.ru0Reg, dailyRU: f.dailyRU, nreg: f.nreg };
      if (idx >= 0) newData.backend[idx] = row;
      else newData.backend.push(row);
    });

    (['Android', 'iOS'] as const).forEach(p => {
      const f = mf.fb[p];
      const idx = newData.fb.findIndex(r => r.date === d && r.platform === p);
      const row = { date: d, campaign: `FB_INS_${p === 'Android' ? 'AND' : 'iOS'}`, platform: p as 'Android' | 'iOS', ...f };
      if (idx >= 0) newData.fb[idx] = row;
      else newData.fb.push(row);
    });

    (['Android', 'iOS'] as const).forEach(p => {
      const f = mf.tt[p];
      const idx = newData.tt.findIndex(r => r.date === d && r.platform === p);
      const row = { date: d, campaign: `TT_INS_${p}`, platform: p as 'Android' | 'iOS', impressions: f.impressions, cost: f.cost, installs: f.installs, clicks: f.clicks };
      if (idx >= 0) newData.tt[idx] = row;
      else newData.tt.push(row);
    });

    const asaIdx = newData.asa.findIndex(r => r.date === d);
    const asaRow = { date: d, campaign: 'ASA_Brand_VN', keywordGroup: 'Brand Keywords', ...mf.asa };
    if (asaIdx >= 0) newData.asa[asaIdx] = asaRow;
    else newData.asa.push(asaRow);

    (['Android', 'iOS'] as const).forEach(p => {
      const f = mf.gg[p];
      const idx = newData.gg.findIndex(r => r.date === d && r.platform === p);
      const row = { date: d, campaign: `GG_UAC_${p}`, platform: p as 'Android' | 'iOS', impressions: f.impressions, cost: f.cost, installs: f.installs, clicks: f.clicks };
      if (idx >= 0) newData.gg[idx] = row;
      else newData.gg.push(row);
    });

    const success = await persistData(newData);
    if (success) {
      setSaveMsg(t.dataSaved);
      setTimeout(() => setSaveMsg(''), 3000);
    }
  };

  // CSV Upload
  const handleCSVUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const text = ev.target?.result as string;
      const rows = parseCSV(text);
      if (!rows.length) { setUploadStatus('No data found'); return; }
      const type = detectPlatformType(Object.keys(rows[0]));
      const newData = JSON.parse(JSON.stringify(data)) as AppData;
      let count = 0;

      if (type === 'FB') {
        rows.forEach(r => {
          const keys = Object.keys(r);
          const find = (terms: string[]) => keys.find(k => terms.some(t => k.toLowerCase().includes(t))) || '';
          const plat = r[find(['platform'])] || '';
          const p = plat.includes('Android') ? 'Android' : plat.includes('iOS') ? 'iOS' : null;
          if (!p) return;
          const dt = parseDateStr(r[find(['ngày', 'date'])]);
          if (!dt) return;
          const row = {
            date: dt, campaign: r[find(['campaign', 'chiến dịch'])] || '', platform: p as 'Android' | 'iOS',
            impressions: parseNum(r[find(['hiển thị', 'impression'])]),
            reach: parseNum(r[find(['tiếp cận', 'reach'])]),
            cost: parseNum(r[find(['chi phí', 'cost', 'spend'])]),
            installs: parseNum(r[find(['cài đặt', 'install'])]),
            clicks: parseNum(r[find(['nhấp', 'click'])]),
            engagement: parseNum(r[find(['tương tác', 'engagement'])]),
          };
          newData.fb.push(row);
          count++;
        });
      } else if (type === 'TT') {
        rows.forEach(r => {
          const keys = Object.keys(r);
          const find = (terms: string[]) => keys.find(k => terms.some(t => k.toLowerCase().includes(t))) || '';
          const plat = r[find(['platform'])] || '';
          const p = plat.includes('Android') ? 'Android' : plat.includes('iOS') ? 'iOS' : null;
          if (!p) return;
          const dt = parseDateStr(r[find(['ngày', 'date'])]);
          if (!dt) return;
          const row = {
            date: dt, campaign: r[find(['campaign'])] || '', platform: p as 'Android' | 'iOS',
            impressions: parseNum(r[find(['hiển thị', 'impression'])]),
            cost: parseNum(r[find(['chi phí', 'cost', 'spend'])]),
            installs: parseNum(r[find(['cài đặt', 'install'])]),
            clicks: parseNum(r[find(['nhấp', 'click'])]),
          };
          newData.tt.push(row);
          count++;
        });
      } else if (type === 'ASA') {
        rows.forEach(r => {
          const keys = Object.keys(r);
          const find = (terms: string[]) => keys.find(k => terms.some(t => k.toLowerCase().includes(t))) || '';
          const dt = parseDateStr(r[find(['ngày', 'date'])]);
          if (!dt) return;
          const row = {
            date: dt, campaign: r[find(['campaign'])] || '', keywordGroup: r[find(['keyword'])] || '',
            cost: parseNum(r[find(['chi phí', 'cost', 'spend'])]),
            impressions: parseNum(r[find(['hiển thị', 'impression'])]),
            taps: parseNum(r[find(['tap', 'nhấp'])]),
            installs: parseNum(r[find(['cài đặt', 'install'])]),
          };
          newData.asa.push(row);
          count++;
        });
      } else if (type === 'GG') {
        rows.forEach(r => {
          const keys = Object.keys(r);
          const find = (terms: string[]) => keys.find(k => terms.some(t => k.toLowerCase().includes(t))) || '';
          const plat = r[find(['platform'])] || '';
          const p = plat.includes('Android') ? 'Android' : plat.includes('iOS') ? 'iOS' : null;
          if (!p) return;
          const dt = parseDateStr(r[find(['ngày', 'date'])]);
          if (!dt) return;
          const row = {
            date: dt, campaign: r[find(['campaign'])] || '', platform: p as 'Android' | 'iOS',
            impressions: parseNum(r[find(['hiển thị', 'impression'])]),
            cost: parseNum(r[find(['chi phí', 'cost', 'spend'])]),
            installs: parseNum(r[find(['cài đặt', 'install'])]),
            clicks: parseNum(r[find(['nhấp', 'click'])]),
          };
          newData.gg.push(row);
          count++;
        });
      } else if (type === 'BACKEND') {
        rows.forEach(r => {
          const keys = Object.keys(r);
          const find = (terms: string[]) => keys.find(k => terms.some(t => k.toLowerCase().includes(t))) || '';
          const plat = r[find(['platform'])] || '';
          const p = plat === 'Android' ? 'Android' : plat === 'iOS' ? 'iOS' : null;
          if (!p) return;
          const dt = parseDateStr(r[find(['ngày', 'date'])]);
          if (!dt) return;
          const row = {
            date: dt, platform: p as 'Android' | 'iOS',
            dau: parseNum(r[find(['dau'])]),
            newUsers: parseNum(r[find(['new'])]),
            ru0Unreg: parseNum(r[find(['ru0unreg'])]),
            ru0Reg: parseNum(r[find(['ru0reg'])]),
            dailyRU: parseNum(r[find(['dailyru'])]),
            nreg: parseNum(r[find(['nreg'])]),
          };
          const idx = newData.backend.findIndex(x => x.date === dt && x.platform === p);
          if (idx >= 0) newData.backend[idx] = row;
          else newData.backend.push(row);
          count++;
        });
      }

      const success = await persistData(newData);
      if (success) {
        setUploadStatus(`${type}: ${t.imported} ${count} ${t.rows} ${t.success}`);
      } else {
        setUploadStatus(`Khong the luu du lieu ${type}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // ===== COMPUTED VALUES =====
  const currentRange = useMemo((): DateRange => {
    if (mode === 'custom') return { start: customStart, end: customEnd };
    return mode === 'week' ? getWeekRange(refDate) : getMonthRange(refDate);
  }, [mode, refDate, customStart, customEnd]);

  const prevRange = useMemo((): DateRange => {
    if (mode === 'custom') return { start: customPrevStart, end: customPrevEnd };
    return mode === 'week' ? getPrevWeekRange(refDate) : getPrevMonthRange(refDate);
  }, [mode, refDate, customPrevStart, customPrevEnd]);

  const currAll = useMemo(() => aggregateForRange(data, currentRange, 'all'), [data, currentRange]);
  const prevAll = useMemo(() => aggregateForRange(data, prevRange, 'all'), [data, prevRange]);
  const currAndroid = useMemo(() => aggregateForRange(data, currentRange, 'Android'), [data, currentRange]);
  const prevAndroid = useMemo(() => aggregateForRange(data, prevRange, 'Android'), [data, prevRange]);
  const currIOS = useMemo(() => aggregateForRange(data, currentRange, 'iOS'), [data, currentRange]);
  const prevIOS = useMemo(() => aggregateForRange(data, prevRange, 'iOS'), [data, prevRange]);

  // Chart data for monthly
  const chartData = useMemo(() => {
    const [year, month] = chartMonth.split('-').map(Number);
    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 0);
    const days: string[] = [];
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const y2 = d.getFullYear();
      const m2 = String(d.getMonth() + 1).padStart(2, '0');
      const d2 = String(d.getDate()).padStart(2, '0');
      days.push(`${y2}-${m2}-${d2}`);
    }
    return days.filter(day => dateHasData(data, day)).map(day => {
      const fbAnd = data.fb.filter(r => r.date === day && r.platform === 'Android');
      const fbIOS = data.fb.filter(r => r.date === day && r.platform === 'iOS');
      const ttAnd = data.tt.filter(r => r.date === day && r.platform === 'Android');
      const ttIOS = data.tt.filter(r => r.date === day && r.platform === 'iOS');
      const asaRows = data.asa.filter(r => r.date === day);
      const ggAnd = data.gg.filter(r => r.date === day && r.platform === 'Android');
      const ggIOS = data.gg.filter(r => r.date === day && r.platform === 'iOS');
      const beAnd = data.backend.find(r => r.date === day && r.platform === 'Android');
      const beIOS = data.backend.find(r => r.date === day && r.platform === 'iOS');

      const sum = (arr: any[], f: string) => arr.reduce((s, r) => s + (r[f] || 0), 0);

      const costFB = sum(fbAnd, 'cost') + sum(fbIOS, 'cost');
      const costTT = sum(ttAnd, 'cost') + sum(ttIOS, 'cost');
      const costASA = sum(asaRows, 'cost');
      const costGG = sum(ggAnd, 'cost') + sum(ggIOS, 'cost');
      const costAndroid = sum(fbAnd, 'cost') + sum(ttAnd, 'cost') + sum(ggAnd, 'cost');
      const costIOS = sum(fbIOS, 'cost') + sum(ttIOS, 'cost') + sum(ggIOS, 'cost') + costASA;

      const newAnd = beAnd?.newUsers || null;
      const newIOSVal = beIOS?.newUsers || null;
      const nregAnd = beAnd?.nreg || null;
      const nregIOSVal = beIOS?.nreg || null;

      const cvrAnd = newAnd && nregAnd != null ? nregAnd / newAnd : null;
      const cvrIOSVal = newIOSVal && nregIOSVal != null ? nregIOSVal / newIOSVal : null;

      const cpiAnd = newAnd && costAndroid ? costAndroid / newAnd : null;
      const cpiIOSVal = newIOSVal && costIOS ? costIOS / newIOSVal : null;
      const cpaAnd = nregAnd ? costAndroid / nregAnd : null;
      const cpaIOSVal = nregIOSVal ? costIOS / nregIOSVal : null;

      // CTR per platform (Android + iOS combined)
      const impFBAnd = sum(fbAnd, 'impressions');
      const clkFBAnd = sum(fbAnd, 'clicks');
      const impFBIOS = sum(fbIOS, 'impressions');
      const clkFBIOS = sum(fbIOS, 'clicks');
      const impTTAnd = sum(ttAnd, 'impressions');
      const clkTTAnd = sum(ttAnd, 'clicks');
      const impTTIOS = sum(ttIOS, 'impressions');
      const clkTTIOS = sum(ttIOS, 'clicks');
      const impGGAnd = sum(ggAnd, 'impressions');
      const clkGGAnd = sum(ggAnd, 'clicks');
      const impGGIOS = sum(ggIOS, 'impressions');
      const clkGGIOS = sum(ggIOS, 'clicks');
      const impASA = sum(asaRows, 'impressions');
      const tapASA = sum(asaRows, 'taps');

      // CTR combined (all OS) per platform
      const impFBAll = impFBAnd + impFBIOS;
      const clkFBAll = clkFBAnd + clkFBIOS;
      const impTTAll = impTTAnd + impTTIOS;
      const clkTTAll = clkTTAnd + clkTTIOS;
      const impGGAll = impGGAnd + impGGIOS;
      const clkGGAll = clkGGAnd + clkGGIOS;

      // CPI per platform
      const instFB = sum(fbAnd, 'installs') + sum(fbIOS, 'installs');
      const instTT = sum(ttAnd, 'installs') + sum(ttIOS, 'installs');
      const instASA = sum(asaRows, 'installs');
      const instGG = sum(ggAnd, 'installs') + sum(ggIOS, 'installs');

      return {
        day: dateFmt(day), date: day,
        costFB, costTT, costASA, costGG,
        costAndroid, costIOS,
        newAnd, newIOS: newIOSVal, nregAnd, nregIOS: nregIOSVal,
        cvrAnd, cvrIOS: cvrIOSVal,
        cpiAnd, cpiIOS: cpiIOSVal, cpaAnd, cpaIOS: cpaIOSVal,
        // CTR per OS per platform
        ctrFBAnd: impFBAnd ? clkFBAnd / impFBAnd : null,
        ctrFBIOS: impFBIOS ? clkFBIOS / impFBIOS : null,
        ctrTTAnd: impTTAnd ? clkTTAnd / impTTAnd : null,
        ctrTTIOS: impTTIOS ? clkTTIOS / impTTIOS : null,
        ctrGGAnd: impGGAnd ? clkGGAnd / impGGAnd : null,
        ctrGGIOS: impGGIOS ? clkGGIOS / impGGIOS : null,
        ctrASA: impASA ? tapASA / impASA : null,
        // CTR combined (all OS) per platform
        ctrFBAll: impFBAll ? clkFBAll / impFBAll : null,
        ctrTTAll: impTTAll ? clkTTAll / impTTAll : null,
        ctrGGAll: impGGAll ? clkGGAll / impGGAll : null,
        ctrASAAll: impASA ? tapASA / impASA : null,
        // CPI per platform
        cpiFB: instFB ? costFB / instFB : null,
        cpiTT: instTT ? costTT / instTT : null,
        cpiASA: instASA ? costASA / instASA : null,
        cpiGG: instGG ? costGG / instGG : null,
      };
    });
  }, [data, chartMonth]);

  // Pie data for cost share
  const pieData = useMemo(() => {
    const totals = chartData.reduce((acc, d) => ({
      FB: acc.FB + d.costFB, TT: acc.TT + d.costTT, ASA: acc.ASA + d.costASA, GG: acc.GG + d.costGG,
    }), { FB: 0, TT: 0, ASA: 0, GG: 0 });
    const total = totals.FB + totals.TT + totals.ASA + totals.GG;
    return Object.entries(totals).map(([name, value]) => ({
      name, value, percent: total ? (value / total * 100) : 0,
    })).filter(d => d.value > 0);
  }, [chartData]);

  // Platform detail data
  const detailRange = useMemo((): DateRange => {
    const [year, month] = chartMonth.split('-').map(Number);
    const first = new Date(year, month - 1, 1);
    const last = new Date(year, month, 0);
    const fmtD = (dt: Date) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    return { start: fmtD(first), end: fmtD(last) };
  }, [chartMonth]);

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
    </div>
  );

  if (!user) return null;

  // ===== HELPER: Overview table row =====
  const renderOverviewRow = (label: string, andVal: number, iosVal: number, totalVal: number, format: 'number' | 'currency' | 'percent' | 'decimal' = 'number', highlight = false) => (
    <tr className={`border-b border-border/30 hover:bg-accent/20 transition-colors ${highlight ? 'bg-primary/5 font-semibold' : ''}`}>
      <td className="px-4 py-2.5 text-foreground text-sm sticky left-0 bg-card/80 backdrop-blur-sm z-10">{label}</td>
      <td className="px-3 py-2.5 text-right text-sm tabular-nums text-emerald-400">{fmt(andVal, format)}</td>
      <td className="px-3 py-2.5 text-right text-sm tabular-nums text-blue-400">{fmt(iosVal, format)}</td>
      <td className="px-3 py-2.5 text-right text-sm tabular-nums text-foreground font-medium">{fmt(totalVal, format)}</td>
    </tr>
  );

  // ===== RENDER =====
  return (
    <div className="min-h-screen bg-background">
      {/* HEADER */}
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border">
        <div className="container flex items-center justify-between h-14">
          <div className="flex items-center gap-3">
            <img src={LOGO_URL} alt="FoxScore" className="w-8 h-8 rounded-lg" />
            <div>
              <h1 className="text-sm font-bold text-foreground leading-tight">FoxScore UA</h1>
              <p className="text-[10px] text-muted-foreground">{t.marketingDashboard}</p>
            </div>
          </div>

          {/* TABS */}
          <nav className="hidden md:flex items-center gap-1">
            {TABS.map((item, i) => (
              <button key={i} onClick={() => setTab(i)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${tab === i ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:text-foreground hover:bg-accent'}`}>
                <item.icon size={16} />
                <span className="hidden lg:inline">{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-accent text-xs font-medium">
              {user.role === 'admin' ? <Shield size={15} className="text-red-400" /> : <User size={15} className="text-muted-foreground" />}
              <span className="hidden sm:inline text-foreground">{user.name}</span>
              <span className="hidden md:inline text-muted-foreground">({ROLE_LABELS[user.role][locale === 'vi' ? 'vi' : 'zh']})</span>
            </div>

            {/* Language Toggle */}
            <button onClick={toggleLocale} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-accent transition-colors text-muted-foreground hover:text-foreground text-xs font-medium" title="Switch language">
              <Globe size={15} />
              <span>{LOCALE_LABELS[locale]}</span>
            </button>
            <button onClick={toggleTheme} className="p-2 rounded-lg hover:bg-accent transition-colors text-muted-foreground hover:text-foreground">
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            {canEdit && <button onClick={async () => { if (confirm(t.resetConfirm)) { try { const d = await resetDashboardData(); setData(d); setSaveError(''); } catch (error) { setSaveError(error instanceof Error ? error.message : 'Khong the reset du lieu'); } } }}
              className="p-2 rounded-lg hover:bg-accent transition-colors text-muted-foreground hover:text-foreground" title={t.resetData}>
              <RefreshCw size={18} />
            </button>}
            <button onClick={() => logout()} className="px-2.5 py-1.5 rounded-lg hover:bg-accent transition-colors text-muted-foreground hover:text-foreground text-xs font-medium">
              Logout
            </button>
          </div>
        </div>

        {/* Mobile tabs */}
        <div className="md:hidden flex border-t border-border overflow-x-auto">
          {TABS.map((item, i) => (
            <button key={i} onClick={() => setTab(i)}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${tab === i ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground'}`}>
              <item.icon size={14} />
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <main className="container py-6">
        {saveError && (
          <div className="mb-4 px-4 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
            {saveError}
          </div>
        )}
        {/* ===== TAB 0: DASHBOARD ===== */}
        {tab === 0 && (
          <div className="space-y-6">
            {/* Period Selector */}
            <div className="glass-card p-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <Calendar size={16} className="text-muted-foreground" />
                  <span className="text-sm font-medium text-foreground">{t.reportPeriod}</span>
                </div>
                <div className="flex items-center gap-1 bg-secondary rounded-lg p-1">
                  <button onClick={() => setMode('week')} className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${mode === 'week' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>{t.week}</button>
                  <button onClick={() => setMode('month')} className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${mode === 'month' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>{t.month}</button>
                  <button onClick={() => setMode('custom')} className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${mode === 'custom' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>{t.custom}</button>
                </div>

                {mode !== 'custom' && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">{t.refDate}</span>
                    <input type="date" value={refDate} onChange={e => setRefDate(e.target.value)} className="bg-secondary border border-border rounded-md px-2 py-1 text-xs text-foreground" />
                  </div>
                )}

                {mode === 'custom' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-muted-foreground">P:</span>
                      <input type="date" value={customStart} onChange={e => setCustomStart(e.target.value)} className="bg-secondary border border-border rounded-md px-2 py-1 text-xs text-foreground" />
                      <span className="text-xs text-muted-foreground">→</span>
                      <input type="date" value={customEnd} onChange={e => setCustomEnd(e.target.value)} className="bg-secondary border border-border rounded-md px-2 py-1 text-xs text-foreground" />
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-muted-foreground">P-1:</span>
                      <input type="date" value={customPrevStart} onChange={e => setCustomPrevStart(e.target.value)} className="bg-secondary border border-border rounded-md px-2 py-1 text-xs text-foreground" />
                      <span className="text-xs text-muted-foreground">→</span>
                      <input type="date" value={customPrevEnd} onChange={e => setCustomPrevEnd(e.target.value)} className="bg-secondary border border-border rounded-md px-2 py-1 text-xs text-foreground" />
                    </div>
                  </div>
                )}

                <div className="ml-auto text-xs text-muted-foreground">
                  P: {dateFmtFull(currentRange.start)} → {dateFmtFull(currentRange.end)}
                </div>
              </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
              <KPICard label={t.totalCost} value={currAll.totalCost} prevValue={prevAll.totalCost} format="currency" accent="#F59E0B" />
              <KPICard label="App Install" value={currAll.totalInstalls} prevValue={prevAll.totalInstalls} />
              <KPICard label="New Users" value={currAll.newUsers} prevValue={prevAll.newUsers} accent="#10B981" />
              <KPICard label="NReg" value={currAll.nreg} prevValue={prevAll.nreg} accent="#3B82F6" />
              <KPICard label="CPI Product" value={currAll.cpiProduct} prevValue={prevAll.cpiProduct} format="currency" inverse />
            </div>

            {/* ===== BẢNG TỔNG QUAN CHÍNH ===== */}
            <div className="glass-card overflow-hidden">
              <div className="px-5 py-3 border-b border-border">
                <h3 className="font-semibold text-foreground text-sm">{t.overviewTitle}</h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {mode === 'week' ? t.week : mode === 'month' ? t.month : t.custom}: {dateFmtFull(currentRange.start)} → {dateFmtFull(currentRange.end)}
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="text-muted-foreground text-xs uppercase tracking-wider border-b border-border">
                      <th className="px-4 py-2.5 sticky left-0 bg-card/90 backdrop-blur-sm z-10">{t.indicator}</th>
                      <th className="px-3 py-2.5 text-right text-emerald-500">Android</th>
                      <th className="px-3 py-2.5 text-right text-blue-400">iOS</th>
                      <th className="px-3 py-2.5 text-right text-amber-400 font-bold">{t.total}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="bg-accent/10"><td colSpan={4} className="px-4 py-1.5 text-xs font-bold text-muted-foreground uppercase tracking-widest">{t.costSection}</td></tr>
                    {renderOverviewRow('Facebook Ads', currAndroid.fbCost, currIOS.fbCost, currAll.fbCost, 'currency')}
                    {renderOverviewRow('TikTok Ads', currAndroid.ttCost, currIOS.ttCost, currAll.ttCost, 'currency')}
                    {renderOverviewRow('Google UAC', currAndroid.ggCost, currIOS.ggCost, currAll.ggCost, 'currency')}
                    {renderOverviewRow('Apple Search Ads', 0, currIOS.asaCost, currAll.asaCost, 'currency')}
                    {renderOverviewRow(t.totalCost.toUpperCase(), currAndroid.totalCost, currIOS.totalCost, currAll.totalCost, 'currency', true)}

                    <tr className="bg-accent/10"><td colSpan={4} className="px-4 py-1.5 text-xs font-bold text-muted-foreground uppercase tracking-widest">{t.shareSection}</td></tr>
                    {renderOverviewRow('Facebook', currAndroid.fbShare, currIOS.fbShare, currAll.fbShare, 'percent')}
                    {renderOverviewRow('TikTok', currAndroid.ttShare, currIOS.ttShare, currAll.ttShare, 'percent')}
                    {renderOverviewRow('Google', currAndroid.ggShare, currIOS.ggShare, currAll.ggShare, 'percent')}
                    {renderOverviewRow('ASA', 0, currIOS.asaShare, currAll.asaShare, 'percent')}

                    <tr className="bg-accent/10"><td colSpan={4} className="px-4 py-1.5 text-xs font-bold text-muted-foreground uppercase tracking-widest">{t.productMetrics}</td></tr>
                    {renderOverviewRow(t.newUsersLabel, currAndroid.newUsers, currIOS.newUsers, currAll.newUsers)}
                    {renderOverviewRow(t.nregLabel, currAndroid.nreg, currIOS.nreg, currAll.nreg)}
                    {renderOverviewRow('CPI Product', currAndroid.cpiProduct, currIOS.cpiProduct, currAll.cpiProduct, 'currency')}
                    {renderOverviewRow('CPA Product', currAndroid.cpaProduct, currIOS.cpaProduct, currAll.cpaProduct, 'currency')}
                    {renderOverviewRow('CVR (New→Reg)', currAndroid.cvr, currIOS.cvr, currAll.cvr, 'percent')}

                    <tr className="bg-accent/10"><td colSpan={4} className="px-4 py-1.5 text-xs font-bold text-muted-foreground uppercase tracking-widest">{t.engagement}</td></tr>
                    {renderOverviewRow(t.dauLabel, currAndroid.dauSum, currIOS.dauSum, currAll.dauSum)}
                    {renderOverviewRow(t.ruDailyLabel, currAndroid.ruSum, currIOS.ruSum, currAll.ruSum)}
                    {renderOverviewRow('Daily RU %', currAndroid.dailyRUPct, currIOS.dailyRUPct, currAll.dailyRUPct, 'percent')}
                    {renderOverviewRow('NReg %', currAndroid.nregPct, currIOS.nregPct, currAll.nregPct, 'percent')}
                  </tbody>
                </table>
              </div>
            </div>

            {/* ===== SO SÁNH P vs P-1 ===== */}
            <div className="glass-card overflow-hidden">
              <div className="px-5 py-3 border-b border-border">
                <h3 className="font-semibold text-foreground text-sm">{t.compareTitle}</h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  P: {dateFmtFull(currentRange.start)} → {dateFmtFull(currentRange.end)} | P-1: {dateFmtFull(prevRange.start)} → {dateFmtFull(prevRange.end)}
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="text-muted-foreground text-xs uppercase tracking-wider border-b border-border">
                      <th className="px-4 py-2.5 sticky left-0 bg-card/90 backdrop-blur-sm z-10">{t.indicator}</th>
                      <th className="px-2 py-2.5 text-right" colSpan={3}>
                        <span className="text-emerald-500">Android</span>
                      </th>
                      <th className="px-2 py-2.5 text-right border-l border-border" colSpan={3}>
                        <span className="text-blue-400">iOS</span>
                      </th>
                      <th className="px-2 py-2.5 text-right border-l border-border" colSpan={3}>
                        <span className="text-amber-400">{t.total}</span>
                      </th>
                    </tr>
                    <tr className="text-muted-foreground/60 text-[10px] uppercase border-b border-border">
                      <th className="px-4 py-1"></th>
                      <th className="px-2 py-1 text-right">P-1</th><th className="px-2 py-1 text-right">P</th><th className="px-2 py-1 text-right">±%</th>
                      <th className="px-2 py-1 text-right border-l border-border">P-1</th><th className="px-2 py-1 text-right">P</th><th className="px-2 py-1 text-right">±%</th>
                      <th className="px-2 py-1 text-right border-l border-border">P-1</th><th className="px-2 py-1 text-right">P</th><th className="px-2 py-1 text-right">±%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      { label: t.totalCost, key: 'totalCost', format: 'currency' as const, inverse: false },
                      { label: 'App Install', key: 'totalInstalls', format: 'number' as const, inverse: false },
                      { label: 'New Users', key: 'newUsers', format: 'number' as const, inverse: false },
                      { label: 'NReg', key: 'nreg', format: 'number' as const, inverse: false },
                      { label: 'CPI Product', key: 'cpiProduct', format: 'currency' as const, inverse: true },
                      { label: 'CPA Product', key: 'cpaProduct', format: 'currency' as const, inverse: true },
                      { label: 'CVR', key: 'cvr', format: 'percent' as const, inverse: false },
                      { label: t.dauLabel, key: 'dauSum', format: 'number' as const, inverse: false },
                      { label: t.ruDailyLabel, key: 'ruSum', format: 'number' as const, inverse: false },
                      { label: 'Daily RU %', key: 'dailyRUPct', format: 'percent' as const, inverse: false },
                      { label: 'NReg %', key: 'nregPct', format: 'percent' as const, inverse: false },
                    ].map((m, i) => {
                      const renderCompareCell = (curr: AggregatedMetrics, prev: AggregatedMetrics, borderLeft = false) => {
                        const cv = (curr as any)[m.key] as number;
                        const pv = (prev as any)[m.key] as number;
                        const pct = pv ? ((cv - pv) / Math.abs(pv)) * 100 : 0;
                        const isPos = m.inverse ? pct < 0 : pct > 0;
                        return (
                          <>
                            <td className={`px-2 py-2 text-right text-muted-foreground text-xs tabular-nums ${borderLeft ? 'border-l border-border' : ''}`}>{fmt(pv, m.format)}</td>
                            <td className="px-2 py-2 text-right text-foreground text-xs font-medium tabular-nums">{fmt(cv, m.format)}</td>
                            <td className={`px-2 py-2 text-right text-xs tabular-nums ${!pv ? 'text-muted-foreground' : Math.abs(pct) < 0.01 ? 'text-muted-foreground' : isPos ? 'text-emerald-500' : 'text-rose-500'}`}>
                              {pv ? `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%` : '–'}
                            </td>
                          </>
                        );
                      };
                      return (
                        <tr key={i} className="border-b border-border/30 hover:bg-accent/20 transition-colors">
                          <td className="px-4 py-2 text-foreground text-xs sticky left-0 bg-card/80 backdrop-blur-sm z-10">{m.label}</td>
                          {renderCompareCell(currAndroid, prevAndroid)}
                          {renderCompareCell(currIOS, prevIOS, true)}
                          {renderCompareCell(currAll, prevAll, true)}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Platform Breakdown */}
            <div className="glass-card overflow-hidden">
              <div className="px-5 py-3 border-b border-border">
                <h3 className="font-semibold text-foreground text-sm">{t.platformBreakdown}</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="text-muted-foreground text-xs uppercase tracking-wider">
                      <th className="px-5 py-3">Platform</th>
                      <th className="px-3 py-3 text-right">{t.cost}</th>
                      <th className="px-3 py-3 text-right">Installs</th>
                      <th className="px-3 py-3 text-right">CPI Platform</th>
                      <th className="px-5 py-3 text-right">{t.share}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      { name: 'Facebook', cost: currAll.fbCost, installs: currAll.fbInstalls, cpi: currAll.fbCPI, share: currAll.fbShare * 100, color: PLATFORM_COLORS.FB },
                      { name: 'TikTok', cost: currAll.ttCost, installs: currAll.ttInstalls, cpi: currAll.ttCPI, share: currAll.ttShare * 100, color: PLATFORM_COLORS.TT },
                      { name: 'Apple Search Ads', cost: currAll.asaCost, installs: currAll.asaInstalls, cpi: currAll.asaCPI, share: currAll.asaShare * 100, color: PLATFORM_COLORS.ASA },
                      { name: 'Google UAC', cost: currAll.ggCost, installs: currAll.ggInstalls, cpi: currAll.ggCPI, share: currAll.ggShare * 100, color: PLATFORM_COLORS.GG },
                    ].map((p, i) => (
                      <tr key={i} className="border-b border-border/50 hover:bg-accent/30 transition-colors">
                        <td className="py-3 px-5"><div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full" style={{ backgroundColor: p.color }} /><span className="font-medium text-foreground">{p.name}</span></div></td>
                        <td className="py-3 px-3 text-right text-foreground tabular-nums">{fmt(p.cost, 'currency')}</td>
                        <td className="py-3 px-3 text-right text-foreground tabular-nums">{fmt(p.installs)}</td>
                        <td className="py-3 px-3 text-right text-foreground tabular-nums">{fmt(p.cpi, 'currency')}</td>
                        <td className="py-3 px-5 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <div className="w-16 h-1.5 rounded-full bg-secondary overflow-hidden">
                              <div className="h-full rounded-full" style={{ width: `${Math.min(p.share, 100)}%`, backgroundColor: p.color }} />
                            </div>
                            <span className="text-muted-foreground text-sm tabular-nums">{p.share.toFixed(1)}%</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-accent/10 font-semibold">
                      <td className="py-3 px-5 text-foreground">{t.total}</td>
                      <td className="py-3 px-3 text-right text-foreground tabular-nums">{fmt(currAll.totalCost, 'currency')}</td>
                      <td className="py-3 px-3 text-right text-foreground tabular-nums">{fmt(currAll.totalInstalls)}</td>
                      <td className="py-3 px-3 text-right text-foreground tabular-nums">–</td>
                      <td className="py-3 px-5 text-right text-foreground tabular-nums">100%</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ===== TAB 1: DATA INPUT ===== */}
        {tab === 1 && (
          <div className="space-y-6">
            {!canInput ? (
              <div className="glass-card p-8 text-center">
                <User size={48} className="mx-auto text-muted-foreground mb-4" />
                <h3 className="text-lg font-semibold text-foreground mb-2">{locale === 'vi' ? 'Không có quyền nhập liệu' : '无录入权限'}</h3>
                <p className="text-sm text-muted-foreground">{locale === 'vi' ? 'Bạn đang ở chế độ Người xem. Liên hệ Admin để được cấp quyền nhập liệu.' : '您当前为查看者模式。请联系 Admin 获取录入权限。'}</p>
              </div>
            ) : (
            <div className="glass-card p-4">
              <div className="flex items-center gap-3 mb-4">
                <div className="flex items-center gap-1 bg-secondary rounded-lg p-1">
                  <button onClick={() => setInputMode('manual')} className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${inputMode === 'manual' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>{t.manualInput}</button>
                  <button onClick={() => setInputMode('csv')} className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${inputMode === 'csv' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>{t.uploadCSV}</button>
                </div>
              </div>

              {inputMode === 'csv' && (
                <div className="space-y-4">
                  <div className="border-2 border-dashed border-border rounded-xl p-8 text-center hover:border-primary/50 transition-colors">
                    <Upload size={40} className="mx-auto text-muted-foreground mb-3" />
                    <p className="text-sm text-foreground mb-1">{t.dragDropCSV}</p>
                    <p className="text-xs text-muted-foreground mb-4">{t.supportedFormats}</p>
                    <label className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium cursor-pointer hover:bg-primary/90 transition-colors">
                      <FileSpreadsheet size={16} />
                      {t.selectCSV}
                      <input type="file" accept=".csv" onChange={handleCSVUpload} className="hidden" />
                    </label>
                  </div>
                  {uploadStatus && (
                    <div className="glass-card p-3 text-sm text-foreground">{uploadStatus}</div>
                  )}
                </div>
              )}

              {inputMode === 'manual' && (
                <div className="space-y-6">
                  <div className="flex items-center gap-3">
                    <span className="text-sm text-muted-foreground">{t.date}</span>
                    <input type="date" value={entryDate} onChange={e => setEntryDate(e.target.value)} className="bg-secondary border border-border rounded-md px-3 py-2 text-sm text-foreground" />
                    <button onClick={handleSaveManual} className="ml-auto px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors">{t.saveData}</button>
                  </div>
                  {saveMsg && <div className="text-emerald-500 text-sm font-medium">{saveMsg}</div>}

                  {/* Backend */}
                  <div className="glass-card overflow-hidden">
                    <div className="px-5 py-3 border-b border-border flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full bg-violet-500" />
                      <h3 className="font-semibold text-foreground text-sm">Backend (Product Metrics)</h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead><tr className="text-muted-foreground text-xs uppercase tracking-wider">
                          <th className="px-4 py-2">Platform</th><th className="px-2 py-2">DAU</th><th className="px-2 py-2">New Users</th><th className="px-2 py-2">RU0Unreg</th><th className="px-2 py-2">RU0Reg</th><th className="px-2 py-2">Daily RU</th><th className="px-2 py-2">NReg</th>
                        </tr></thead>
                        <tbody>
                          {(['Android', 'iOS'] as const).map(p => {
                            const f = mf.be[p];
                            return (
                              <tr key={p} className="border-b border-border/30">
                                <td className="px-4 py-2 font-medium text-foreground">{p}</td>
                                {(['dau', 'newUsers', 'ru0Unreg', 'ru0Reg', 'dailyRU', 'nreg'] as const).map(field => (
                                  <td key={field} className="px-2 py-1"><input type="number" value={f[field] || ''} onChange={e => updateField('be', p, field, e.target.value)} className="w-20 bg-secondary border border-border rounded px-2 py-1 text-sm text-foreground tabular-nums" /></td>
                                ))}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* FB */}
                  <div className="glass-card overflow-hidden">
                    <div className="px-5 py-3 border-b border-border flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: PLATFORM_COLORS.FB }} />
                      <h3 className="font-semibold text-foreground text-sm">Facebook Ads</h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead><tr className="text-muted-foreground text-xs uppercase tracking-wider">
                          <th className="px-4 py-2">OS</th><th className="px-2 py-2">{t.cost}</th><th className="px-2 py-2">Impressions</th><th className="px-2 py-2">Reach</th><th className="px-2 py-2">Installs</th><th className="px-2 py-2">Clicks</th><th className="px-2 py-2">Engagement</th>
                        </tr></thead>
                        <tbody>
                          {(['Android', 'iOS'] as const).map(p => {
                            const f = mf.fb[p];
                            return (
                              <tr key={p} className="border-b border-border/30">
                                <td className="px-4 py-2 font-medium text-foreground">{p}</td>
                                {(['cost', 'impressions', 'reach', 'installs', 'clicks', 'engagement'] as const).map(field => (
                                  <td key={field} className="px-2 py-1"><input type="number" value={f[field] || ''} onChange={e => updateField('fb', p, field, e.target.value)} className="w-24 bg-secondary border border-border rounded px-2 py-1 text-sm text-foreground tabular-nums" /></td>
                                ))}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* TT */}
                  <div className="glass-card overflow-hidden">
                    <div className="px-5 py-3 border-b border-border flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: PLATFORM_COLORS.TT }} />
                      <h3 className="font-semibold text-foreground text-sm">TikTok Ads</h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead><tr className="text-muted-foreground text-xs uppercase tracking-wider">
                          <th className="px-4 py-2">OS</th><th className="px-2 py-2">{t.cost}</th><th className="px-2 py-2">Impressions</th><th className="px-2 py-2">Installs</th><th className="px-2 py-2">Clicks</th>
                        </tr></thead>
                        <tbody>
                          {(['Android', 'iOS'] as const).map(p => {
                            const f = mf.tt[p];
                            return (
                              <tr key={p} className="border-b border-border/30">
                                <td className="px-4 py-2 font-medium text-foreground">{p}</td>
                                {(['cost', 'impressions', 'installs', 'clicks'] as const).map(field => (
                                  <td key={field} className="px-2 py-1"><input type="number" value={f[field] || ''} onChange={e => updateField('tt', p, field, e.target.value)} className="w-24 bg-secondary border border-border rounded px-2 py-1 text-sm text-foreground tabular-nums" /></td>
                                ))}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* ASA */}
                  <div className="glass-card overflow-hidden">
                    <div className="px-5 py-3 border-b border-border flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: PLATFORM_COLORS.ASA }} />
                      <h3 className="font-semibold text-foreground text-sm">Apple Search Ads <span className="text-xs text-muted-foreground ml-1">{t.iOSOnly}</span></h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead><tr className="text-muted-foreground text-xs uppercase tracking-wider">
                          <th className="px-4 py-2">{t.cost}</th><th className="px-2 py-2">Impressions</th><th className="px-2 py-2">Taps</th><th className="px-2 py-2">Installs</th>
                        </tr></thead>
                        <tbody>
                          <tr className="border-b border-border/30">
                            {(['cost', 'impressions', 'taps', 'installs'] as const).map(field => (
                              <td key={field} className="px-2 py-1"><input type="number" value={mf.asa[field] || ''} onChange={e => updateField('asa', null, field, e.target.value)} className="w-28 bg-secondary border border-border rounded px-2 py-1 text-sm text-foreground tabular-nums" /></td>
                            ))}
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* GG */}
                  <div className="glass-card overflow-hidden">
                    <div className="px-5 py-3 border-b border-border flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: PLATFORM_COLORS.GG }} />
                      <h3 className="font-semibold text-foreground text-sm">Google UAC</h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead><tr className="text-muted-foreground text-xs uppercase tracking-wider">
                          <th className="px-4 py-2">OS</th><th className="px-2 py-2">{t.cost}</th><th className="px-2 py-2">Impressions</th><th className="px-2 py-2">Installs</th><th className="px-2 py-2">Clicks</th>
                        </tr></thead>
                        <tbody>
                          {(['Android', 'iOS'] as const).map(p => {
                            const f = mf.gg[p];
                            return (
                              <tr key={p} className="border-b border-border/30">
                                <td className="px-4 py-2 font-medium text-foreground">{p}</td>
                                {(['cost', 'impressions', 'installs', 'clicks'] as const).map(field => (
                                  <td key={field} className="px-2 py-1"><input type="number" value={f[field] || ''} onChange={e => updateField('gg', p, field, e.target.value)} className="w-24 bg-secondary border border-border rounded px-2 py-1 text-sm text-foreground tabular-nums" /></td>
                                ))}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>
            )}
          </div>
        )}

        {/* ===== TAB 2: PLATFORM DETAIL ===== */}
        {tab === 2 && (
          <div className="space-y-6">
            {/* Month filter */}
            <div className="glass-card p-4 flex items-center gap-3 flex-wrap">
              <Calendar size={16} className="text-muted-foreground" />
              <span className="text-sm font-medium text-foreground">{t.platformMonthFilter}</span>
              <select
                value={detailMonth}
                onChange={e => setDetailMonth(e.target.value)}
                className="px-3 py-1.5 rounded-lg text-sm font-medium bg-secondary border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all cursor-pointer"
              >
                <option value="all">{t.allData}</option>
                {(() => {
                  const datesWithData = new Set<string>();
                  data.backend.forEach(r => { if (r.dau > 0) datesWithData.add(r.date.slice(0, 7)); });
                  data.fb.forEach(r => { if (r.cost > 0) datesWithData.add(r.date.slice(0, 7)); });
                  data.tt.forEach(r => { if (r.cost > 0) datesWithData.add(r.date.slice(0, 7)); });
                  data.asa.forEach(r => { if (r.cost > 0) datesWithData.add(r.date.slice(0, 7)); });
                  data.gg.forEach(r => { if (r.cost > 0) datesWithData.add(r.date.slice(0, 7)); });
                  const months = Array.from(datesWithData).sort().reverse();
                  return months.map(m => {
                    const [y, mo] = m.split('-');
                    return <option key={m} value={m}>{locale === 'vi' ? `Tháng ${parseInt(mo)} - ${y}` : `${parseInt(mo)}月 - ${y}`}</option>;
                  });
                })()}
              </select>
            </div>

            {/* Platform tabs */}
            <div className="flex items-center gap-2 flex-wrap">
              {(['FB', 'TT', 'ASA', 'GG', 'Backend'] as const).map(p => (
                <button key={p} onClick={() => setDetailPlatform(p)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${detailPlatform === p ? 'text-white shadow-sm' : 'bg-secondary text-muted-foreground hover:text-foreground'}`}
                  style={detailPlatform === p ? { backgroundColor: p === 'Backend' ? '#8B5CF6' : PLATFORM_COLORS[p] } : {}}>
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: p === 'Backend' ? '#8B5CF6' : PLATFORM_COLORS[p] }} />
                  {p === 'FB' ? 'Facebook' : p === 'TT' ? 'TikTok' : p === 'ASA' ? 'Apple Search Ads' : p === 'GG' ? 'Google UAC' : t.backendData}
                </button>
              ))}
            </div>

            <div className="glass-card overflow-hidden">
              <div className="px-5 py-3 border-b border-border flex items-center gap-2">
                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: detailPlatform === 'Backend' ? '#8B5CF6' : PLATFORM_COLORS[detailPlatform] }} />
                <h3 className="font-semibold text-foreground text-sm">
                  {detailPlatform === 'FB' ? 'Facebook' : detailPlatform === 'TT' ? 'TikTok' : detailPlatform === 'ASA' ? 'Apple Search Ads' : detailPlatform === 'GG' ? 'Google UAC' : t.backendData} — {t.dailyDetail}
                </h3>
                {detailPlatform === 'ASA' && <span className="text-xs text-muted-foreground ml-2">{t.iOSOnly}</span>}
              </div>
              <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
                {detailPlatform === 'Backend' ? (
                  <table className="w-full text-left text-sm">
                    <thead className="sticky top-0 bg-card z-10">
                      <tr className="text-muted-foreground text-xs uppercase tracking-wider">
                        <th className="px-4 py-2" rowSpan={2}>{t.day}</th>
                        <th className="px-2 py-2 text-center" colSpan={3}>DAU</th>
                        <th className="px-2 py-2 text-center" colSpan={3}>New Users</th>
                        <th className="px-2 py-2 text-center" colSpan={3}>Daily RU</th>
                        <th className="px-2 py-2 text-center" colSpan={3}>NReg</th>
                        <th className="px-2 py-2 text-center" colSpan={3}>Daily RU %</th>
                        <th className="px-2 py-2 text-center" colSpan={3}>NReg %</th>
                        <th className="px-2 py-2 text-center" colSpan={3}>CVR</th>
                      </tr>
                      <tr className="text-muted-foreground text-[10px] uppercase tracking-wider border-b border-border">
                        <th className="px-2 py-1 text-right text-green-500">And</th>
                        <th className="px-2 py-1 text-right text-orange-500">iOS</th>
                        <th className="px-2 py-1 text-right font-bold">{t.total}</th>
                        <th className="px-2 py-1 text-right text-green-500">And</th>
                        <th className="px-2 py-1 text-right text-orange-500">iOS</th>
                        <th className="px-2 py-1 text-right font-bold">{t.total}</th>
                        <th className="px-2 py-1 text-right text-green-500">And</th>
                        <th className="px-2 py-1 text-right text-orange-500">iOS</th>
                        <th className="px-2 py-1 text-right font-bold">{t.total}</th>
                        <th className="px-2 py-1 text-right text-green-500">And</th>
                        <th className="px-2 py-1 text-right text-orange-500">iOS</th>
                        <th className="px-2 py-1 text-right font-bold">{t.total}</th>
                        <th className="px-2 py-1 text-right text-green-500">And</th>
                        <th className="px-2 py-1 text-right text-orange-500">iOS</th>
                        <th className="px-2 py-1 text-right font-bold">{t.total}</th>
                        <th className="px-2 py-1 text-right text-green-500">And</th>
                        <th className="px-2 py-1 text-right text-orange-500">iOS</th>
                        <th className="px-2 py-1 text-right font-bold">{t.total}</th>
                        <th className="px-2 py-1 text-right text-green-500">And</th>
                        <th className="px-2 py-1 text-right text-orange-500">iOS</th>
                        <th className="px-2 py-1 text-right font-bold">{t.total}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const filterRange: DateRange = detailMonth === 'all'
                          ? { start: getFirstDataDate(data), end: getLastDataDate(data) }
                          : { start: detailMonth + '-01', end: detailMonth + '-31' };
                        const rows = getDailyBackend(data, filterRange).filter(r => r.totalDAU > 0 || r.totalNew > 0);
                        return rows.sort((a, b) => b.date.localeCompare(a.date)).map((r, i) => (
                          <tr key={i} className="border-b border-border/30 hover:bg-accent/20 transition-colors">
                            <td className="px-4 py-2 text-foreground font-medium">{dateFmt(r.date)}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums text-green-500">{fmt(r.androidDAU)}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums text-orange-500">{fmt(r.iosDAU)}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums font-semibold">{fmt(r.totalDAU)}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums text-green-500">{fmt(r.androidNew)}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums text-orange-500">{fmt(r.iosNew)}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums font-semibold">{fmt(r.totalNew)}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums text-green-500">{fmt(r.androidRU)}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums text-orange-500">{fmt(r.iosRU)}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums font-semibold">{fmt(r.totalRU)}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums text-green-500">{fmt(r.androidNReg)}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums text-orange-500">{fmt(r.iosNReg)}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums font-semibold">{fmt(r.totalNReg)}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums text-green-500">{fmt(r.androidDailyRUPct, 'percent')}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums text-orange-500">{fmt(r.iosDailyRUPct, 'percent')}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums font-semibold">{fmt(r.totalDailyRUPct, 'percent')}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums text-green-500">{fmt(r.androidNRegPct, 'percent')}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums text-orange-500">{fmt(r.iosNRegPct, 'percent')}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums font-semibold">{fmt(r.totalNRegPct, 'percent')}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums text-green-500">{fmt(r.androidCVR, 'percent')}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums text-orange-500">{fmt(r.iosCVR, 'percent')}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums font-semibold">{fmt(r.totalCVR, 'percent')}</td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                ) : (
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-card z-10">
                    {detailPlatform === 'ASA' ? (
                      <tr className="text-muted-foreground text-xs uppercase tracking-wider">
                        <th className="px-4 py-2">{t.day}</th>
                        <th className="px-2 py-2 text-right">{t.cost}</th>
                        <th className="px-2 py-2 text-right">Impressions</th>
                        <th className="px-2 py-2 text-right">Taps</th>
                        <th className="px-2 py-2 text-right">Installs</th>
                        <th className="px-2 py-2 text-right">TTR</th>
                        <th className="px-2 py-2 text-right">CPT</th>
                        <th className="px-2 py-2 text-right">CPI</th>
                        <th className="px-2 py-2 text-right">CVR</th>
                      </tr>
                    ) : (
                      <tr className="text-muted-foreground text-xs uppercase tracking-wider">
                        <th className="px-4 py-2">{t.day}</th>
                        <th className="px-2 py-2 text-right">{t.cost}</th>
                        <th className="px-2 py-2 text-right">Impressions</th>
                        <th className="px-2 py-2 text-right">Clicks</th>
                        <th className="px-2 py-2 text-right">Installs</th>
                        <th className="px-2 py-2 text-right">CTR</th>
                        <th className="px-2 py-2 text-right">CPC</th>
                        <th className="px-2 py-2 text-right">CPM</th>
                        <th className="px-2 py-2 text-right">CPI</th>
                        <th className="px-2 py-2 text-right">CVR</th>
                        {detailPlatform === 'FB' && <th className="px-2 py-2 text-right">Reach</th>}
                        {detailPlatform === 'FB' && <th className="px-2 py-2 text-right">{t.frequency}</th>}
                      </tr>
                    )}
                  </thead>
                  <tbody>
                    {(() => {
                      const filterRange: DateRange = detailMonth === 'all'
                        ? { start: getFirstDataDate(data), end: getLastDataDate(data) }
                        : { start: detailMonth + '-01', end: detailMonth + '-31' };
                      const allRows = detailPlatform === 'FB' ? getDailyFB(data, filterRange) :
                                   detailPlatform === 'TT' ? getDailyTT(data, filterRange) :
                                   detailPlatform === 'ASA' ? getDailyASA(data, filterRange) :
                                   getDailyGG(data, filterRange);
                      const rows = allRows.filter(r => r.cost > 0 || r.impressions > 0 || r.installs > 0);
                      return rows.sort((a, b) => b.date.localeCompare(a.date)).map((r, i) => (
                        detailPlatform === 'ASA' ? (
                          <tr key={i} className="border-b border-border/30 hover:bg-accent/20 transition-colors">
                            <td className="px-4 py-2 text-foreground">{dateFmt(r.date)}</td>
                            <td className="px-2 py-2 text-right tabular-nums">{fmt(r.cost, 'currency')}</td>
                            <td className="px-2 py-2 text-right tabular-nums">{fmt(r.impressions)}</td>
                            <td className="px-2 py-2 text-right tabular-nums">{fmt(r.taps)}</td>
                            <td className="px-2 py-2 text-right tabular-nums">{fmt(r.installs)}</td>
                            <td className="px-2 py-2 text-right tabular-nums">{fmt(r.ctr, 'percent')}</td>
                            <td className="px-2 py-2 text-right tabular-nums">{fmt(r.cpc, 'currency')}</td>
                            <td className="px-2 py-2 text-right tabular-nums">{fmt(r.cpi, 'currency')}</td>
                            <td className="px-2 py-2 text-right tabular-nums">{fmt(r.cvr, 'percent')}</td>
                          </tr>
                        ) : (
                          <tr key={i} className="border-b border-border/30 hover:bg-accent/20 transition-colors">
                            <td className="px-4 py-2 text-foreground">{dateFmt(r.date)}</td>
                            <td className="px-2 py-2 text-right tabular-nums">{fmt(r.cost, 'currency')}</td>
                            <td className="px-2 py-2 text-right tabular-nums">{fmt(r.impressions)}</td>
                            <td className="px-2 py-2 text-right tabular-nums">{fmt(r.clicks)}</td>
                            <td className="px-2 py-2 text-right tabular-nums">{fmt(r.installs)}</td>
                            <td className="px-2 py-2 text-right tabular-nums">{fmt(r.ctr, 'percent')}</td>
                            <td className="px-2 py-2 text-right tabular-nums">{fmt(r.cpc, 'currency')}</td>
                            <td className="px-2 py-2 text-right tabular-nums">{fmt(r.cpm, 'currency')}</td>
                            <td className="px-2 py-2 text-right tabular-nums">{fmt(r.cpi, 'currency')}</td>
                            <td className="px-2 py-2 text-right tabular-nums">{fmt(r.cvr, 'percent')}</td>
                            {detailPlatform === 'FB' && <td className="px-2 py-2 text-right tabular-nums">{fmt(r.reach)}</td>}
                            {detailPlatform === 'FB' && <td className="px-2 py-2 text-right tabular-nums">{fmt(r.frequency, 'decimal')}</td>}
                          </tr>
                        )
                      ));
                    })()}
                  </tbody>
                </table>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ===== TAB 3: CHARTS ===== */}
        {tab === 3 && (
          <div className="space-y-6">
            {/* Month Selector */}
            <div className="glass-card p-4 flex items-center gap-3">
              <Calendar size={16} className="text-muted-foreground" />
              <span className="text-sm font-medium text-foreground">{t.selectMonth}</span>
              <input type="month" value={chartMonth} onChange={e => setChartMonth(e.target.value)} className="bg-secondary border border-border rounded-md px-3 py-1.5 text-sm text-foreground" />
            </div>

            {/* Chart 1: Pie - Cost share */}
            <div className="glass-card p-5">
              <h3 className="font-semibold text-foreground text-sm mb-4">{t.chart1Title}</h3>
              <div className="flex flex-col md:flex-row items-center gap-6">
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="50%" outerRadius={110} innerRadius={60} dataKey="value" nameKey="name" label={({ name, percent }) => `${name} ${percent.toFixed(1)}%`}>
                      {pieData.map((entry, i) => <Cell key={i} fill={PLATFORM_COLORS[entry.name as keyof typeof PLATFORM_COLORS] || '#888'} />)}
                    </Pie>
                    <Tooltip formatter={(v: number) => fmt(v, 'currency')} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: CVR Android vs iOS */}
            <div className="glass-card p-5">
              <h3 className="font-semibold text-foreground text-sm mb-4">{t.chart2Title}</h3>
              <ResponsiveContainer width="100%" height={300}>
                <RLineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <YAxis tickFormatter={v => (v * 100).toFixed(0) + '%'} tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <Tooltip formatter={(v: number) => (v * 100).toFixed(2) + '%'} />
                  <Legend />
                  <Line type="monotone" dataKey="cvrAnd" name="Android" stroke="#22C55E" strokeWidth={2.5} dot={false} connectNulls={false} />
                  <Line type="monotone" dataKey="cvrIOS" name="iOS" stroke="#F97316" strokeWidth={2.5} dot={false} connectNulls={false} />
                </RLineChart>
              </ResponsiveContainer>
            </div>

            {/* Chart 3: New Users & Register */}
            <div className="glass-card p-5">
              <h3 className="font-semibold text-foreground text-sm mb-4">{t.chart3Title}</h3>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <YAxis tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="newAnd" name="New Android" fill="#22C55E" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="newIOS" name="New iOS" fill="#F97316" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="nregAnd" name="NReg Android" fill="#A3E635" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="nregIOS" name="NReg iOS" fill="#FB923C" fillOpacity={0.7} radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Chart 4: CPI / CPA Product */}
            <div className="glass-card p-5">
              <h3 className="font-semibold text-foreground text-sm mb-4">{t.chart4Title}</h3>
              <ResponsiveContainer width="100%" height={300}>
                <RLineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <YAxis tickFormatter={v => fmtShort(v)} tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <Tooltip formatter={(v: number) => fmt(v, 'currency')} />
                  <Legend />
                  <Line type="monotone" dataKey="cpiAnd" name="CPI Android" stroke="#22C55E" strokeWidth={2.5} dot={false} connectNulls={false} />
                  <Line type="monotone" dataKey="cpiIOS" name="CPI iOS" stroke="#F97316" strokeWidth={2.5} dot={false} connectNulls={false} />
                  <Line type="monotone" dataKey="cpaAnd" name="CPA Android" stroke="#86EFAC" strokeWidth={2} strokeDasharray="6 4" dot={false} connectNulls={false} />
                  <Line type="monotone" dataKey="cpaIOS" name="CPA iOS" stroke="#FDBA74" strokeWidth={2} strokeDasharray="6 4" dot={false} connectNulls={false} />
                </RLineChart>
              </ResponsiveContainer>
            </div>

            {/* Chart 5a: CTR Android */}
            <div className="glass-card p-5">
              <h3 className="font-semibold text-foreground text-sm mb-4">{t.chart5aTitle}</h3>
              <ResponsiveContainer width="100%" height={300}>
                <RLineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <YAxis tickFormatter={v => (v * 100).toFixed(1) + '%'} tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <Tooltip formatter={(v: number) => v != null ? (v * 100).toFixed(2) + '%' : '–'} />
                  <Legend />
                  <Line type="monotone" dataKey="ctrFBAnd" name="FB" stroke={PLATFORM_COLORS.FB} strokeWidth={2} dot={false} connectNulls={false} />
                  <Line type="monotone" dataKey="ctrTTAnd" name="TT" stroke={PLATFORM_COLORS.TT} strokeWidth={2} dot={false} connectNulls={false} />
                  <Line type="monotone" dataKey="ctrGGAnd" name="GG" stroke={PLATFORM_COLORS.GG} strokeWidth={2} dot={false} connectNulls={false} />
                </RLineChart>
              </ResponsiveContainer>
            </div>

            {/* Chart 5b: CTR iOS */}
            <div className="glass-card p-5">
              <h3 className="font-semibold text-foreground text-sm mb-4">{t.chart5bTitle}</h3>
              <ResponsiveContainer width="100%" height={300}>
                <RLineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <YAxis tickFormatter={v => (v * 100).toFixed(1) + '%'} tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <Tooltip formatter={(v: number) => v != null ? (v * 100).toFixed(2) + '%' : '–'} />
                  <Legend />
                  <Line type="monotone" dataKey="ctrFBIOS" name="FB" stroke={PLATFORM_COLORS.FB} strokeWidth={2} dot={false} connectNulls={false} />
                  <Line type="monotone" dataKey="ctrTTIOS" name="TT" stroke={PLATFORM_COLORS.TT} strokeWidth={2} dot={false} connectNulls={false} />
                  <Line type="monotone" dataKey="ctrGGIOS" name="GG" stroke={PLATFORM_COLORS.GG} strokeWidth={2} dot={false} connectNulls={false} />
                  <Line type="monotone" dataKey="ctrASA" name="ASA" stroke={PLATFORM_COLORS.ASA} strokeWidth={2} dot={false} connectNulls={false} />
                </RLineChart>
              </ResponsiveContainer>
            </div>

            {/* Chart 5c: CTR Combined (All OS) per Platform — NEW */}
            <div className="glass-card p-5">
              <h3 className="font-semibold text-foreground text-sm mb-4">{t.chart5cTitle}</h3>
              <ResponsiveContainer width="100%" height={300}>
                <RLineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <YAxis tickFormatter={v => (v * 100).toFixed(1) + '%'} tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <Tooltip formatter={(v: number) => v != null ? (v * 100).toFixed(2) + '%' : '–'} />
                  <Legend />
                  <Line type="monotone" dataKey="ctrFBAll" name="FB" stroke={PLATFORM_COLORS.FB} strokeWidth={2} dot={false} connectNulls={false} />
                  <Line type="monotone" dataKey="ctrTTAll" name="TT" stroke={PLATFORM_COLORS.TT} strokeWidth={2} dot={false} connectNulls={false} />
                  <Line type="monotone" dataKey="ctrGGAll" name="GG" stroke={PLATFORM_COLORS.GG} strokeWidth={2} dot={false} connectNulls={false} />
                  <Line type="monotone" dataKey="ctrASAAll" name="ASA" stroke={PLATFORM_COLORS.ASA} strokeWidth={2} dot={false} connectNulls={false} />
                </RLineChart>
              </ResponsiveContainer>
            </div>

            {/* Chart 6: Cost Android vs iOS */}
            <div className="glass-card p-5">
              <h3 className="font-semibold text-foreground text-sm mb-4">{t.chart6Title}</h3>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <YAxis tickFormatter={v => fmtShort(v)} tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <Tooltip formatter={(v: number) => fmt(v, 'currency')} />
                  <Legend />
                  <Bar dataKey="costAndroid" name="Android" fill="#22C55E" stackId="cost" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="costIOS" name="iOS" fill="#F97316" stackId="cost" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Chart 7: CPI Platform comparison */}
            <div className="glass-card p-5">
              <h3 className="font-semibold text-foreground text-sm mb-4">{t.chart7Title}</h3>
              <ResponsiveContainer width="100%" height={300}>
                <RLineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <YAxis tickFormatter={(v: number) => fmtShort(v)} tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <Tooltip formatter={(v: number) => fmt(v, 'currency')} />
                  <Legend />
                  <Line type="monotone" dataKey="cpiFB" name="FB" stroke={PLATFORM_COLORS.FB} strokeWidth={2} dot={false} connectNulls={false} />
                  <Line type="monotone" dataKey="cpiTT" name="TT" stroke={PLATFORM_COLORS.TT} strokeWidth={2} dot={false} connectNulls={false} />
                  <Line type="monotone" dataKey="cpiASA" name="ASA" stroke={PLATFORM_COLORS.ASA} strokeWidth={2} dot={false} connectNulls={false} />
                  <Line type="monotone" dataKey="cpiGG" name="GG" stroke={PLATFORM_COLORS.GG} strokeWidth={2} dot={false} connectNulls={false} />
                </RLineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-border py-4 mt-8">
        <div className="container text-center text-xs text-muted-foreground">
          {t.footer}
        </div>
      </footer>
    </div>
  );
}
