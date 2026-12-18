/**
 * BD Workspace → Google Sheet / AppSheet bridge
 * VERSI 2 — kredensial di Script Properties + UPSERT by ID + tabel Prospek.
 *
 * PENTING: sebelum deploy, isi Script Properties di Project Settings:
 *   ILG_APP_ID      = <AppSheet AppId>
 *   ILG_ACCESS_KEY  = <Application access key>
 *   ILG_SHEET_ID    = <Google Sheet ID>
 * Atau jalankan setupCredentials(appId, accessKey, sheetId) sekali dari editor.
 */
var CONFIG = {
  // Tidak ada kredensial di source code. Diambil dari Script Properties.
  APP_ID: '',
  ACCESS_KEY: '',
  SHEET_ID: '',

  SHEET_NAMES: {
    visits: 'Visits', toko: 'Toko', tukang: 'Tukang', produk: 'Produk', prospek: 'Prospek',
    saleskit: 'SalesKit', checklist_sop: 'Checklist_SOP', monitor_kompetitor: 'Monitor_Kompetitor'
  },
  SCHEMA: {
    Visits: ['ID','Tanggal','Sales','Area','Toko','Status','Produk','Respon','Omzet','Catatan','Foto',
      'Status_Kunjungan','Sisa_Stok_Rak','ID_Tukang_Referensi','Dibayar','UpdatedAt'],
    Prospek: ['ID','Waktu','NamaToko','PIC','Area','WhatsApp','Produk','Catatan','Status','UpdatedAt'],
    Toko: ['ID','Tanggal','Nama','Area','PIC','Jenis','Skala','KontakWA','UpdatedAt'],
    Tukang: ['ID','Nama','Area','Keahlian','TokoLangganan','Telepon','UpdatedAt'],
    Produk: ['ID','Nama','Tanggal','Modal','Margin','HargaToko','TargetToko','Stok','StopRule','Status','TokoOrder','OrderUlang','Keputusan','Alasan','Area','HET','Kas','Prospek','Retur','Evaluasi',
      'TOP_Supplier_Hari','TOP_Toko_Hari','Biaya_Operasional_Uji','Kebutuhan_Kas_Total','BEP_Unit_Uji','Selisih_TOP','UpdatedAt'],
    SalesKit: ['ID_Produk','Kartu_Produk','Keunggulan_Pesaing','Jawaban_Keberatan','Poin_Briefing_Sales','UpdatedAt'],
    Checklist_SOP: ['ID_Gerbang','Gerbang','Kriteria_Wajib_Lulus','Output_Dokumen','PIC','UpdatedAt'],
    Monitor_Kompetitor: ['ID_Monitor','Tanggal','Area','Produk_ILG','Merek_Kompetitor','Harga_&_Promo_Pesaing','UpdatedAt'],
    // C1: daftar sales/area dipindah ke Sheet supaya sales baru langsung muncul di Scoreboard
    Config: ['ID','Tipe','Nilai','Keterangan'],
    KPI_CakraHR: ['ID','Periode','NIK','Nama','Hari_Kerja_Hadir','Hari_Dinas_Luar','Total_Menit_Terlambat','Rata_Rata_KPI_Harian','Skor_KPI_Final','Status_Approval','Sumber','UpdatedAt']
  },
  TIMEZONE: 'Asia/Jakarta'
};
var API_BASE = 'https://api.appsheet.com/api/v2/apps/';

/* ============================================================
   KONFIGURASI AMAN
   ============================================================ */
function cfg() {
  var p = PropertiesService.getScriptProperties();
  return {
    APP_ID: p.getProperty('ILG_APP_ID') || CONFIG.APP_ID,
    ACCESS_KEY: p.getProperty('ILG_ACCESS_KEY') || CONFIG.ACCESS_KEY,
    SHEET_ID: p.getProperty('ILG_SHEET_ID') || CONFIG.SHEET_ID
  };
}
/**
 * A1: token rahasia untuk doPost. Diset lewat Script Properties (ILG_API_TOKEN).
 * Selama properti ini KOSONG, pemeriksaan dilewati (deployment lama tetap jalan).
 * Jalankan setupToken('KUNCI-ANDA') sekali dari editor Apps Script.
 */
function getToken() {
  return String(PropertiesService.getScriptProperties().getProperty('ILG_API_TOKEN') || '').trim();
}
function setupToken(kunci) {
  // Tidak ada token bawaan di source. Wajib diberi kunci acak yang panjang.
  var k = String(kunci == null ? '' : kunci).trim();
  if (k.length < 16) {
    throw new Error('Token wajib diisi, minimal 16 karakter acak. Contoh: setupToken("<kunci-acak-panjang>")');
  }
  PropertiesService.getScriptProperties().setProperty('ILG_API_TOKEN', k);
  return 'Token tersimpan: ILG_API_TOKEN. Frontend/server wajib mengirim field "token" yang sama.';
}
function cekToken(payload, e) {
  var kunci = getToken();
  if (!kunci) {
    // Token belum diset di Script Properties -> tolak semua request (tidak ada fallback kosong)
    return false;
  }
  var dikirim = payload && payload.token != null ? String(payload.token) : '';
  if (!dikirim && e && e.parameter && e.parameter.token) dikirim = String(e.parameter.token);
  return dikirim === kunci;
}

function requireSheetId() {
  // Sheet ID HANYA dari Script Properties. Tidak menerima dari payload/query
  // (mencegah orang lain mengarahkan backend ke spreadsheet mereka).
  var id = String(cfg().SHEET_ID || '').trim();
  if (!id || id.indexOf('GANTI_') === 0) {
    throw new Error('ILG_SHEET_ID belum diset. Isi lewat Project Settings > Script Properties.');
  }
  return id;
}
/** Jalankan sekali dari editor Apps Script untuk menyimpan kredensial. */
function setupCredentials(appId, accessKey, sheetId) {
  PropertiesService.getScriptProperties().setProperties({
    ILG_APP_ID: appId || '',
    ILG_ACCESS_KEY: accessKey || '',
    ILG_SHEET_ID: sheetId || ''
  });
  return 'Script Properties tersimpan: ILG_APP_ID, ILG_ACCESS_KEY, ILG_SHEET_ID';
}

/* ============================================================
   WEB APP ENDPOINT (JSONP + CORS)
   ============================================================ */
function doGet(e) {
  // Token WAJIB untuk semua akses GET, termasuk JSONP ?data=1.
  // Tidak ada lagi pembacaan publik tanpa token.
  var prm = (e && e.parameter) || {};
  if (!cekToken(prm, e)) {
    return jsonOutput({ ok: false, error: 'Token tidak valid' });
  }
  // JSONP: ?data=1&token=...&cb=namaFungsi -> bisa dibaca browser lintas origin (tanpa CORS).
  if (prm.data === '1') {
    var cb = String(prm.cb || 'ILGonData');
    if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(cb)) cb = 'ILGonData';
    var result = { ok: true, time: new Date().toISOString(), tables: {} };
    var ss = SpreadsheetApp.openById(requireSheetId());
    Object.keys(CONFIG.SCHEMA).forEach(function (table) {
      var headers = CONFIG.SCHEMA[table];
      var sh = ss.getSheetByName(table), rows = [];
      if (sh) {
        var last = sh.getLastRow();
        if (last > 1) {
          var values = sh.getRange(2, 1, last - 1, headers.length).getValues();
          rows = values.map(function (v) {
            var o = {};
            headers.forEach(function (h, i) { o[h] = v[i] === undefined ? '' : v[i]; });
            return o;
          }).filter(function (o) { return String(o[headers[0]] || '').trim() !== ''; });
        }
      }
      result.tables[table] = rows;
    });
    return ContentService.createTextOutput(cb + '(' + JSON.stringify(result) + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  // Status minimal — tidak membocorkan nama tabel / status kredensial.
  return jsonOutput({ ok: true, service: 'BD Workspace bridge', time: new Date().toISOString() });
}

/** Default response for POST and other requests */
function doPost(e) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    return jsonOutput({ ok: false, error: 'Server sedang sibuk, coba kirim lagi beberapa saat' });
  }
  try {
    var hasil = doPostBody(e);
    try { rapikanTabel(); } catch (err) {}
    return hasil;
  } catch (err) {
    return jsonOutput({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================
   POST BODY HANDLER
   ============================================================ */
function doPostBody(e) {
    if (!e || !e.postData || !e.postData.contents) return jsonOutput({ ok: false, error: 'Empty body' });
    var p = JSON.parse(e.postData.contents);

    // Sheet ID TIDAK diambil dari payload: sumber tunggal Script Properties.
    // (mencegah request mengarahkan backend ke spreadsheet lain)

    // A1: tolak request tanpa token yang benar (bila token sudah diset).
    if (!cekToken(p, e)) {
      return jsonOutput({ ok: false, error: 'Token tidak valid. Isi field token sesuai ILG_API_TOKEN di Script Properties.' });
    }

    // clear hanya izinkan dari editor Apps Script, bukan via POST dari frontend
    if (p.action === 'clear') {
      return jsonOutput({ ok: false, error: 'Aksi clear hany dapat diakses dari editor Apps Script.' });
    }

    // D2: hapus baris berdasarkan table + IDs
    if (p.mode === 'delete' || p.action === 'delete') {
      var tableDel = p.table;
      if (!CONFIG.SCHEMA[tableDel]) return jsonOutput({ ok: false, error: 'Unknown table: ' + tableDel });
      var ids = Array.isArray(p.ids) ? p.ids : (Array.isArray(p.rows) ? p.rows.map(function (r) {
        return r && (r.ID || r.ID_Produk || r.ID_Monitor || r.ID_Gerbang);
      }) : []);
      var nDeleted = deleteRows(tableDel, ids);
      return jsonOutput({ ok: true, table: tableDel, deleted: nDeleted, mode: 'delete' });
    }

    var table = p.table, rows = p.rows;
    if (!CONFIG.SCHEMA[table]) return jsonOutput({ ok: false, error: 'Unknown table: ' + table });
    if (!Array.isArray(rows) || rows.length === 0) return jsonOutput({ ok: false, error: 'Rows empty' });
    if (table === 'Produk') rows = enrichProdukRows(rows);

    var result = upsertRows(table, rows);
    return jsonOutput({ ok: true, table: table, written: result.added + result.updated,
                        added: result.added, updated: result.updated });
}

/* ============================================================
   SHEET HELPERS — UPSERT berdasarkan kolom ID
   ============================================================ */
function getSpreadsheet() {
  return SpreadsheetApp.openById(requireSheetId());
}
function ensureSheet(name, forceHeader) {
  var ss = getSpreadsheet(), sh = ss.getSheetByName(name), headers = CONFIG.SCHEMA[name];
  if (!sh) {
    sh = ss.insertSheet(name);
    if (sh.getMaxColumns() < headers.length) sh.insertColumnsAfter(sh.getMaxColumns(), headers.length - sh.getMaxColumns());
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#184274').setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
    return sh;
  }
  if (sh.getMaxColumns() < headers.length) sh.insertColumnsAfter(sh.getMaxColumns(), headers.length - sh.getMaxColumns());
  var ex = sh.getRange(1, 1, 1, headers.length).getValues()[0];
  var sama = ex.every(function (h, i) { return String(h).trim() === headers[i]; });
  if (forceHeader || !sama) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#184274').setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** Normalisasi WA Indonesia: 08xx / +62 / 6208xx -> 628xx */
function formatPhoneWA(value) {
  var s = String(value == null ? '' : value).replace(/[^0-9]/g, '');
  if (!s) return '';
  if (s.indexOf('0') === 0) s = '62' + s.slice(1);
  else if (s.indexOf('620') === 0) s = '62' + s.slice(3);
  else if (s.indexOf('62') !== 0) s = '62' + s;
  return s;
}

/** Upload foto Base64 ke Google Drive -> formula =IMAGE(url) untuk Sheet/AppSheet. */
function simpanFotoKeDrive(base64, id) {
  try {
    var m = String(base64).match(/^data:image\/([a-zA-Z0-9]+);base64,([\s\S]+)$/);
    if (!m) return '';
    var mime = 'image/' + m[1].toLowerCase();
    var blob = Utilities.newBlob(Utilities.base64Decode(m[2]), mime,
      'Foto-' + String(id || 'VIS').replace(/[^A-Za-z0-9_-]/g, '') + '-' + Date.now() + '.' + m[1].toLowerCase());
    var folder = DriveApp.getRootFolder();
    var folderId = PropertiesService.getScriptProperties().getProperty('ILG_DRIVE_FOLDER_ID');
    if (folderId) { try { folder = DriveApp.getFolderById(folderId); } catch (e) {} }
    var file = folder.createFile(blob);
    try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
    var url = 'https://lh3.googleusercontent.com/d/' + file.getId();
    return '=IMAGE("' + url + '")';
  } catch (err) {
    return '[GAGAL FOTO: ' + String(err).slice(0,90) + ']';
  }
}
function testFotoDrive() {
  var img='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=';
  var hasil=simpanFotoKeDrive(img,'TEST-FOTO');
  Logger.log(hasil);
  return hasil;
}
function blobFotoDariBase64(base64) {
  try {
    var m = String(base64).match(/^data:image\/([a-zA-Z0-9]+);base64,([\s\S]+)$/);
    if (!m) return null;
    var mime = 'image/' + m[1].toLowerCase();
    return Utilities.newBlob(Utilities.base64Decode(m[2]), mime,
      'Foto-' + Date.now() + '.' + m[1].toLowerCase());
  } catch (err) { return null; }
}
function normalisasiFotoLama(nilai, formulaLama) {
  var s = String(nilai || '');
  if (s.indexOf('data:image') === 0 || s.indexOf('=IMAGE(') === 0) return s;
  var m = s.match(/[?&]id=([A-Za-z0-9_-]+)/) || String(formulaLama || '').match(/[?&]id=([A-Za-z0-9_-]+)/);
  if (!m) return s;
  var base = '';
  try { base = ScriptApp.getService().getUrl(); } catch (e) {}
  if (!base || base.indexOf('/exec') < 0) return s;
  return '=IMAGE("' + base + '?foto=' + m[1] + '")';
}
function nilaiFotoRusak(v) {
  if (v && typeof v === 'object') return true;
  var s = String(v || '');
  return s === '[object Object]' || s.indexOf('valueType') >= 0;
}
function adaFotoTersimpan(v) {
  var s = String(v || '');
  return s.indexOf('=IMAGE(') === 0 || s.indexOf('http') === 0;
}

/**
 * Update baris yang ID-nya sudah ada, append yang baru.
 * Menghindari duplikat bila "Kirim ke AppSheet" ditekan berulang kali.
 */
function upsertRows(name, rows) {
  var sh = ensureSheet(name), headers = CONFIG.SCHEMA[name];
  var last = sh.getLastRow(), existing = {}, existingFoto = {};
  var fotoCol = headers.indexOf('Foto') + 1;
  if (last > 1) {
    var ids = sh.getRange(2, 1, last - 1, 1).getValues();
    var fotos = fotoCol ? sh.getRange(2, fotoCol, last - 1, 1).getValues() : [];
    ids.forEach(function (v, i) {
      if (v[0] !== '') {
        existing[String(v[0])] = i + 2;
        existingFoto[String(v[0])] = fotos[i] ? fotos[i][0] : '';
      }
    });
  }
  var updates = [], additions = [], fotoBlobs = [], terlewat = 0;
  var idxUpd = headers.indexOf('UpdatedAt');
  var existingUpd = {};
  if (idxUpd >= 0 && last > 1) {
    var upds = sh.getRange(2, idxUpd + 1, last - 1, 1).getValues();
    ids.forEach(function (v, i) {
      if (v[0] !== '') existingUpd[String(v[0])] = upds[i] ? upds[i][0] : '';
    });
  }
  rows.forEach(function (r) {
    // Salinan baris agar objek asli tidak dimodifikasi, lalu normailsasi nomor WA.
    var row = {};
    Object.keys(r).forEach(function (k) { row[k] = r[k]; });
    // B6: stempel waktu + konflik sederhana (baris paling baru menang)
    if (idxUpd >= 0) {
      var dikirim = row.UpdatedAt ? String(row.UpdatedAt) : '';
      var kunciBaris = headers[0];
      var tersimpan = existingUpd[String(row[kunciBaris] != null ? row[kunciBaris] : '')] || '';
      if (dikirim && tersimpan) {
        var a = Date.parse(dikirim), b = Date.parse(tersimpan);
        if (isFinite(a) && isFinite(b) && a < b) { terlewat++; return; } // Sheet lebih baru -> jangan ditimpa
      }
      if (!dikirim) row.UpdatedAt = new Date().toISOString();
    }
    ['WhatsApp', 'KontakWA', 'Telepon'].forEach(function (field) {
      if (row[field] !== undefined && row[field] !== null && row[field] !== '') {
        row[field] = formatPhoneWA(row[field]);
      }
    });
    var skipFoto = false;
    if (name === 'Visits' && nilaiFotoRusak(row.Foto)) { skipFoto = true; row.Foto = ''; }
    if (name === 'Visits' && row.Foto && String(row.Foto).indexOf('data:image') === 0) {
      var blob = blobFotoDariBase64(row.Foto);
      if (blob) fotoBlobs.push({ id: String(row.ID || ''), blob: blob });
      row.Foto = '';
    }
    var data = headers.map(function (h) {
      var v = row[h];
      return (v === undefined || v === null) ? '' : v;
    });
    var id = String(data[0]);
    if (!id) return;
    var rowNumber = existing[id];
    if (rowNumber) updates.push({ row: rowNumber, data: data, skipFoto: skipFoto });
    else additions.push(data);
  });
  var fotoIdx = headers.indexOf('Foto');
  updates.forEach(function (u) {
    if (u.skipFoto && fotoIdx > 0) {
      sh.getRange(u.row, 1, 1, fotoIdx).setValues([u.data.slice(0, fotoIdx)]);
    } else {
      sh.getRange(u.row, 1, 1, headers.length).setValues([u.data]);
    }
  });
  if (additions.length) {
    sh.getRange(sh.getLastRow() + 1, 1, additions.length, headers.length).setValues(additions);
  }
  var fotoColIdx = headers.indexOf('Foto') + 1;
  if (fotoColIdx && fotoBlobs.length) {
    var gambarLama = sh.getImages ? sh.getImages() : [];
    fotoBlobs.forEach(function (entry) {
      var target = existing[entry.id] || 0;
      if (!target) {
        var pos = -1;
        additions.forEach(function (a, i) { if (String(a[0]) === entry.id) pos = i; });
        if (pos >= 0) target = sh.getLastRow() - additions.length + pos + 1;
      }
      if (!target) return;
      gambarLama.forEach(function (img) {
        try {
          if (img.getAnchorRow() === target && img.getAnchorColumn() === fotoColIdx) img.remove();
        } catch (e) {}
      });
      try {
        var img = sh.insertImage(entry.blob, fotoIdx, target);
        if (img && img.setSize) img.setSize(80, 30);
      } catch (e) {}
    });
  }
  // Rapikan tampilan Sheet: tinggi baris seragam, teks tengah & wrap, omzet format Rp
  try {
    var jumlahBaris = sh.getLastRow() - 1;
    var fotoKolom = headers.indexOf('Foto') + 1;
    if (fotoKolom && sh.setColumnWidth) sh.setColumnWidth(fotoKolom, 110);
    (sh.getImages ? sh.getImages() : []).forEach(function (img) {
      try {
        if (img.setSize) img.setSize(80, 30);
      } catch (e) {}
    });
    if (jumlahBaris > 0) {
      var rentang = sh.getRange(2, 1, jumlahBaris, headers.length);
      rentang.setVerticalAlignment(SpreadsheetApp.VerticalAlignment.MIDDLE).setWrap(true);
      var kolomOmzet = headers.indexOf('Omzet') + 1;
      if (kolomOmzet) sh.getRange(2, kolomOmzet, jumlahBaris, 1).setNumberFormat('"Rp"#,##0');
      if (sh.setRowHeights) sh.setRowHeights(2, jumlahBaris, 65);
    }
  } catch (e) {}
  return { updated: updates.length, added: additions.length, foto: fotoBlobs.length, skipped: terlewat };
}
/** B4: hapus baris dari Sheet berdasarkan ID (kolom pertama). */
function deleteRows(name, ids) {
  // Dijalankan dari editor Apps Script tanpa argumen -> name = undefined.
  // Beri pesan yang bisa ditindaklanjuti, bukan "Unknown table: undefined".
  if (!name) {
    throw new Error('deleteRows butuh argumen. Cara menguji dari editor: pilih fungsi ' +
      'deleteRows lalu isi contoh berkas argumen: deleteRows("Visits", ["VIS-CONTOH-ID"]). ' +
      'Cara normal lewat aplikasi: kirim POST {table:"Visits", mode:"delete", ids:[...]} ke Web App.');
  }
  if (!CONFIG.SCHEMA[name]) throw new Error('Unknown table: ' + name + ' (kenal: ' + Object.keys(CONFIG.SCHEMA).join(', ') + ')');
  var idList = (ids || []).map(function (v) { return String(v == null ? '' : v).trim(); })
    .filter(function (v) { return v !== ''; });
  if (!idList.length) return 0;
  var sh = ensureSheet(name), last = sh.getLastRow();
  if (last < 2) return 0;
  var vals = sh.getRange(2, 1, last - 1, 1).getValues();
  var baris = [];
  vals.forEach(function (v, i) { if (idList.indexOf(String(v[0])) >= 0) baris.push(i + 2); });
  for (var i = baris.length - 1; i >= 0; i--) sh.deleteRow(baris[i]);
  return baris.length;
}

/** Kompatibilitas dengan pemanggil lama. */
function appendRows(name, rows) { return upsertRows(name, rows); }

function setupSheets() {
  Object.keys(CONFIG.SCHEMA).forEach(function (t) { ensureSheet(t, true); });
  return 'Header ditulis ulang di ' + Object.keys(CONFIG.SCHEMA).length + ' tab: ' + Object.keys(CONFIG.SCHEMA).join(', ');
}
function forceHeaders() { return setupSheets(); }

/* ============================================================
   ROADMAP v2.0 — SETUP LENGKAP & SEED DATA
   Jalankan sekali dari editor Apps Script: setupAllSheets()
   ============================================================ */
var CHECKLIST_SOP_SEED = [
  { ID_Gerbang: 'G1', Gerbang: 'Gerbang 1: Penilaian Awal (Formulir → Business Case)',
    Kriteria_Wajib_Lulus: 'Sampel fisik tersedia & lolos cek kualitas dasar; Sertifikasi/SNI lengkap (jika dipersyaratkan); Estimasi margin kotor minimal ≥ 20%; Validasi kebutuhan dari minimal 2 area (Surabaya/Malang/Kediri)',
    Output_Dokumen: 'Form Kelayakan Produk', PIC: 'BDO & Sourcing' },
  { ID_Gerbang: 'G2', Gerbang: 'Gerbang 2: Kesiapan Uji (Business Case → Uji Lapangan)',
    Kriteria_Wajib_Lulus: 'Stok uji coba tiba di gudang & lolos QC; Modal, HET, harga toko, & kebutuhan kas disetujui Direktur; SalesKit selesai & briefing tim sales/digital marketing dilakukan',
    Output_Dokumen: 'Paket Uji 90 Hari & Sales Kit', PIC: 'BDO, Sales, Digital Mkt' },
  { ID_Gerbang: 'G3', Gerbang: 'Gerbang 3: Serah Terima (Hari ke-90 Status LANJUT)',
    Kriteria_Wajib_Lulus: 'Repeat order ≥ 25% & retur ≤ 5%; BDO menyerahkan Winning Playbook, daftar toko repeat order, & proyeksi restock rutin ke tim Sales reguler',
    Output_Dokumen: 'Berita Acara Handover & SOP Produk', PIC: 'BDO → Sales Spv' },
  { ID_Gerbang: 'G4', Gerbang: 'Gerbang 4: SOP Likuidasi (Hari ke-60/90 Status HENTIKAN)',
    Kriteria_Wajib_Lulus: 'Jika terkena Stop-Loss: 1) Retur ke supplier sesuai klausul kontrak; 2) Program bundling cuci gudang dengan produk laris; 3) Diskon khusus pembelian tunai untuk kontraktor/proyek',
    Output_Dokumen: 'Laporan Penutupan & Rencana Likuidasi Stok', PIC: 'BDO, Sourcing, Finance' }
];

/**
 * Selaraskan isi tab Checklist_SOP dengan CHECKLIST_SOP_SEED (roadmap v2.0).
 * Dipakai karena Sheet yang sudah terisi tidak ikut ter-update oleh seed otomatis.
 * Bentuk checklist ini adalah standar SOP, jadi teks gerbang/PIC/output disamakan.
 */
function selaraskanChecklistSOP() {
  var ss = getSpreadsheet();
  var sh = ss.getSheetByName('Checklist_SOP');
  if (!sh) throw new Error('Tab Checklist_SOP belum ada. Jalankan setupAllSheets() lebih dulu.');
  if (sh.getLastRow() < 2) {
    upsertRows('Checklist_SOP', CHECKLIST_SOP_SEED);
    return 'kosong → ' + CHECKLIST_SOP_SEED.length + ' gerbang diisi dari roadmap';
  }
  var headers = CONFIG.SCHEMA.Checklist_SOP;
  var vals = sh.getRange(2, 1, sh.getLastRow() - 1, headers.length).getValues();
  var byId = {};
  vals.forEach(function (v) {
    var o = {}; headers.forEach(function (h, i) { o[h] = v[i]; });
    if (String(o.ID_Gerbang || '').trim() !== '') byId[String(o.ID_Gerbang).trim()] = o;
  });
  var diubah = [];
  CHECKLIST_SOP_SEED.forEach(function (seed) {
    var ada = byId[seed.ID_Gerbang];
    var beda = !ada || ['Gerbang', 'Kriteria_Wajib_Lulus', 'Output_Dokumen', 'PIC'].some(function (k) {
      return String(ada[k] || '').trim() !== String(seed[k] || '').trim();
    });
    if (beda) {
      upsertRows('Checklist_SOP', [seed]);
      diubah.push(seed.ID_Gerbang + (ada ? '' : ' (baru)'));
    }
  });
  return diubah.length
    ? diubah.length + ' gerbang diselaraskan: ' + diubah.join(', ')
    : 'sudah sesuai roadmap (4 gerbang)';
}

function enrichProdukRows(rows) {
  return (rows || []).map(function (r) {
    var o = {};
    Object.keys(r).forEach(function (k) { o[k] = r[k]; });
    var modal = Number(o.Modal || 0), stok = Number(o.Stok || 0);
    var biaya = Number(o.Biaya_Operasional_Uji || 0), harga = Number(o.HargaToko || 0);
    if (o.Kebutuhan_Kas_Total === undefined || o.Kebutuhan_Kas_Total === '' || o.Kebutuhan_Kas_Total === null) {
      o.Kebutuhan_Kas_Total = modal * stok + biaya;
    }
    if (o.BEP_Unit_Uji === undefined || o.BEP_Unit_Uji === '' || o.BEP_Unit_Uji === null) {
      var selisih = harga - modal;
      o.BEP_Unit_Uji = selisih > 0 ? Math.ceil(biaya / selisih) : 0;
    }
    if (o.Selisih_TOP === undefined || o.Selisih_TOP === '' || o.Selisih_TOP === null) {
      o.Selisih_TOP = Number(o.TOP_Toko_Hari || 0) - Number(o.TOP_Supplier_Hari || 0);
    }
    return o;
  });
}

function seedSalesKitDariProduk(ss) {
  var sh = ss.getSheetByName('Produk');
  if (!sh || sh.getLastRow() < 2) return 0;
  var headers = CONFIG.SCHEMA.Produk;
  var vals = sh.getRange(2, 1, sh.getLastRow() - 1, headers.length).getValues();
  var rows = vals.map(function (v) {
    var o = {}; headers.forEach(function (h, i) { o[h] = v[i]; }); return o;
  }).filter(function (o) { return String(o.ID || '').trim() !== ''; });
  if (!rows.length) return 0;
  // Hindari duplikat: lewati produk yang ID-nya sudah ada, atau namanya sudah
  // punya kartu (kasus ID produk berubah karena tab Produk dibuat ulang).
  var adaId = {}, adaNama = {};
  var sk = ss.getSheetByName('SalesKit');
  if (sk && sk.getLastRow() > 1) {
    sk.getRange(2, 1, sk.getLastRow() - 1, 2).getValues().forEach(function (v) {
      var id = String(v[0] || '').trim();
      if (id) adaId[id] = true;
      var nama = String(v[1] || '').split(' — ')[0].trim().toLowerCase();
      if (nama) adaNama[nama] = true;
    });
  }
  var kit = rows.filter(function (p) {
    var id = String(p.ID).trim();
    var nama = String(p.Nama || '').trim().toLowerCase();
    return !adaId[id] && (!nama || !adaNama[nama]);
  }).map(function (p) {
    var harga = Number(p.HargaToko || 0), margin = p.Margin || 0, area = p.Area || 'Surabaya/Malang/Kediri';
    return {
      ID_Produk: String(p.ID),
      Kartu_Produk: String(p.Nama || '') + ' — kemasan & spesifikasi utama',
      Keunggulan_Pesaing: 'Harga toko Rp' + harga.toLocaleString('id-ID') + ', margin ' + margin + '% vs kompetitor',
      Jawaban_Keberatan: 'Tersedia paket uji coba 1 dus + garansi tukar barang jika tidak bergerak dalam 60 hari.',
      Poin_Briefing_Sales: 'Fokus area ' + area + '; target ' + Number(p.TargetToko || 0) + ' toko.'
    };
  });
  if (!kit.length) return 0;
  upsertRows('SalesKit', kit);
  return kit.length;
}

/** C1: isi tab Config dengan daftar sales & area (fallback bila tab kosong). */
function seedConfig() {
  var rows = [];
  ['Andi', 'Budi', 'Siti', 'Rina', 'Dewi'].forEach(function (s) {
    rows.push({ ID: 'SALES-' + s.toUpperCase(), Tipe: 'Sales', Nilai: s, Keterangan: 'Sales aktif' });
  });
  ['Surabaya', 'Malang', 'Kediri'].forEach(function (a) {
    rows.push({ ID: 'AREA-' + a.toUpperCase(), Tipe: 'Area', Nilai: a, Keterangan: 'Wilayah operasional' });
  });
  upsertRows('Config', rows);
  return rows.length;
}

function seedMonitorContoh() {
  upsertRows('Monitor_Kompetitor', [
    { ID_Monitor: 'MK-20261205-01', Tanggal: '2026-12-05', Area: 'Kediri', Produk_ILG: 'Cat Pelapis Anti Bocor',
      Merek_Kompetitor: 'Merek X (4 kg)', 'Harga_&_Promo_Pesaing': 'Harga toko Rp145.000, bonus kaos tiap 5 galon.' },
    { ID_Monitor: 'MK-20261206-01', Tanggal: '2026-12-06', Area: 'Malang', Produk_ILG: 'PVC Board 12mm',
      Merek_Kompetitor: 'Merek Y', 'Harga_&_Promo_Pesaing': 'Harga toko Rp230.000, tempo bayar 60 hari.' }
  ]);
  return 2;
}

/**
 * Setup lengkap: buat/rapikan semua tab, tambah kolom baru,
 * isi contoh SalesKit/Checklist_SOP/Monitor_Kompetitor bila masih kosong,
 * dan hitung kolom keuangan Produk yang masih kosong.
 * Jalankan sekali dari editor Apps Script setelah mengubah kode.
 */
function setupAllSheets() {
  var ss = getSpreadsheet();
  var tables = Object.keys(CONFIG.SCHEMA);
  // 1) Pastikan tab & header sesuai skema terbaru
  tables.forEach(function (t) { ensureSheet(t, true); });
  // 2) Format dasar
  tables.forEach(function (t) {
    var sh = ss.getSheetByName(t), headers = CONFIG.SCHEMA[t];
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold')
      .setBackground('#184274').setFontColor('#FFFFFF').setVerticalAlignment('middle');
    headers.forEach(function (h, i) {
      var w = 140;
      if (h === 'Foto') w = 110;
      if (h === 'Catatan' || h === 'Kriteria_Wajib_Lulus' || h === 'Kartu_Produk' || h === 'Jawaban_Keberatan' || h === 'Harga_&_Promo_Pesaing' || h === 'Output_Dokumen') w = 300;
      if (['ID', 'Tanggal', 'Status', 'Area', 'Sales', 'PIC', 'ID_Produk', 'ID_Gerbang', 'ID_Monitor'].indexOf(h) >= 0) w = 125;
      try { sh.setColumnWidth(i + 1, w); } catch (e) {}
    });
    ['Modal', 'HargaToko', 'HET', 'Kas', 'Kebutuhan_Kas_Total', 'Biaya_Operasional_Uji', 'Omzet'].forEach(function (h) {
      var idx = headers.indexOf(h);
      if (idx >= 0) {
        try { sh.getRange(2, idx + 1, Math.max(1, sh.getMaxRows() - 1), 1).setNumberFormat('"Rp"#,##0'); } catch (e) {}
      }
    });
  });
  // 3) Isi/selaraskan Checklist SOP 4 gerbang dengan roadmap
  var chk = ss.getSheetByName('Checklist_SOP');
  var infoChecklist;
  if (chk.getLastRow() < 2) {
    upsertRows('Checklist_SOP', CHECKLIST_SOP_SEED);
    infoChecklist = 'diisi ' + CHECKLIST_SOP_SEED.length + ' gerbang';
  } else {
    infoChecklist = selaraskanChecklistSOP();
  }
  // 4) Lengkapi SalesKit untuk produk yang belum punya kartu (idempoten)
  var seededKit = seedSalesKitDariProduk(ss);
  // 5) Isi contoh Monitor Kompetitor bila kosong
  var mk = ss.getSheetByName('Monitor_Kompetitor'), seededMonitor = 0;
  if (mk.getLastRow() < 2) seededMonitor = seedMonitorContoh();
  // C1: tab Config (daftar sales & area) diisi bila masih kosong
  var cfgSh = ss.getSheetByName('Config'), seededConfig = 0;
  if (cfgSh.getLastRow() < 2) seededConfig = seedConfig();
  // 6) Hitung kolom keuangan Produk yang masih kosong
  var psh = ss.getSheetByName('Produk'), ph = CONFIG.SCHEMA.Produk;
  var filled = 0;
  if (psh.getLastRow() > 1) {
    var vals = psh.getRange(2, 1, psh.getLastRow() - 1, ph.length).getValues();
    var rows = vals.map(function (v) { var o = {}; ph.forEach(function (h, i) { o[h] = v[i]; }); return o; });
    rows = enrichProdukRows(rows);
    var out = rows.map(function (o) { return ph.map(function (h) { return o[h] === undefined || o[h] === null ? '' : o[h]; }); });
    psh.getRange(2, 1, out.length, ph.length).setValues(out);
    filled = out.length;
  }
  return 'Setup selesai. Tab: ' + tables.join(', ') +
    ' | Checklist: ' + infoChecklist + ' | SalesKit: ' + seededKit +
    ' | Monitor: ' + seededMonitor + ' | Config: ' + seededConfig +
    ' | Produk dihitung ulang: ' + filled;
}

function showDiagnose() {
  var info = diagnose();
  SpreadsheetApp.getUi().alert(JSON.stringify(info, null, 2).slice(0, 1800));
}

function onOpen() {
  try {
    SpreadsheetApp.getUi().createMenu('BD Workspace')
      .addItem('Setup / perbarui semua tab', 'setupAllSheets')
      .addItem('Cek data (tanpa ubah)', 'menuCekData')
      .addItem('Perbaiki semua (setup + tautan + keuangan)', 'menuPerbaikiData')
      .addItem('Rapikan tautan Sales Kit', 'menuRepairSalesKit')
      .addItem('Isi Sales Kit dari Produk', 'menuSeedSalesKit')
      .addItem('Selaraskan Checklist SOP ke roadmap', 'menuSelaraskanChecklist')
      .addItem('Hitung ulang keuangan Produk', 'menuHitungUlang')
      .addItem('Rapikan tampilan', 'rapikanTabel')
      .addItem('Diagnosa', 'showDiagnose')
      .addToUi();
  } catch (e) {}
}
/* Pembungkus menu: tampilkan hasil/error sebagai dialog, bukan gagal senyap. */
function menuCekData() {
  try { SpreadsheetApp.getUi().alert(JSON.stringify(cekData(), null, 2).slice(0, 1800)); }
  catch (e) { SpreadsheetApp.getUi().alert('Gagal cek data: ' + (e.message || e)); }
}
function menuRepairSalesKit() {
  try { SpreadsheetApp.getUi().alert(repairSalesKitLinks()); }
  catch (e) { SpreadsheetApp.getUi().alert('Gagal rapikan Sales Kit: ' + (e.message || e)); }
}
function menuSeedSalesKit() {
  try {
    var n = seedSalesKitDariProduk(getSpreadsheet());
    SpreadsheetApp.getUi().alert(n
      ? n + ' kartu Sales Kit ditambahkan dari tab Produk.'
      : 'Tidak ada kartu baru — semua produk sudah punya Sales Kit (atau tab Produk kosong).');
  } catch (e) {
    SpreadsheetApp.getUi().alert('Gagal isi Sales Kit: ' + (e.message || e));
  }
}
function menuSelaraskanChecklist() {
  try { SpreadsheetApp.getUi().alert(selaraskanChecklistSOP()); }
  catch (e) { SpreadsheetApp.getUi().alert('Gagal selaraskan Checklist SOP: ' + (e.message || e)); }
}
function menuHitungUlang() {
  try { SpreadsheetApp.getUi().alert(hitungUlangKeuangan()); }
  catch (e) { SpreadsheetApp.getUi().alert('Gagal hitung ulang: ' + (e.message || e)); }
}
function menuPerbaikiData() {
  try { SpreadsheetApp.getUi().alert(perbaikiData().slice(0, 1800)); }
  catch (e) { SpreadsheetApp.getUi().alert('Gagal perbaiki data: ' + (e.message || e)); }
}
/** Pastikan tab punya cukup kolom untuk skema terbaru (hindari "range invalid"). */
function pastikanKolom(sh, jumlah) {
  if (!sh) return;
  var kurang = jumlah - sh.getMaxColumns();
  if (kurang > 0) sh.insertColumnsAfter(sh.getMaxColumns(), kurang);
}

/**
 * Perbaiki relasi SalesKit.ID_Produk yang tidak cocok dengan Produk.ID.
 * Penyebab: tab Produk pernah dibuat ulang sehingga ID berubah, SalesKit lama tertinggal.
 * Jalankan sekali dari editor Apps Script / menu BD Workspace.
 * Versi 2.1: menulis langsung ke Sheet (tanpa upsertRows) + log per tahap.
 */
function repairSalesKitLinks() {
  var jejak = [];
  try {
    jejak.push('buka spreadsheet');
    var ss = getSpreadsheet();
    var psh = ss.getSheetByName('Produk'), sk = ss.getSheetByName('SalesKit');
    if (!psh || !sk) throw new Error('Tab Produk / SalesKit belum ada. Jalankan setupAllSheets() lebih dulu.');
    var ph = CONFIG.SCHEMA.Produk, sh = CONFIG.SCHEMA.SalesKit;
    pastikanKolom(psh, ph.length);
    pastikanKolom(sk, sh.length);

    jejak.push('baca Produk');
    var lastP = psh.getLastRow();
    var produk = [];
    if (lastP > 1) {
      produk = psh.getRange(2, 1, lastP - 1, ph.length).getValues()
        .map(function (v) { var o = {}; ph.forEach(function (h, i) { o[h] = v[i]; }); return o; })
        .filter(function (o) { return String(o.ID || '').trim() !== ''; });
    }
    if (!produk.length) {
      var kosong = 'Produk masih kosong — tidak ada yang bisa ditautkan.';
      Logger.log(kosong);
      return kosong;
    }
    var byId = {}, byName = {};
    produk.forEach(function (p) {
      byId[String(p.ID)] = true;
      var n = String(p.Nama || '').toLowerCase().trim();
      if (n) byName[n] = String(p.ID);
    });

    jejak.push('baca SalesKit');
    var last = sk.getLastRow();
    if (last < 2) {
      var kosong2 = 'SalesKit masih kosong.';
      Logger.log(kosong2);
      return kosong2;
    }
    var vals = sk.getRange(2, 1, last - 1, sh.length).getValues();
    var hasil = {}, order = [], diperbaiki = 0, digabung = 0, takCocok = 0;
    vals.forEach(function (v) {
      var o = {}; sh.forEach(function (h, i) { o[h] = v[i]; });
      var id = String(o.ID_Produk || '').trim();
      if (!byId[id]) {
        var kartu = String(o.Kartu_Produk || '').toLowerCase().trim();
        // Nama terpanjang menang: "PVC board & cat" tidak boleh kalah dari "PVC board".
        var cocok = Object.keys(byName).filter(function (n) { return n && kartu.indexOf(n) === 0; })
          .sort(function (a, b) { return b.length - a.length; })[0];
        if (!cocok) {
          cocok = Object.keys(byName).filter(function (n) { return n && kartu.indexOf(n) >= 0; })
            .sort(function (a, b) { return b.length - a.length; })[0];
        }
        if (cocok) { o.ID_Produk = byName[cocok]; diperbaiki++; }
        else takCocok++;
      }
      id = String(o.ID_Produk || '').trim();
      if (!id) return;
      if (hasil[id]) { digabung++; }
      else { order.push(id); hasil[id] = o; }
    });

    jejak.push('tulis SalesKit (' + order.length + ' baris)');
    var out = order.map(function (id) {
      return sh.map(function (h) {
        var v = hasil[id][h];
        return (v === undefined || v === null) ? '' : v;
      });
    });
    if (out.length) sk.getRange(2, 1, out.length, sh.length).setValues(out);
    if (last - 1 > out.length) {
      sk.getRange(2 + out.length, 1, (last - 1) - out.length, sh.length).clearContent();
    }

    var pesan = 'SalesKit: ' + diperbaiki + ' tautan diperbaiki, ' + digabung +
      ' duplikat digabung, ' + takCocok + ' tidak cocok, ' + out.length + ' baris final.';
    Logger.log(pesan);
    return pesan;
  } catch (e) {
    var msg = 'repairSalesKitLinks GAGAL di tahap "' + jejak.join(' > ') + '": ' +
      (e && e.message ? e.message : e);
    Logger.log(msg);
    throw new Error(msg);
  }
}
/** Isi ulang Kebutuhan_Kas_Total, BEP_Unit_Uji, dan Selisih_TOP untuk semua baris Produk. */
function hitungUlangKeuangan() {
  var jejak = [];
  try {
    jejak.push('buka spreadsheet');
    var ss = getSpreadsheet();
    var psh = ss.getSheetByName('Produk');
    if (!psh) throw new Error('Tab Produk belum ada. Jalankan setupAllSheets().');
    var ph = CONFIG.SCHEMA.Produk;
    pastikanKolom(psh, ph.length);
    jejak.push('baca Produk');
    var last = psh.getLastRow();
    if (last < 2) { var k = 'Produk masih kosong.'; Logger.log(k); return k; }
    var vals = psh.getRange(2, 1, last - 1, ph.length).getValues();
    var rows = vals.map(function (v) {
      var o = {}; ph.forEach(function (h, i) { o[h] = v[i]; }); return o;
    }).filter(function (o) { return String(o.ID || '').trim() !== ''; });
    jejak.push('hitung ' + rows.length + ' produk');
    var enriched = enrichProdukRows(rows);
    var iKas = ph.indexOf('Kebutuhan_Kas_Total'), iBep = ph.indexOf('BEP_Unit_Uji'), iTop = ph.indexOf('Selisih_TOP');
    var out = enriched.map(function (o) {
      return ph.map(function (h, i) {
        if (i === iKas) return o.Kebutuhan_Kas_Total;
        if (i === iBep) return o.BEP_Unit_Uji;
        if (i === iTop) return o.Selisih_TOP;
        return o[h] === undefined || o[h] === null ? '' : o[h];
      });
    });
    jejak.push('tulis Produk');
    if (out.length) psh.getRange(2, 1, out.length, ph.length).setValues(out);
    var pesan = 'Keuangan dihitung ulang untuk ' + out.length + ' produk.';
    Logger.log(pesan);
    return pesan;
  } catch (e) {
    var msg = 'hitungUlangKeuangan GAGAL di tahap "' + jejak.join(' > ') + '": ' +
      (e && e.message ? e.message : e);
    Logger.log(msg);
    throw new Error(msg);
  }
}

/** Cek kondisi data tanpa mengubah apa pun. Jalankan ini dulu bila ada error. */
function cekData() {
  var info = { sheet: null, tabs: {}, salesKitTidakCocok: 0, selisihTOPKosong: 0, kolomKurang: {} };
  try {
    var ss = getSpreadsheet();
    info.sheet = ss.getName();
    Object.keys(CONFIG.SCHEMA).forEach(function (t) {
      var sh = ss.getSheetByName(t);
      info.tabs[t] = sh ? Math.max(0, sh.getLastRow() - 1) : 'TAB TIDAK ADA';
      if (sh && sh.getMaxColumns() < CONFIG.SCHEMA[t].length) {
        info.kolomKurang[t] = sh.getMaxColumns() + '/' + CONFIG.SCHEMA[t].length;
      }
    });
    var psh = ss.getSheetByName('Produk'), sk = ss.getSheetByName('SalesKit');
    if (psh && sk && psh.getLastRow() > 1 && sk.getLastRow() > 1) {
      var ph = CONFIG.SCHEMA.Produk, shk = CONFIG.SCHEMA.SalesKit;
      var ids = {};
      psh.getRange(2, 1, psh.getLastRow() - 1, ph.length).getValues().forEach(function (v) {
        var o = {}; ph.forEach(function (h, i) { o[h] = v[i]; });
        if (String(o.ID || '').trim()) ids[String(o.ID)] = true;
        if (o.Selisih_TOP === '' || o.Selisih_TOP === null) info.selisihTOPKosong++;
      });
      sk.getRange(2, 1, sk.getLastRow() - 1, shk.length).getValues().forEach(function (v) {
        if (!ids[String(v[0] || '').trim()]) info.salesKitTidakCocok++;
      });
    }
  } catch (e) {
    info.error = e && e.message ? e.message : String(e);
  }
  Logger.log(JSON.stringify(info, null, 2));
  return info;
}
/** Jalankan berurutan: setupAllSheets -> repairSalesKitLinks -> hitungUlangKeuangan. */
function perbaikiData() {
  var hasil = [];
  try { hasil.push('1) ' + setupAllSheets()); } catch (e) { hasil.push('1) setupAllSheets GAGAL: ' + (e.message || e)); }
  try { hasil.push('2) ' + repairSalesKitLinks()); } catch (e) { hasil.push('2) repairSalesKitLinks GAGAL: ' + (e.message || e)); }
  try { hasil.push('3) ' + hitungUlangKeuangan()); } catch (e) { hasil.push('3) hitungUlangKeuangan GAGAL: ' + (e.message || e)); }
  var teks = hasil.join('\n');
  Logger.log(teks);
  return teks;
}
/** Cek konfigurasi & isi header tanpa mengubah apa pun. */
function diagnose() {
  var c = cfg(), ss;
  try { ss = getSpreadsheet(); } catch (e) { return { error: String(e), cfg: { sheetId: !!c.SHEET_ID, appId: !!c.APP_ID, accessKey: !!c.ACCESS_KEY } }; }
  var info = {};
  Object.keys(CONFIG.SCHEMA).forEach(function (t) {
    var sh = ss.getSheetByName(t);
    info[t] = sh ? sh.getRange(1, 1, 1, CONFIG.SCHEMA[t].length).getValues()[0] : 'TAB TIDAK ADA';
  });
  return {
    spreadsheet: ss.getName(),
    spreadsheetId: c.SHEET_ID,
    configured: { appId: !!c.APP_ID, accessKey: !!c.ACCESS_KEY, sheetId: !!c.SHEET_ID },
    tabs: ss.getSheets().map(function (s) { return s.getName(); }),
    headers: info
  };
}
function hapusSemuaData() {
  var n = 0;
  Object.keys(CONFIG.SCHEMA).forEach(function (t) {
    var sh = ensureSheet(t), last = sh.getLastRow();
    if (last > 1) { sh.getRange(2, 1, last - 1, sh.getLastColumn()).clearContent(); n += last - 1; }
  });
  return n;
}
function hapusDataTest() {
  var removed = 0;
  Object.keys(CONFIG.SCHEMA).forEach(function (table) {
    var sh = ensureSheet(table), last = sh.getLastRow();
    if (last < 2) return;
    var vals = sh.getRange(2, 1, last - 1, 1).getValues(), rows = [];
    vals.forEach(function (v, i) { if (String(v[0]).indexOf('TEST-') === 0) rows.push(i + 2); });
    rows.reverse().forEach(function (r) { sh.deleteRow(r); removed++; });
  });
  return removed;
}

/* ============================================================
   APPSHEET REST API (opsional)
   ============================================================ */
function testAppSheetConnection() {
  var c = cfg();
  if (!c.APP_ID || !c.ACCESS_KEY) throw new Error('ILG_APP_ID / ILG_ACCESS_KEY belum diset');
  var url = API_BASE + c.APP_ID + '/tables/' + CONFIG.SHEET_NAMES.visits + '/Action';
  var body = { Action: 'Find', Properties: { Locale: 'en-US', Location: '0,0', Timezone: CONFIG.TIMEZONE,
    Selector: 'Filter([ID] <> "")' }, Rows: [] };
  var res = UrlFetchApp.fetch(url, { method: 'post',
    headers: { 'ApplicationAccessKey': c.ACCESS_KEY, 'Content-Type': 'application/json' },
    payload: JSON.stringify(body), muteHttpExceptions: true });
  return { status: res.getResponseCode(), body: res.getContentText().slice(0, 500) };
}
function pushToAppSheet(tableName, rows) {
  var c = cfg();
  var url = API_BASE + c.APP_ID + '/tables/' + tableName + '/Action';
  var body = { Action: 'Add', Properties: { Locale: 'en-US', Location: '0,0', Timezone: CONFIG.TIMEZONE }, Rows: rows };
  var res = UrlFetchApp.fetch(url, { method: 'post',
    headers: { 'ApplicationAccessKey': c.ACCESS_KEY, 'Content-Type': 'application/json' },
    payload: JSON.stringify(body), muteHttpExceptions: true });
  return { status: res.getResponseCode(), body: res.getContentText().slice(0, 500) };
}
function jsonOutput(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ============================================================
   RAPIKAN TABEL — dijalankan otomatis setiap doPost (kirim/clear)
   ============================================================ */
function rapikanTabel() {
  var ss = getSpreadsheet();
  var sheets = ss.getSheets();
  sheets.forEach(function (sheet) {
    var lastRow = sheet.getLastRow(), lastCol = sheet.getLastColumn();
    if (lastRow < 2 || lastCol < 1) return;
    var dataRange = sheet.getRange(2, 1, lastRow - 1, lastCol);

    // Teks: tengah vertikal, rata kiri, wrap
    try {
      dataRange.setVerticalAlignment(SpreadsheetApp.VerticalAlignment.MIDDLE);
      dataRange.setHorizontalAlignment(SpreadsheetApp.HorizontalAlignment.LEFT);
      dataRange.setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
    } catch (e) {}

    // Rumus =IMAGE(...) lama -> mode 1 (fit to cell)
    var formulas = dataRange.getFormulas ? dataRange.getFormulas() : [];
    var hasFoto = false, fotoKolom = 0;
    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    headers.forEach(function (h, i) { if (String(h).trim() === 'Foto') fotoKolom = i + 1; });
    for (var r = 0; r < formulas.length; r++) {
      for (var col = 0; col < formulas[r].length; col++) {
        var f = formulas[r][col];
        if (f && String(f).toUpperCase().indexOf('=IMAGE(') === 0) {
          hasFoto = true;
          if (String(f).indexOf(', 1)') < 0 && String(f).indexOf(',1)') < 0) {
            try { sheet.getRange(r + 2, col + 1).setFormula(String(f).replace(/\)$/, ', 1)')); }
            catch (e) {}
          }
        }
      }
    }

    // Gambar yang ditanam (insertImage) juga ikut dikecilkan
    (sheet.getImages ? sheet.getImages() : []).forEach(function (img) {
      try {
        hasFoto = true;
        if (img.setSize) img.setSize(80, 30);
      } catch (e) {}
    });

    // Tinggi baris mengikuti hasil wrap (bisa auto-resize)
    if (sheet.autoResizeRows) sheet.autoResizeRows(2, lastRow - 1);
    else if (sheet.setRowHeights) sheet.setRowHeights(2, lastRow - 1, 32);

    headers.forEach(function (h, idx) {
      var nama = String(h).trim(), kolom = idx + 1;
      var lebar = {
        'ID':140, 'Tanggal':100, 'Sales':55, 'Area':65, 'Toko':100, 'Status':85,
        'Produk':130, 'Respon':65, 'Omzet':95, 'Catatan':240, 'Foto':115,
        'Nama':100, 'NamaToko':140, 'PIC':65, 'Jenis':85, 'Skala':95, 'KontakWA':110,
        'TOP_Supplier_Hari':80, 'TOP_Toko_Hari':70, 'Biaya_Operasional_Uji':100, 'Kebutuhan_Kas_Total':130, 'BEP_Unit_Uji':90,
        // v2.0 - SalesKit
        'ID_Produk':130, 'Kartu_Produk':200, 'Keunggulan_Pesaing':180,
        'Jawaban_Keberatan':150, 'Poin_Briefing_Sales':120,
        // v2.0 - Checklist_SOP
        'ID_Gerbang':110, 'Gerbang':100, 'Kriteria_Wajib_Lulus':260, 'Output_Dokumen':150,
        // v2.0 - Monitor_Kompetitor
        'ID_Monitor':110, 'Produk_ILG':130, 'Merek_Kompetitor':150, 'Harga_&_Promo_Pesaing':160
      };
      if (lebar[nama]) sheet.setColumnWidth(kolom, lebar[nama]);
      else if (sheet.autoResizeColumns) sheet.autoResizeColumns(kolom, 1);
      // Format kolom keuangan Produk
      if (nama === 'Omzet' || nama === 'Modal' || nama === 'HargaToko' || nama === 'HET' || nama === 'Kas' || nama === 'Kebutuhan_Kas_Total' || nama === 'Biaya_Operasional_Uji') {
        sheet.getRange(2, kolom, lastRow - 1, 1).setNumberFormat('"Rp"#,##0');
      }
      // Format tanggal-jam yang terbaca (bukan ISO mentah)
      if (nama === 'Tanggal' || nama === 'Waktu') {
        sheet.getRange(2, kolom, lastRow - 1, 1).setNumberFormat('yyyy-mm-dd');
      }
      if (nama === 'UpdatedAt') {
        sheet.getRange(2, kolom, lastRow - 1, 1).setNumberFormat('yyyy-mm-dd hh:mm:ss');
      }
      if (nama === 'Periode') {
        // Kunci sebagai teks agar "2026-12" tidak berubah menjadi tanggal ISO.
        sheet.getRange(2, kolom, lastRow - 1, 1).setNumberFormat('@');
      }
      if (nama === 'BEP_Unit_Uji') {
        sheet.getRange(2, kolom, lastRow - 1, 1).setNumberFormat('0');
      }
    });
  });
  Logger.log('Semua tab berhasil dirapikan!');
  return 'rapikanTabel OK';
}

