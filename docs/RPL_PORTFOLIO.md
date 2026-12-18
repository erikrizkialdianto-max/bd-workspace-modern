# Portofolio RPL — BD Workspace (Bukti Pendukung Asesmen)

Dokumen ini memetakan klaim pada Matriks Evaluasi Diri RPL S1 Teknologi
Informasi (STIMATA) ke artefak nyata di repository ini, khususnya untuk
mata kuliah yang buktinya perlu diperkuat. Penilaian SKS sepenuhnya berada
pada asesor; dokumen ini hanya indeks bukti.

## Sistem Cerdas (klaim 4 SKS) — bukti otomasi pipeline data

| Bukti | Lokasi |
|---|---|
| Endpoint penerimaan sinkronisasi KPI (batch, token bearer, idempotent) | `api/kpi-sync.js` |
| Backend Google Apps Script: pemetaan & perapihan tabel Sheet | `apps-script/Code.gs` |
| Otomasi sinkronisasi folder deploy | `tools/sync-deploy.js` |
| Penjaga deploy: pemindaian rahasia sebelum rilis | `tools/guard-deploy.js` |

## Kecerdasan Artifisial (klaim 2 SKS) — bukti pendukung terbatas

Repository ini **tidak** memuat model LLM. Klaim pada mata kuliah ini
ditopang bukti pendukung berupa otomasi pipeline data di atas dan
pengalaman integrasi layanan AI pada pekerjaan lain (di luar repo ini).
Bagian ini dinilai apa adanya oleh asesor.

## Etika Profesi & Keamanan (klaim terkait) — bukti perlindungan data

| Bukti | Lokasi |
|---|---|
| Pemindaian rahasia sebelum deploy (mencegah kebocoran token/ID Sheet) | `tools/guard-deploy.js` |
| Mode proxy server-side: kredensial hanya di server, browser hanya memanggil `/api/sheet` dan `/api/tables` | `api/sheet.js`, `api/tables.js`, `lib/` |
| Autentikasi sesi serverless | `api/login.js`, `api/session.js`, `api/logout.js` |

## MK Pilihan Konsentrasi Software Development (klaim 6 SKS @ 2 SKS)

Diperinci menjadi tiga kompetensi terukur dengan artefak berikut:

1. **Pengembangan Serverless API** — `api/kpi-sync.js`, `api/sheet.js`,
   `api/tables.js` (autentikasi token, batch, idempotency).
2. **Testing & Penjaminan Kualitas** — `tests/utils.test.js` (27 unit
   test) dan `tools/check-syntax.js` (pemeriksaan sintaks semua modul).
3. **Otomasi & Alur Rilis** — `tools/sync-deploy.js`,
   `tools/guard-deploy.js`, dan skrip `deploy:prod` di `package.json`.

## Analitik Data (klaim terkait) — bukti visualisasi

Halaman dashboard dan KPI (`src/views/dashboard.js`, `src/views/kpi.js`)
menampilkan rekap data operasional dan KPI CakraHR dari tab
`KPI_CakraHR` pada Google Sheet.
