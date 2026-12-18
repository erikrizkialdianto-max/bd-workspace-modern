import { esc } from '../utils.js';
import { getConfig } from '../api.js';

/* Jangan pernah menampilkan ID Sheet lengkap di UI. Di mode produksi nilainya
   bahkan tidak dikirim ke browser (dikelola server). */
function maskId(id){
  const s = String(id || '');
  if(!s) return 'tidak ditampilkan';
  if(s.length <= 8) return '••••';
  return s.slice(0, 4) + '••••' + s.slice(-4);
}

export function viewPanduan(){
  return `<div class="panel"><h2>Panduan 1 Halaman — Laporan Kunjungan</h2>
    <div class="desc">Dicetak &amp; dibagikan ke tim sales, branch manager, dan admin. Bahasa sederhana, tanpa istilah teknis.</div>
    <ol style="line-height:2">
      <li>Buka <b>BD Workspace</b> di HP (tautan yang dibagikan admin) → pilih <b>Laporan Kunjungan</b>.</li>
      <li>Isi: tanggal, sales, area, nama toko, produk, jumlah, respon/keberatan, status, dan catatan. Nominal dihitung otomatis dari produk × jumlah.</li>
      <li>Tekan <b>Simpan data</b>. Tidak perlu kirim email / WA ke kantor.</li>
      <li>Di browser, <b>Dashboard</b> &amp; <b>Scoreboard</b> langsung ter-update. Tekan <b>☁ Kirim ke Sheet</b> agar data tampil juga di Google Sheet (lintas perangkat).</li>
      <li>Jika sinyal hilang saat di lapangan, data tetap tersimpan dan masuk <b>antrean offline</b> — otomatis terkirim ulang begitu sinyal/WhatsApp pulih (tanpa klik apa pun).</li>
      <li>Jika form tidak muncul, hubungi admin cabang. Jangan hapus data yang sudah tersimpan.</li>
    </ol>
    <p class="hint">Versi English/中文: gunakan pemilih <b>ID / EN / 中文</b> di pojok kanan atas, lalu ikuti langkah yang sama. Untuk calon toko baru, admin bisa memakai <b>Lead Form ↗</b> (terpisah, bisa dibuka tanpa login).</p>
  </div>

  <div class="panel"><h2>SOP Alur Peluncuran &amp; Validasi Produk Baru (Siklus 90 Hari)</h2>
    <div class="desc">Dipakai bersama Sourcing, Digital Marketing, IT, dan Sales. Cetak &amp; tempel di ruang tim.</div>
    <ol style="line-height:1.9">
      <li style="margin-bottom:10px"><b>Tahap 1 — Seleksi &amp; Formulir Masuk (Hari 1–5)</b><br>
        <span style="color:var(--muted)">Input kandidat produk dari Sourcing/Principal ke sistem. Verifikasi checklist awal: spesifikasi teknis, legalitas/SNI, dan potensi permintaan pasar di Jatim.</span></li>
      <li style="margin-bottom:10px"><b>Tahap 2 — Penyusunan Business Case (Hari 6–12)</b><br>
        <span style="color:var(--muted)">Hitung landed cost sampai gudang Surabaya, harga ke toko, margin perusahaan, kebutuhan kas/stok. Tetapkan target &amp; batas stop-loss. Persetujuan Direktur.</span></li>
      <li style="margin-bottom:10px"><b>Tahap 3 — Kesiapan Sales Kit (Hari 13–20)</b><br>
        <span style="color:var(--muted)">Siapkan kartu produk, daftar harga, perbandingan vs kompetitor, dan jawaban keberatan toko. Briefing singkat tim lapangan sebelum turun. (Menu <b>Sales Kit</b> — tombol <b>＋ Isi otomatis</b> membuat kartu dari daftar produk.)</span></li>
      <li style="margin-bottom:10px"><b>Tahap 4 — Uji Lapangan &amp; Monitoring Mingguan (Hari 21–85)</b><br>
        <span style="color:var(--muted)">Eksekusi uji coba di Surabaya, Malang, Kediri. Catat toko baru, order pertama, dan repeat order tiap minggu di dashboard. Pantau harga pesaing di menu <b>Monitor Kompetitor</b>.</span></li>
      <li style="margin-bottom:10px"><b>Tahap 5 — Evaluasi Hari ke-90 &amp; Serah Terima (Hari 86–90)</b><br>
        <span style="color:var(--muted)">Rapat lintas tim (BD, Sourcing, Sales, Marketing) → keputusan tertulis:</span>
        <ul style="margin:6px 0 0 18px;color:var(--muted)">
          <li><b>LANJUT:</b> dokumentasi playbook jualan → serah ke Sales untuk ekspansi massal.</li>
          <li><b>PERBAIKI:</b> revisi harga, kemasan, atau promo untuk uji ulang.</li>
          <li><b>HENTIKAN:</b> likuidasi sisa stok &amp; tutup proyek.</li>
        </ul></li>
    </ol>
    <p class="hint">Aturan emas: semua calon produk melewati alur yang sama (100%). Paket uji siap sebelum siklus 90 hari dimulai. Progres SOP per toko tercatat di menu <b>Checklist SOP</b> (4 Gerbang).</p>
  </div>

  <div class="panel"><h2>Cara Pakai Tombol Utama (cepat, untuk tim)</h2>
    <div class="desc">Koneksi data: <b>${(window.BD_CONFIG && window.BD_CONFIG.API_MODE === 'proxy') ? 'dikelola server (token tidak di browser)' : 'config.js lokal'}</b> · Spreadsheet ID: <code>${esc(maskId((window.BD_CONFIG || {}).SHEET_ID))}</code> · GID Utama: <code>${esc(getConfig().gid)}</code></div>
    <ul style="line-height:1.9">
      <li><b>🔄 Sync dari Google Sheet</b> — menarik semua tab (Visits, Toko, Tukang, Produk, SalesKit, Checklist_SOP, Monitor_Kompetitor, Prospek). Data lokal yang belum terkirim <b>tidak hilang</b>, digabung dengan data Sheet.</li>
      <li><b>☁ Kirim ke Sheet</b> — mengirim seluruh tabel (upsert per ID: baris lama diperbarui, tidak pernah dobel). Gagal karena sinyal? Masuk <b>antrean offline</b> dan dikirim ulang otomatis saat koneksi pulih.</li>
      <li><b>⚙ Koneksi</b> — ganti URL deployment Google Apps Script Web App tanpa edit kode. Wajib diisi agar tombol kirim berfungsi.</li>
      <li><b>⬇ Export CSV</b> — unduh tabel aktif untuk dibuka di Excel.</li>
      <li><b>Isi Contoh Data / Reset Lokal</b> — pratinjau kosong &amp; bersihkan data contoh. Data contoh tidak pernah ikut terkirim ke Sheet.</li>
      <li><b>🎙️ Rekam Suara</b> (Laporan Kunjungan) — ucapkan laporan, otomatis terisi ke form (Web Speech API di Chrome/Edge).</li>
      <li><b>📎 Prompt AI</b> (Produk &amp; Sales Kit) — salin ringkasan ke ChatGPT/Gemini untuk evaluasi stop-loss &amp; skrip jualan.</li>
      <li><b>⚠️ Banner kuning</b> — muncul jika kolom Sheet kurang/berubah (Apps Script versi lama). Ikuti instruksi di banner, lalu Sync lagi.</li>
      <li><b>Foto</b> — otomatis dikompres &amp; diunggah ke Google Drive (folder <code>BD_Workspace_Foto_Kunjungan</code>, tampil sebagai thumbnail WebP).</li>
    </ul>
    <p class="hint">Nama tab yang dibaca otomatis: <code>Visits</code>, <code>Toko</code>, <code>Tukang</code>, <code>Produk</code>, <code>SalesKit</code>, <code>Checklist_SOP</code>, <code>Monitor_Kompetitor</code>, <code>Prospek</code>. Jangan bagikan Sheet ke publik: akses data lewat proxy server yang memegang token.</p>
  </div>

  <div class="panel"><h2>Cara membangun ini dengan no-code (untuk tim IT)</h2>
    <ul style="line-height:1.9">
      <li><b>Google Sheets</b> sebagai database: delapan tab — Visits, Toko, Tukang, Produk, Prospek, SalesKit, Checklist_SOP, Monitor_Kompetitor. Kolom A tiap tab = kunci upsert (ID, ID_Produk, ID_Gerbang, ID_Monitor).</li>
      <li><b>Apps Script</b> (<code>appsheet-sync/Code.gs</code>) sebagai jembatan POST: <code>doPost</code> → <code>upsertRows</code> menulis per baris dengan aman (idempoten). Baca data di produksi lewat proxy <code>/api/tables</code> (token di server); mode lokal memakai gviz.</li>
      <li><b>Deploy → New version</b> di editor Apps Script wajib dijalankan setelah <code>setupAllSheets()</code> agar kolom baru (Status_Kunjungan, Selisih_TOP, Kebutuhan_Kas_Total, dst.) tersedia.</li>
      <li><b>AppSheet</b> (opsional): connect ke Sheets → generate app → atur form view &amp; dashboard view.</li>
      <li><b>Form Prospek / Lead Form</b>: calon toko masuk ke tab Prospek, lalu dikonversi ke Toko Baru setelah valid.</li>
      <li><b>AI (manual, tanpa API key)</b>: prompt evaluasi stop-loss dan prompt Sales Kit disalin ke ChatGPT/Gemini; Voice-to-CRM memakai Web Speech API di Chrome/Edge.</li>
      <li><b>Make.com + WhatsApp</b> (langkah berikutnya): panggil prompt evaluasi harian 17.00 WIB dan kirim ringkasan ke Direktur — lihat blueprint <code>OTOMASI-MAKE-WA.md</code>.</li>
    </ul>
  </div>`;
}
