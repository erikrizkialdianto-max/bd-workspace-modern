/* ============================================================================
   BD Workspace — contoh konfigurasi.

   DUA MODE:

   A. PRODUKSI (disarankan) — token TIDAK di browser.
      config.js cukup:
        window.BD_CONFIG = { API_MODE: 'proxy' };
      Lalu set Environment Variable di Vercel:
        ILG_WEBAPP_URL = https://script.google.com/macros/s/.../exec
        ILG_API_TOKEN  = <kunci acak, sama dengan ILG_API_TOKEN di Apps Script>
        ILG_SHEET_ID   = <ID spreadsheet>
      Browser hanya memanggil /api/sheet dan /api/tables (origin yang sama).

   B. PENGEMBANGAN LOKAL — langsung ke Apps Script.
      Isi SEMUA nilai di bawah. Jangan pernah commit file config.js.
   ============================================================================ */
window.BD_CONFIG = {
  // A. Produksi (token di server):
  // API_MODE: 'proxy'

  // B. Lokal (token di browser — hanya untuk dev):
  SHEET_ID: 'ID_SHEET_DEMO_ANDA',
  GID: 'GID_TAB_UTAMA_ANDA',
  WEBAPP_URL: 'https://script.google.com/macros/s/URL_ANDA/exec',
  TOKEN: 'GANTI_DENGAN_KUNCI_RAHASIA_ANDA'   // harus sama dengan ILG_API_TOKEN di Apps Script
};
