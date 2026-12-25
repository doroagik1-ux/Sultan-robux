# Local Stocker Worker (Termux / PC / VM)

Worker Node.js ESM tanpa dependensi npm eksternal untuk mengeksekusi transfer web Robux 0% fee saat pesanan lunas di Sultan Store.

## 1. Persiapan Termux (Android)

1. Install Termux versi resmi dari GitHub Releases atau F-Droid (bukan Play Store lama).
2. Di Pengaturan Android -> Aplikasi -> Termux -> Baterai, pilih **Tidak dibatasi (Unrestricted)** dan aktifkan Data Latar Belakang.
3. Install paket dasar dan aktifkan wake-lock:
   ```bash
   pkg update -y && pkg upgrade -y
   pkg install -y nodejs git tmux nano
   termux-wake-lock
   ```

## 2. Konfigurasi `.env`

```bash
cp scripts/stocker-worker/.env.example scripts/stocker-worker/.env
nano scripts/stocker-worker/.env
```

Isi `SULTAN_API_URL` (`https://sultanrobux.my.id`) dan `SULTAN_BRIDGE_KEY` (buat di `/admin` -> tab Stocker -> Buat Bridge Key), lalu pilih mode cookie:
- **Mode 1 (lokal):** isi `ROBLOX_COOKIE_<Username>` atau `ROBLOX_COOKIES_JSON`, dan set `USE_ADMIN_COOKIES=false`.
- **Mode 2 (vault `/admin`):** biarkan `USE_ADMIN_COOKIES=true` dan tempel cookie lewat tombol Sesi Cookie di `/admin`.

## 3. Tes & Jalankan

Cek validasi cookie, saldo live, dan limit tanpa mengirim Robux:
```bash
node scripts/stocker-worker/index.mjs --check
```

Jalankan 24 jam di dalam `tmux`:
```bash
tmux new -s sultan-worker "node scripts/stocker-worker/index.mjs"
```

Lihat log kapan saja dengan `tmux attach -t sultan-worker` (detach: `CTRL + B` lalu `D`).

## Penanganan Anti Kirim Ganda

Worker memproses satu job per akun Stocker pada satu waktu. Jika Roblox mengembalikan `403 Challenge` atau koneksi putus saat `process-transfer`, job tidak diulang otomatis dan langsung pindah ke status `Menunggu Verifikasi`. Admin menerima notifikasi FCM untuk mengecek My Transactions di Roblox lalu memilih **Konfirmasi Terkirim** atau **Tandai Batal** di `/admin`.
