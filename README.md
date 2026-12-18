# BD Workspace

Aplikasi workspace tim berbasis web (native ESM, tanpa bundler dan tanpa build
step) yang terhubung ke Google Sheets melalui Google Apps Script.

Produksi berjalan di Vercel: **https://bd-workspace-theta.vercel.app**

## Fitur

- Dashboard dan halaman kerja tim: Prospek, Monitor Kompetitor, Checklist SOP,
  SalesKit, Produk, Tukang, Toko, dan Visits.
- Login dengan sesi (serverless API di `api/`).
- Halaman **KPI CakraHR**: menerima sinkronisasi KPI bulanan dari CakraHR ke
  tab Sheet `KPI_CakraHR` melalui `POST /api/kpi-sync`.
- Mode produksi memakai proxy API (`/api/sheet`, `/api/tables`) sehingga token
  dan kredensial tidak pernah sampai ke browser pengunjung.

## Struktur Proyek

| Folder/File | Fungsi |
|---|---|
| `src/` | Satu-satunya sumber kode frontend (jangan edit salinannya) |
| `api/` | Serverless functions: `sheet`, `tables`, `login`, `session`, `logout`, `kpi-sync` |
| `lib/` | Modul server bersama |
| `apps-script/Code.gs` | Backend Google Apps Script (Google Sheet) |
| `deploy-vercel/` | Hasil salinan otomatis untuk Vercel — **jangan edit manual** |
| `tools/` | `check-syntax`, `sync-deploy`, `guard-deploy` |
| `tests/` | Unit test (`tests/utils.test.js`) |
| `config.js` | Konfigurasi lokal — **rahasia, tidak pernah di-commit** |
| `config.example.js`, `env.example` | Template konfigurasi tanpa nilai rahasia |

## Menjalankan Lokal

Prasyarat: Node.js dan (opsional) XAMPP untuk mode pengembangan.

```powershell
cd C:\xampp\htdocs\bd-workspace-modern
npm install
```

Pilih salah satu cara:

```powershell
# Cara 1 — XAMPP: buka http://localhost/bd-workspace-modern/
# (config.js lokal dipakai; token hanya ada di browser localhost)

# Cara 2 — server statis lokal (port 8899)
npm run serve
```

Salin `config.example.js` menjadi `config.js` lalu isi nilainya untuk
pengembangan lokal. Jangan pernah meng-commit `config.js`.

## Pengujian

```powershell
npm run check
npm run test:unit
```

## Deploy ke Produksi (Vercel)

Detail lengkap ada di `CARA-DEPLOY.md`. Ringkasnya:

```powershell
npm run deploy:prod
```

Perintah itu menjalankan, secara berurutan:

1. `sync:deploy` — menyalin `index.html`, `lead-form.html`, dan `src/` ke `deploy-vercel/`
2. `check` — memeriksa sintaks semua modul dan serverless API
3. `test:unit` — menjalankan unit test
4. `guard:deploy` — membatalkan deploy jika ada rahasia yang bocor ke file browser
5. `vercel --prod` — mendeploy ke produksi

Variabel lingkungan produksi (diset sekali di Vercel → Settings →
Environment Variables, Environment: Production): `ILG_WEBAPP_URL`,
`ILG_API_TOKEN`, `ILG_SHEET_ID`. Jangan menulis nilai aslinya di repo ini.

## Alur Kerja Git

> Perubahan kode selalu lewat branch, bukan langsung ke `main`.

```powershell
git checkout -b feature/nama-fitur
# kerjakan perubahan...
git status
git diff
git add .
git commit -m "feat: deskripsi singkat perubahan"
git push -u origin feature/nama-fitur
```

Lalu buat Pull Request di GitHub, review, dan merge ke `main` setelah sesuai.

## Keamanan

- `config.js` dan semua kredensial **dilarang** masuk Git (sudah di-`.gitignore`).
- Folder `cadangan/` adalah backup lokal dan tidak ikut ter-commit.
- Gunakan data dummy bila meminta bantuan debugging/analisis error.
