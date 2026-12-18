/* Sinkronkan sumber dari root ke deploy-vercel sehingga hanya ada satu sumber.
 * File yang SENGAJA tidak disalin: config.js (beda dev vs produksi),
 * .vercel, vercel.json. Folder api/ dan lib/ disalin dari root.
 * Jalankan: npm run sync:deploy
 */
import { cpSync, existsSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dst = join(root, 'deploy-vercel');

if (!existsSync(dst)) {
  console.error('Folder deploy-vercel tidak ditemukan.');
  process.exit(1);
}

// 1) Halaman statis
for (const f of ['index.html', 'lead-form.html', 'login.html', 'favicon.svg']) {
  cpSync(join(root, f), join(dst, f));
  console.log('salin', f);
}

// 2) src/ - ganti seluruhnya agar file lama tidak tertinggal
const srcDst = join(dst, 'src');
if (existsSync(srcDst)) rmSync(srcDst, { recursive: true, force: true });
cpSync(join(root, 'src'), srcDst, { recursive: true });
console.log('salin src/');

// 3) api/ - serverless functions (login, sesi, proxy baca/tulis)
const apiDst = join(dst, 'api');
if (existsSync(apiDst)) rmSync(apiDst, { recursive: true, force: true });
cpSync(join(root, 'api'), apiDst, { recursive: true });
console.log('salin api/');

// 4) lib/ - modul server bersama (auth)
const libDst = join(dst, 'lib');
if (existsSync(libDst)) rmSync(libDst, { recursive: true, force: true });
cpSync(join(root, 'lib'), libDst, { recursive: true });
console.log('salin lib/');

console.log('\nSelesai. config.js TIDAK disalin (kelola terpisah).');
