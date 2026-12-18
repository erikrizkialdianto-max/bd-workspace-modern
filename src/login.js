/* Halaman login - tanpa inline script agar CSP tetap ketat. */
const form = document.getElementById('loginForm');
const input = document.getElementById('password');
const pesan = document.getElementById('pesan');
const tombol = document.getElementById('masuk');

function nextAman() {
  const next = new URLSearchParams(location.search).get('next') || '/';
  // Hanya izinkan path internal, cegah open redirect.
  if (!next.startsWith('/') || next.startsWith('//')) return '/';
  return next;
}

function tampilkan(teks, jenis) {
  if (!pesan) return;
  pesan.textContent = teks || '';
  pesan.className = 'pesan' + (jenis ? ' ' + jenis : '');
}

/* Bila sesi masih aktif, langsung lanjut. */
fetch('/api/session', { credentials: 'same-origin', cache: 'no-store' })
  .then(r => { if (r.ok) location.replace(nextAman()); })
  .catch(() => {});

if (form) {
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const password = input ? input.value : '';
    if (!password) {
      tampilkan('Kata sandi wajib diisi.', 'err');
      return;
    }
    tombol.disabled = true;
    tampilkan('Memeriksa...', 'wait');
    try {
      const r = await fetch('/api/login', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ password })
      });
      if (r.ok) {
        location.replace(nextAman());
        return;
      }
      if (r.status === 429) {
        tampilkan('Terlalu banyak percobaan. Tunggu beberapa menit.', 'err');
      } else if (r.status === 503) {
        tampilkan('Server belum dikonfigurasi. Hubungi administrator.', 'err');
      } else {
        tampilkan('Kata sandi salah.', 'err');
      }
    } catch (err) {
      tampilkan('Tidak dapat menghubungi server.', 'err');
    } finally {
      tombol.disabled = false;
    }
  });
}
