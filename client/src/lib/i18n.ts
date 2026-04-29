/**
 * FoxScore UA Dashboard — Internationalization
 * Supports: Vietnamese (vi) and Simplified Chinese (zh)
 * 
 * RULES:
 * - English abbreviations (CPI, CPA, CVR, CTR, CPC, CPM, DAU, RU, NReg, etc.) are NEVER translated
 * - Only descriptive text, labels, and section headers are translated
 * - Layout and structure remain identical across languages
 */

export type Locale = 'vi' | 'zh';

export interface I18nStrings {
  // Header
  marketingDashboard: string;
  
  // Tabs
  tabDashboard: string;
  tabDataInput: string;
  tabPlatformDetail: string;
  tabCharts: string;
  
  // Period selector
  reportPeriod: string;
  week: string;
  month: string;
  custom: string;
  refDate: string;
  
  // KPI labels
  totalCost: string;
  
  // Overview table
  overviewTitle: string;
  indicator: string;
  total: string;
  costSection: string;
  shareSection: string;
  productMetrics: string;
  engagement: string;
  newUsersLabel: string;
  nregLabel: string;
  dauLabel: string;
  ruDailyLabel: string;
  
  // Compare table
  compareTitle: string;
  
  // Platform breakdown
  platformBreakdown: string;
  cost: string;
  share: string;
  
  // Data Input
  manualInput: string;
  uploadCSV: string;
  date: string;
  saveData: string;
  dataSaved: string;
  dragDropCSV: string;
  supportedFormats: string;
  selectCSV: string;
  imported: string;
  rows: string;
  success: string;
  
  // Platform detail
  dailyDetail: string;
  iOSOnly: string;
  day: string;
  frequency: string;
  
  // Platform detail extras
  backendData: string;
  platformMonthFilter: string;
  allData: string;
  
  // Charts
  selectMonth: string;
  chart1Title: string;
  chart2Title: string;
  chart3Title: string;
  chart4Title: string;
  chart5aTitle: string;
  chart5bTitle: string;
  chart5cTitle: string;
  chart6Title: string;
  chart7Title: string;
  
  // Misc
  resetConfirm: string;
  resetData: string;
  footer: string;
}

const vi: I18nStrings = {
  marketingDashboard: 'Marketing Dashboard',
  tabDashboard: 'Dashboard',
  tabDataInput: 'Data Input',
  tabPlatformDetail: 'Chi tiết Platform',
  tabCharts: 'Charts theo tháng',
  reportPeriod: 'Kỳ báo cáo:',
  week: 'Tuần',
  month: 'Tháng',
  custom: 'Tuỳ chọn',
  refDate: 'Ngày tham chiếu:',
  totalCost: 'Tổng chi phí',
  overviewTitle: 'TỔNG QUAN KỲ — Android / iOS / Tổng',
  indicator: 'Chỉ số',
  total: 'Tổng',
  costSection: 'Chi phí / Cost',
  shareSection: 'Tỷ trọng',
  productMetrics: 'Product Metrics',
  engagement: 'Engagement',
  newUsersLabel: 'New Users (Người dùng mới)',
  nregLabel: 'NReg (Đăng ký)',
  dauLabel: 'DAU (tổng kỳ)',
  ruDailyLabel: 'RU Daily (tổng kỳ)',
  compareTitle: 'SO SÁNH P vs P-1',
  platformBreakdown: 'Phân bổ chi phí theo Platform',
  cost: 'Chi phí',
  share: 'Tỷ trọng',
  manualInput: 'Nhập thủ công',
  uploadCSV: 'Upload CSV',
  date: 'Ngày:',
  saveData: 'Lưu dữ liệu',
  dataSaved: 'Đã lưu thành công!',
  dragDropCSV: 'Kéo thả file CSV hoặc click để chọn',
  supportedFormats: 'Hỗ trợ: FB, TT, ASA, GG, Backend (auto-detect)',
  selectCSV: 'Chọn file CSV',
  imported: 'Đã import',
  rows: 'dòng',
  success: 'thành công!',
  dailyDetail: 'Chi tiết theo ngày',
  iOSOnly: '(iOS only)',
  day: 'Ngày',
  frequency: 'Tần suất',
  backendData: 'Backend Data',
  platformMonthFilter: 'Hiển thị tháng:',
  allData: 'Tất cả',
  selectMonth: 'Chọn tháng:',
  chart1Title: '1. Tỷ lệ chi phí 4 Platforms',
  chart2Title: '2. CVR (New→Reg) Android vs iOS',
  chart3Title: '3. New Users & Register — Android vs iOS',
  chart4Title: '4. CPI / CPA Product — Android vs iOS',
  chart5aTitle: '5a. CTR Android theo Platform',
  chart5bTitle: '5b. CTR iOS theo Platform',
  chart5cTitle: '5c. CTR chung theo Platform',
  chart6Title: '6. Chi phí Android vs iOS theo ngày',
  chart7Title: '7. CPI theo Platform (chi phí / install)',
  resetConfirm: 'Reset toàn bộ data về mặc định?',
  resetData: 'Reset data',
  footer: 'FoxScore UA Marketing Dashboard · Thuong Phan (Donny) · Data: 01/03/2026 → 26/04/2026',
};

const zh: I18nStrings = {
  marketingDashboard: 'Marketing Dashboard',
  tabDashboard: 'Dashboard',
  tabDataInput: '数据录入',
  tabPlatformDetail: 'Platform 详情',
  tabCharts: '月度图表',
  reportPeriod: '报告周期：',
  week: '周',
  month: '月',
  custom: '自定义',
  refDate: '参考日期：',
  totalCost: '总费用',
  overviewTitle: '周期总览 — Android / iOS / 合计',
  indicator: '指标',
  total: '合计',
  costSection: '费用 / Cost',
  shareSection: '占比',
  productMetrics: 'Product Metrics',
  engagement: 'Engagement',
  newUsersLabel: 'New Users（新增用户）',
  nregLabel: 'NReg（注册数）',
  dauLabel: 'DAU（周期合计）',
  ruDailyLabel: 'RU Daily（周期合计）',
  compareTitle: 'P 与 P-1 对比',
  platformBreakdown: '各 Platform 费用分配',
  cost: '费用',
  share: '占比',
  manualInput: '手动录入',
  uploadCSV: 'Upload CSV',
  date: '日期：',
  saveData: '保存数据',
  dataSaved: '保存成功！',
  dragDropCSV: '拖放 CSV 文件或点击选择',
  supportedFormats: '支持：FB、TT、ASA、GG、Backend（自动识别）',
  selectCSV: '选择 CSV 文件',
  imported: '已导入',
  rows: '行',
  success: '成功！',
  dailyDetail: '按日详情',
  iOSOnly: '(iOS only)',
  day: '日期',
  frequency: '频次',
  backendData: 'Backend Data',
  platformMonthFilter: '显示月份：',
  allData: '全部',
  selectMonth: '选择月份：',
  chart1Title: '1. 四大 Platform 费用占比',
  chart2Title: '2. CVR (New→Reg) Android vs iOS',
  chart3Title: '3. New Users & Register — Android vs iOS',
  chart4Title: '4. CPI / CPA Product — Android vs iOS',
  chart5aTitle: '5a. CTR Android 各 Platform',
  chart5bTitle: '5b. CTR iOS 各 Platform',
  chart5cTitle: '5c. CTR 各 Platform 综合',
  chart6Title: '6. Android vs iOS 每日费用',
  chart7Title: '7. CPI 各 Platform（费用 / install）',
  resetConfirm: '确认将所有数据重置为默认值？',
  resetData: '重置数据',
  footer: 'FoxScore UA Marketing Dashboard · Thuong Phan (Donny) · Data: 01/03/2026 → 26/04/2026',
};

const locales: Record<Locale, I18nStrings> = { vi, zh };

export function getStrings(locale: Locale): I18nStrings {
  return locales[locale];
}

export const LOCALE_LABELS: Record<Locale, string> = {
  vi: 'VI',
  zh: '中文',
};
