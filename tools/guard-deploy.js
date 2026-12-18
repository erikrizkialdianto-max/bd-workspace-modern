/* Gerbang sebelum deploy produksi.
 * Memastikan folder deploy-vercel TIDAK membawa rahasia ke browser dan
 * konfigurasinya memakai proxy server.
 * Dipakai oleh: npm run deploy:prod
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const deploy = join(root, 'deploy-vercel');
const errors = [];

const cfgPath = join(deploy, 'config.js');
if (!existsSync(cfgPath)) {
  errors.push('deploy-vercel/config.js tidak ada. Buat dengan: window.BD_CONFIG = { API_MODE: "proxy" };');
} else {
  const cfg = readFileSync(cfgPath, 'utf8');
  if (!/API_MODE\s*:\s*['"]proxy['"]/.test(cfg)) {
    errors.push('deploy-vercel/config.js harus memakai API_MODE: "proxy" (token tidak boleh di browser).');
  }
  if (/\b(SHEET_ID|WEBAPP_URL|TOKEN)\s*:/.test(cfg)) {
    errors.push('deploy-vercel/config.js masih memuat SHEET_ID / WEBAPP_URL / TOKEN. Hapus sebelum deploy.');
  }
}

const files = [
  'index.html',
  'lead-form.html',
  'src/api.js',
  'src/main.js',
  'src/utils.js',
  'src/views/panduan.js'
];
// Pola generik (tanpa nilai rahasia asli tertulis di repo):
// deployment ID Apps Script, URL spreadsheet Google, dan token berpola BDWS-.
const rahasia = /AKfycbw[0-9A-Za-z_-]{10,}|script\.google\.com\/macros\/s\/(?!URL_ANDA|\.\.\.)[0-9A-Za-z_-]{10,}|docs\.google\.com\/spreadsheets\/d\/[0-9A-Za-z_-]{20,}|BDWS-[A-Z0-9-]+/;
for (const f of files) {
  const p = join(deploy, f);
  if (!existsSync(p)) { errors.push(`File deploy hilang: ${f}`); continue; }
  if (rahasia.test(readFileSync(p, 'utf8'))) errors.push(`Rahasia bocor di ${f}`);
}

if (!existsSync(join(deploy, 'api/sheet.js')) || !existsSync(join(deploy, 'api/tables.js'))) {
  errors.push('Proxy /api/sheet dan /api/tables tidak lengkap.');
}

// Jangan pernah ikut mengirim file .env / kredensial ke hosting statis.
for (const nama of readdirSync(deploy)) {
  if (/^\.env/.test(nama)) errors.push(`File rahasia ikut terdeploy: ${nama}`);
  if (/\.(pem|key|p12)$/i.test(nama)) errors.push(`File kunci ikut terdeploy: ${nama}`);
}

if (errors.length) {
  console.error('DEPLOY DIBATALKAN:');
  errors.forEach(e => console.error(' - ' + e));
  process.exit(1);
}
console.log('Guard deploy OK: tanpa rahasia di browser, mode proxy aktif.');
