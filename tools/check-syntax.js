/* Gate sintaks untuk semua modul ESM di src/ (D1). Jalankan: npm run check
   Tiap file dicek dengan `node --check`; keluar non-zero bila ada yang gagal. */
import { readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const akar = join(dirname(fileURLToPath(import.meta.url)), '..');
const daftar = [];
function jalan(dir){
  for(const nama of readdirSync(dir)){
    const p = join(dir, nama);
    if(statSync(p).isDirectory()) jalan(p);
    else if(p.endsWith('.js')) daftar.push(p);
  }
}
// Frontend + serverless proxy + tooling: semuanya harus lolos node --check.
['src', join('deploy-vercel', 'api'), 'tools'].forEach(d => jalan(join(akar, d)));

let gagal = 0;
for(const f of daftar){
  const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
  if(r.status !== 0){
    gagal++;
    console.error('GAGAL: ' + f.replace(akar + '/', ''));
    console.error(r.stderr.trim());
  }
}
console.log(gagal ? `${gagal}/${daftar.length} file gagal` : `OK: ${daftar.length} file lolos node --check`);
process.exit(gagal ? 1 : 0);
