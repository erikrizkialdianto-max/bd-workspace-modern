/* ===========================================================================
   tests/utils.test.js — uji unit murni untuk util tanpa browser.
   Jalankan: npx vitest run tests/utils.test.js
   =========================================================================== */
import { describe, it, expect, beforeAll } from 'vitest';

let utils;

beforeAll(async () => {
  // utils.js hanya menyentuh document di dalam fungsi angkaDari(), tetapi
  // sediakan stub global agar aman bila ada kode yang dijalankan saat load.
  globalThis.window = globalThis.window || {};
  utils = await import('../src/utils.js');
});

describe('parseNum', () => {
  it('menerima number finite apa adanya', () => {
    expect(utils.parseNum(153.5)).toBe(153.5);
    expect(utils.parseNum(0)).toBe(0);
    expect(utils.parseNum(NaN)).toBe(0);
    expect(utils.parseNum(Infinity)).toBe(0);
  });
  it('kosong / bukan angka -> 0', () => {
    expect(utils.parseNum('')).toBe(0);
    expect(utils.parseNum(null)).toBe(0);
    expect(utils.parseNum(undefined)).toBe(0);
    expect(utils.parseNum('-')).toBe(0);
    expect(utils.parseNum('abc')).toBe(0);
  });
  it('format rupiah id-ID', () => {
    expect(utils.parseNum('Rp 10.644.000')).toBe(10644000);
    expect(utils.parseNum('24.500.000,50')).toBe(24500000.5);
    expect(utils.parseNum('350.000')).toBe(350000);
    expect(utils.parseNum('1.234.567')).toBe(1234567);
  });
  it('titik tunggal = desimal bila bukan pemisah ribuan', () => {
    expect(utils.parseNum('153.5')).toBe(153.5);
    expect(utils.parseNum('50%')).toBe(50);
    expect(utils.parseNum('-24.500.000')).toBe(-24500000);
  });
});

describe('normalizeWA', () => {
  it('membawa semua nomor ke format 62…', () => {
    expect(utils.normalizeWA('0812-3456-7890')).toBe('6281234567890');
    expect(utils.normalizeWA('+62 812 3456 7890')).toBe('6281234567890');
    expect(utils.normalizeWA('6281234567890')).toBe('6281234567890');
    expect(utils.normalizeWA('62081234567890')).toBe('6281234567890');
    expect(utils.normalizeWA('81234567890')).toBe('6281234567890');
    expect(utils.normalizeWA('(0812) 3456.7890')).toBe('6281234567890');
  });
  it('kosong -> kosong', () => {
    expect(utils.normalizeWA('')).toBe('');
    expect(utils.normalizeWA(null)).toBe('');
  });
});

describe('normalizeDateStr', () => {
  it('ISO dipertahankan', () => {
    expect(utils.normalizeDateStr('2026-12-02')).toBe('2026-12-02');
    expect(utils.normalizeDateStr('2026-12-02T10:00:00')).toBe('2026-12-02');
  });
  it('dd/mm/yyyy dikonversi ke ISO', () => {
    expect(utils.normalizeDateStr('2/12/2026')).toBe('2026-12-02');
    expect(utils.normalizeDateStr('02/03/2026')).toBe('2026-03-02');
  });
  it('kosong -> hari ini, teks bebas dipertahankan', () => {
    const today = new Date().toISOString().slice(0, 10);
    expect(utils.normalizeDateStr('')).toBe(today);
    expect(utils.normalizeDateStr('besok')).toBe('besok');
  });
});

describe('hitungKas / hitungBEP / hitungSelisihTOP', () => {
  it('hitungKas = modal*stok + biaya', () => {
    expect(utils.hitungKas(1000, 5, 500)).toBe(5500);
    expect(utils.hitungKas('', '', '')).toBe(0);
  });
  it('hitungBEP dibulatkan ke atas, tanpa margin -> 0', () => {
    expect(utils.hitungBEP(110000, 100000, 250000)).toBe(25);
    expect(utils.hitungBEP(100000, 100000, 250000)).toBe(0);
    expect(utils.hitungBEP(110000, 100000, 200000)).toBe(20);
  });
  it('hitungSelisihTOP = toko - supplier', () => {
    expect(utils.hitungSelisihTOP(45, 30)).toBe(15);
    expect(utils.hitungSelisihTOP('60', '45')).toBe(15);
  });
});

describe('esc', () => {
  it('men-escape karakter HTML', () => {
    expect(utils.esc('<b>&"\'</b>')).toBe('&lt;b&gt;&amp;&quot;&#39;&lt;/b&gt;');
  });
  it('null/undefined -> string kosong', () => {
    expect(utils.esc(null)).toBe('');
    expect(utils.esc(undefined)).toBe('');
    expect(utils.esc(123)).toBe('123');
  });
});

describe('gabungBaris', () => {
  it('menggabung baris dengan ID sama (baris baru menang)', () => {
    const hasil = utils.gabungBaris(
      [{ ID: 'A', v: 1 }, { ID: 'B', v: 2 }],
      [{ ID: 'A', v: 9, extra: 'x' }]
    );
    expect(hasil).toHaveLength(2);
    const a = hasil.find(r => r.ID === 'A');
    expect(a.v).toBe(9);
    expect(a.extra).toBe('x');
  });
  it('baris tanpa ID ditambahkan apa adanya', () => {
    const hasil = utils.gabungBaris([{ ID: 'A' }], [{ tanpa: 'id' }, { tanpa: 'id2' }]);
    expect(hasil).toHaveLength(3);
  });
  it('argumen kosong aman', () => {
    expect(utils.gabungBaris(undefined, null)).toEqual([]);
    expect(utils.gabungBaris([], [{ ID: 'Z' }])).toHaveLength(1);
  });
  it('mengenali kunci alternatif ID_Produk / ID_Gerbang / ID_Monitor', () => {
    expect(utils.gabungBaris([{ ID_Produk: 'P1', a: 1 }], [{ ID_Produk: 'P1', a: 2 }]))
      .toEqual([{ ID_Produk: 'P1', a: 2 }]);
    expect(utils.gabungBaris([{ ID_Monitor: 'M1' }], [{ ID_Monitor: 'M1', baru: true }]))
      .toHaveLength(1);
  });
});

/* ---------------------------------------------------------------------------
   parseVoiceText (README "Pengujian": kalimat dengan & tanpa nama toko,
   area, dan sisa stok) — logika murni, dipisah dari DOM di main.js.
   ------------------------------------------------------------------------- */
describe('parseVoiceText', () => {
  const opsi = { produk: [{ nama: 'PVC board' }], daftarArea: ['Surabaya', 'Malang', 'Kediri'] };

  it('lengkap: toko + area + sisa stok + repeat order', () => {
    const h = utils.parseVoiceText('Kunjungan ke toko Maju Jaya di Malang, sisa stok rak tinggal 12, repeat order', opsi);
    expect(h.toko).toBe('Toko Maju Jaya');
    expect(h.area).toBe('Malang');
    expect(h.sisa).toBe(12);
    expect(h.status).toBe('Repeat Order');
    expect(h.statusKunjungan).toBe('Cek Stok Rak & Repeat Order');
    expect(h.catatan).toContain('Maju Jaya');
  });

  it('tanpa toko/area/sisa -> status Prospek, tanpa field opsional', () => {
    const h = utils.parseVoiceText('baru saja menelepon dan belum ada kabar', opsi);
    expect(h.toko).toBeUndefined();
    expect(h.area).toBeUndefined();
    expect(h.sisa).toBeUndefined();
    expect(h.status).toBe('Prospek');
    expect(h.statusKunjungan).toBeUndefined();
  });

  it('mengenali area dari daftar Config dan produk dari DB', () => {
    const h = utils.parseVoiceText('sisa stok tinggal 3 di Kediri untuk PVC board', opsi);
    expect(h.area).toBe('Kediri');
    expect(h.produk).toBe('PVC board');
    expect(h.sisa).toBe(3);
  });

  it('order pertama vs restock', () => {
    expect(utils.parseVoiceText('closing deal di Surabaya', opsi).status).toBe('Order Pertama');
    expect(utils.parseVoiceText('restock toko UD Barokah', opsi).status).toBe('Repeat Order');
  });

  it('area di luar daftar Config diabaikan, teks kosong -> null', () => {
    expect(utils.parseVoiceText('kunjungan di Denpasar', opsi).area).toBeUndefined();
    expect(utils.parseVoiceText('', opsi)).toBeNull();
    expect(utils.parseVoiceText('   ', opsi)).toBeNull();
    expect(utils.parseVoiceText(null, opsi)).toBeNull();
  });
});

/* ---------------------------------------------------------------------------
   parseGvizJson ada di api.js (modul yang menyentuh window/localStorage saat
   load), jadi diimpor secara dinamis setelah global stub dipasang.
   ------------------------------------------------------------------------- */
describe('parseGvizJson (api.js)', () => {
  let parseGvizJson;

  beforeAll(async () => {
    globalThis.window = globalThis.window || { BD_CONFIG: {} };
    const store = new Map();
    globalThis.localStorage = {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k)
    };
    globalThis.document = globalThis.document || { getElementById: () => null };
    ({ parseGvizJson } = await import('../src/api.js'));
  });

  const bungkus = tabel => '/*O_o*/\nGoogle.visualization.Query.setResponse(' + JSON.stringify({ table: tabel }) + ');';

  it('membaca label kolom & baris dari respons gviz', () => {
    const r = parseGvizJson(bungkus({
      cols: [{ label: 'ID' }, { label: 'Nama' }],
      rows: [{ c: [{ v: 'V1' }, { v: 'Toko A' }] }, { c: [{ v: 'V2' }, { v: 'Toko B' }] }]
    }));
    expect(r.cols).toEqual(['ID', 'Nama']);
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0].ID).toBe('V1');
    expect(r.rows[1].Nama).toBe('Toko B');
  });

  it('label kosong -> baris pertama dianggap header', () => {
    const r = parseGvizJson(bungkus({
      cols: [{ label: '', id: 'A' }, { label: '', id: 'B' }],
      rows: [
        { c: [{ v: 'ID_Produk' }, { v: 'Kartu_Produk' }] },
        { c: [{ v: 'PRD-1' }, { v: 'Kartu X' }] }
      ]
    }));
    expect(r.cols).toEqual(['ID_Produk', 'Kartu_Produk']);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].ID_Produk).toBe('PRD-1');
  });

  it('sel format (f) diprioritaskan & sel kosong aman', () => {
    const r = parseGvizJson(bungkus({
      cols: [{ label: 'A' }, { label: 'B' }, { label: 'C' }],
      rows: [{ c: [{ v: 1, f: 'Rp 1.000' }, null, { v: 'x' }] }]
    }));
    expect(r.rows[0].A).toBe('Rp 1.000');
    expect(r.rows[0].B).toBe('');
    expect(r.rows[0].C).toBe('x');
  });

  it('teks bukan respons gviz -> null', () => {
    expect(parseGvizJson('ERROR: tidak dikenal')).toBeNull();
    expect(parseGvizJson('')).toBeNull();
  });
});
