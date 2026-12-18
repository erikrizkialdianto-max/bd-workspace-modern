/* ===========================================================================
   i18n.js (D4) — kamus terjemahan dipindah ke src/i18n/*.json dan dimuat
   sebagai JSON module (import attributes). Bila browser tidak mendukungnya,
   aplikasi jatuh ke fetch() lalu ke kamus mini inline — tampilan tetap jalan.
   =========================================================================== */
let lang = 'id';
export function getLang(){ return lang; }
export function setLang(l){ lang = l; }

/* Kamus mini inline — dipakai hanya bila JSON module & fetch sama-sama gagal. */
const KAMUS_MINI = {
  id: { dashboard:'Dashboard', dashSub:'Dashboard omzet, produk baru, penagihan, dan toko baru per orang & area.', kunjungan:'Laporan Kunjungan', toko:'Toko Baru', tukang:'Database Tukang', scoreboard:'Scoreboard BD', kpi:'KPI CakraHR', produk:'Produk & Uji 90 Hari', saleskit:'Sales Kit', checklist:'Checklist SOP', monitor:'Monitor Kompetitor', panduan:'Panduan & Koneksi', simpan:'Simpan data', belum:'Belum ada data. Klik "Sync dari Google Sheet" atau tambahkan melalui form.' },
  en: { dashboard:'Dashboard', dashSub:'Overview of revenue, new products, collections, and new stores by person & area.', kunjungan:'Visit Reports', toko:'New Stores', tukang:'Technician DB', scoreboard:'BD Scoreboard', kpi:'CakraHR KPI', produk:'Product & 90-Day Trial', saleskit:'Sales Kit', checklist:'SOP Checklist', monitor:'Competitor Monitor', panduan:'Guide & Connection', simpan:'Save data', belum:'No data yet. Click "Sync from Google Sheet" or add via the form.' },
  zh: { dashboard:'仪表板', dashSub:'营业额、新产品、收款及按人员与区域划分的新店概览。', kunjungan:'拜访报告', toko:'新店登记', tukang:'技工数据库', scoreboard:'BD 绩效榜', kpi:'CakraHR KPI', produk:'产品与90天测试', saleskit:'销售工具包', checklist:'SOP 检查清单', monitor:'竞品监控', panduan:'指南与连接', simpan:'保存数据', belum:'暂无数据。点击“从表格同步”或通过表单添加。' }
};
let T = KAMUS_MINI;

/** Muat satu file kamus. Sintaks import-attributes ditulis di dalam string yang
    dikompilasi lewat JSON module, sisanya jatuh ke fetch(). */
async function muatKamus(rel){
  const url = new URL(rel, import.meta.url).href;
  try {
    let mod;
    try {
      mod = await import(url, { with: { type: 'json' } });
    } catch(eAttr){
      const r = await fetch(url);
      if(!r.ok) throw new Error("HTTP " + r.status);
      mod = await r.json();
    }
    return (mod && mod.default) ? mod.default : mod;
  } catch(e){
    console.warn('[i18n] gagal memuat kamus ' + rel + ':', e);
    return null;
  }
}

const [jId, jEn, jZh] = await Promise.all([
  muatKamus('./i18n/id.json'),
  muatKamus('./i18n/en.json'),
  muatKamus('./i18n/zh.json')
]);
if(jId && jEn && jZh){ T = { id: jId, en: jEn, zh: jZh }; }
else { console.warn('[i18n] JSON kamus tidak tersedia — memakai kamus mini inline'); }

export function tr(k){ return (T[lang] && T[lang][k]) || T.id[k] || k; }


export const EN_MAP = {
  'Dashboard':'Dashboard', 'Laporan Kunjungan':'Visit Reports', 'Toko Baru':'New Stores',
  'Database Tukang':'Technician DB', 'Scoreboard BD':'BD Scoreboard', 'Produk & Uji 90 Hari':'Product & 90-Day Trial',
  'Sales Kit':'Sales Kit', 'Checklist SOP':'SOP Checklist', 'Monitor Kompetitor':'Competitor Monitor',
  'Panduan & Koneksi':'Guide & Connection',
  'Sync dari Google Sheet':'Sync from Google Sheet', 'Kirim ke Sheet':'Push to Sheet',
  'Koneksi':'Connection', 'Export CSV':'Export CSV', 'Isi Contoh Data':'Load Sample Data',
  'Reset Lokal':'Reset Local', 'Sumber Data Google Sheets:':'Google Sheets Data Source:',
  'Buka Spreadsheet Utama':'Open Main Spreadsheet',
  'Omzet Penjualan':'Sales Revenue', 'Produk Baru (Pipeline)':'New Products (Pipeline)',
  'Penagihan':'Collections', 'Kebutuhan Kas':'Working Capital',
  'Toko Baru per Area':'New Stores by Area', 'Toko Baru per Orang (Sales)':'New Stores by Person (Sales)',
  'Status Produk Terkini':'Current Product Status', 'Produk':'Product', 'Tahap':'Stage', 'Keputusan':'Decision',
  'Tambah laporan kunjungan':'Add Visit Report', 'Riwayat kunjungan':'Visit History',
  'Sell-Out & Kunjungan Ulang':'Sell-Out & Repeat Visits', 'Perlu dorongan sell-out':'Needs Sell-Out Push',
  'Registrasi toko baru':'New Store Registration', 'Daftar toko':'Store List',
  'Database Tukang / Aplikator':'Technician / Applicator Database', 'Daftar tukang':'Technician List',
  'Scoreboard BD — 5 KPI Utama':'BD Scoreboard — 5 Key KPIs', 'Kinerja Tim Lapangan':'Field Team Performance',
  'Ringkasan per area':'Summary by Area', 'Kunjungan':'Visits', 'Omzet':'Revenue',
  'Alur Produk — 5 Tahap Wajib':'Product Flow — 5 Mandatory Stages',
  'Daftarkan calon produk':'Register Candidate Product', 'Daftar produk uji':'Trial Products List',
  'Detail Business Case & Rekomendasi Uji':'Business Case Details & Trial Recommendation',
  'Tracking Mingguan — Toko Baru → Order → Repeat':'Weekly Tracking — New Store → Order → Repeat',
  'Simpan Tracking Mingguan':'Save Weekly Tracking', 'Keputusan hari ke-90':'Day-90 Decision',
  'Catat keputusan':'Record Decision', 'Simpan data':'Save data', 'Hapus':'Delete', 'Aksi':'Action',
  'Sales Kit — Kartu Produk & Skrip Negosiasi':'Sales Kit — Product Cards & Negotiation Scripts',
  'Checklist SOP — 4 Gerbang Keputusan Produk':'SOP Checklist — 4 Product Decision Gates',
  'Gerbang 4 — Kalkulator Likuidasi Stok (Stop-Loss)':'Gate 4 — Stock Liquidation Calculator (Stop-Loss)',
  'Monitor Kompetitor — Harga & Promo Pesaing':'Competitor Monitor — Competitor Prices & Promos',
  'Panduan Penggunaan & Koneksi Google Sheets':'User Guide & Google Sheets Connection'
};

export const ZH_MAP = {
  'Dashboard':'仪表板', 'Laporan Kunjungan':'拜访报告', 'Toko Baru':'新店登记',
  'Database Tukang':'技工数据库', 'Scoreboard BD':'BD 绩效榜', 'Produk & Uji 90 Hari':'产品与90天测试',
  'Sales Kit':'销售工具包', 'Checklist SOP':'SOP 检查清单', 'Monitor Kompetitor':'竞品监控',
  'Panduan & Koneksi':'指南与连接',
  'Sync dari Google Sheet':'从表格同步', 'Kirim ke Sheet':'发送到表格',
  'Koneksi':'连接设置', 'Export CSV':'导出 CSV', 'Isi Contoh Data':'加载示例数据',
  'Reset Lokal':'重置本地', 'Sumber Data Google Sheets:':'Google 表格数据源：',
  'Buka Spreadsheet Utama':'打开主电子表格',
  'Omzet Penjualan':'销售额', 'Produk Baru (Pipeline)':'新产品储备',
  'Penagihan':'应收款', 'Kebutuhan Kas':'营运资金需求',
  'Toko Baru per Area':'按区域划分的新店', 'Toko Baru per Orang (Sales)':'按销售人员划分的新店',
  'Status Produk Terkini':'当前产品状态', 'Produk':'产品', 'Tahap':'阶段', 'Keputusan':'决策',
  'Tambah laporan kunjungan':'添加拜访报告', 'Riwayat kunjungan':'拜访记录',
  'Sell-Out & Kunjungan Ulang':'动销与回访', 'Perlu dorongan sell-out':'需要推动动销',
  'Registrasi toko baru':'新店登记', 'Daftar toko':'店铺列表',
  'Database Tukang / Aplikator':'技工 / 施工队数据库', 'Daftar tukang':'技工列表',
  'Scoreboard BD — 5 KPI Utama':'BD 绩效榜 — 5项核心KPI', 'Kinerja Tim Lapangan':'外勤团队业绩',
  'Ringkasan per area':'按区域汇总', 'Kunjungan':'拜访次数', 'Omzet':'营业额',
  'Alur Produk — 5 Tahap Wajib':'产品流程 — 5个必经阶段',
  'Daftarkan calon produk':'登记候选产品', 'Daftar produk uji':'测试产品列表',
  'Detail Business Case & Rekomendasi Uji':'商业测算详情与测试建议',
  'Tracking Mingguan — Toko Baru → Order → Repeat':'每周跟踪 — 新店 → 下单 → 复购',
  'Simpan Tracking Mingguan':'保存每周跟踪', 'Keputusan hari ke-90':'第90天决策',
  'Catat keputusan':'记录决策', 'Simpan data':'保存数据', 'Hapus':'删除', 'Aksi':'操作',
  'Sales Kit — Kartu Produk & Skrip Negosiasi':'销售工具包 — 产品卡与谈判话术',
  'Checklist SOP — 4 Gerbang Keputusan Produk':'SOP 检查清单 — 4道产品决策关口',
  'Gerbang 4 — Kalkulator Likuidasi Stok (Stop-Loss)':'关口 4 — 止损库存清仓计算器',
  'Monitor Kompetitor — Harga & Promo Pesaing':'竞品监控 — 竞争对手价格与促销',
  'Panduan Penggunaan & Koneksi Google Sheets':'使用指南与 Google 表格连接'
};

export function currentMap(){ return lang === 'en' ? EN_MAP : (lang === 'zh' ? ZH_MAP : null); }

export function staticNodes(){
  const arr = [];
  document.querySelectorAll('.nav a span:not(.ico)').forEach(el => arr.push(el));
  document.querySelectorAll('.top-actions .btn, .sheet-bar .btn, .sheet-bar span:first-child, .sheet-bar a').forEach(el => arr.push(el));
  return arr;
}
export function captureOriginals(){
  staticNodes().forEach(el => { if(el.dataset.orig === undefined) el.dataset.orig = el.textContent; });
}
export function applyStaticI18n(){
  const map = currentMap();
  staticNodes().forEach(el => {
    const orig = el.dataset.orig !== undefined ? el.dataset.orig : el.textContent;
    const trimmed = orig.trim();
    const cleanKey = trimmed.replace(/^[^A-Za-z0-9]+/, '');
    const translated = map ? (map[trimmed] || map[cleanKey] || '') : '';
    if(translated){
      const prefix = trimmed.slice(0, trimmed.length - cleanKey.length);
      el.textContent = (map[trimmed] ? translated : prefix + translated);
    } else {
      el.textContent = orig;
    }
  });
}

/** Terjemahkan teks.
    Key diurutkan sekali saat pertama kali dipanggil, lalu disimpan di cache
    agar tidak sorting ulang per-call (performa). */
let translateTextKeys = null;
export function translateText(text){
  const map = currentMap();
  if(!map) return text;
  if(translateTextKeys === null){
    translateTextKeys = Object.keys(map).sort((a, b) => b.length - a.length);
  }
  const keys = translateTextKeys;
  let out = text;
  for(const k of keys){ if(out.includes(k)) out = out.split(k).join(map[k]); }
  return out;
}

/** Terjemahkan teks hanya pada elemen yang punya data-i18n attribute.
    Elemen ini biasanya button, label, .nav span, dan elemen header —
    bukan sel-data tabel (td/th) yang berisi nama toko/catatan. */
export function applyViewI18n(root){
  if(!root || !currentMap()) return;
  const walker = document.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
  const nodes = [];
  while(walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach(n => {
    // Hanya terjemahkan jika elemen induk punya data-i18n
    const parent = n.parentElement;
    if(!parent || !parent.dataset.i18n) return;
    const t = translateText(n.data);
    if(t !== n.data) n.data = t;
  });
}