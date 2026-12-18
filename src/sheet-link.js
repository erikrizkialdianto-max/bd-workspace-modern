/* Tampilkan tautan spreadsheet hanya bila SHEET_ID tersedia di config.js.
 * Di mode produksi (proxy), SHEET_ID tidak dikirim ke browser sehingga tautan
 * tetap tersembunyi. File terpisah agar tidak ada <script> inline (CSP-ready). */
document.addEventListener('DOMContentLoaded', function () {
  var c = window.BD_CONFIG || {};
  var a = document.getElementById('sheetLink');
  if (a && c.SHEET_ID) {
    a.href = 'https://docs.google.com/spreadsheets/d/' + c.SHEET_ID + '/edit?gid=' + (c.GID || 0);
    a.hidden = false;
  }
});
