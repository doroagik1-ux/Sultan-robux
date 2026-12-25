# Panduan Setup Worker Stocker (Termux / PC)

Catatan ini merangkum cara pasang dan menjalankan worker pengirim Robux otomatis di HP Android (Termux), PC, atau VM untuk repo `https://github.com/doroagik1-ux/Sultan-robux.git`.

Untuk cookie `.ROBLOSECURITY` akun Stocker, ada dua opsi penyimpanan yang bisa dipilih:

1. Simpan lokal di `.env` perangkat worker. Dengan cara ini, cookie tidak pernah keluar dari HP/PC yang menjalankan worker. Server Vercel dan Supabase sama sekali tidak menyimpan cookie.
2. Simpan lewat form di `/admin` (tab Stocker). Cookie dienkripsi AES-256-GCM di server, lalu diambil worker untuk divalidasi dan dipakai langsung dari IP lokal HP.

Jika keduanya sama-sama terisi untuk satu akun Stocker, worker otomatis memakai cookie lokal di `.env`.

## Gambaran Singkat Alurnya

Begitu pembeli selesai bayar QRIS atau Virtual Account di `sultanrobux.my.id`, webhook pembayaran menandai pesanan lunas lalu memilih akun Stocker yang sedang online dengan stok dan limit cukup. Pesanan lalu masuk ke antrean database.

Worker di Termux mengecek antrean setiap beberapa detik, menjalankan transfer Robux 0% fee ke akun pembeli, lalu mengubah status pesanan jadi Selesai. Stok akun Stocker terpotong sekali dan pembeli langsung menerima notifikasi.

## 1. Siapkan Termux di HP Android

Jangan pakai Termux dari Play Store karena versinya sudah lama dan paketnya sering gagal diperbarui. Ambil APK resminya dari salah satu sumber berikut:

- GitHub Releases (disarankan): https://github.com/termux/termux-app/releases (pilih `arm64-v8a.apk`, atau `universal.apk` jika ragu)
- F-Droid: https://f-droid.org/packages/com.termux/

Setelah terpasang, atur baterai Android supaya Termux tidak dimatikan sistem saat layar mati. Masuk ke **Pengaturan -> Aplikasi -> Termux -> Baterai**, lalu pilih **Tidak dibatasi (Unrestricted)**. Pastikan juga data latar belakang aktif dan penghemat data dimatikan.

Buka Termux, lalu install paket yang dibutuhkan:

```bash
pkg update -y && pkg upgrade -y
pkg install -y nodejs git tmux nano
```

Aktifkan wake-lock agar proses Node.js tidak tidur saat HP dikunci:

```bash
termux-wake-lock
```

## 2. Clone Repo dari GitHub

Jika repo `https://github.com/doroagik1-ux/Sultan-robux.git` bersifat privat, login dulu dari Termux sebelum clone. Ada dua cara yang bisa dipakai.

### Pakai GitHub CLI (`gh`)

Cara ini paling praktis karena tidak perlu salin token secara manual:

```bash
pkg install -y gh
gh auth login
```

Ikuti prompt yang tampil: pilih `GitHub.com`, lalu `HTTPS`, ketik `Y`, dan pilih `Login with a web browser`. Salin kode 8 karakter yang muncul, buka tautannya di browser HP, lalu klik **Authorize**.

Setelah login selesai, clone repo-nya:

```bash
gh repo clone doroagik1-ux/Sultan-robux
cd ~/Sultan-robux
```

### Pakai Personal Access Token (PAT)

Jika lebih nyaman pakai `git clone` biasa:

1. Buka GitHub -> **Settings -> Developer settings -> Personal access tokens -> Fine-grained tokens -> Generate new token**.
2. Pada bagian akses repo, pilih **Only select repositories** lalu pilih `Sultan-robux`.
3. Pada **Repository permissions -> Contents**, ubah menjadi **Read-only**. Buat tokennya dan salin nilai `github_pat_...`.
4. Kembali ke Termux dan jalankan:

```bash
git config --global credential.helper store
git clone https://github.com/doroagik1-ux/Sultan-robux.git
```

Saat diminta username, masukkan username GitHub yang punya akses ke repo (misalnya `doroagik1-ux`). Saat diminta password, tempel token `github_pat_...` lalu tekan Enter (di terminal karakter password memang tidak ditampilkan).

Masuk ke folder project:

```bash
cd ~/Sultan-robux
```

Jika suatu saat ada pembaruan kode, cukup jalankan `cd ~/Sultan-robux && git pull`.

## 3. Ambil Cookie `.ROBLOSECURITY`

Gunakan akun Roblox khusus stok toko yang sudah bisa transfer Robux, bukan akun pribadi. Satu hal penting: setelah menyalin cookie, **jangan klik Log Out**. Tutup saja tab atau jendela browsernya, karena tombol Log Out langsung mematikan sesi cookie (`401`).

### Dari PC / Laptop (lebih mudah)

1. Buka jendela Incognito/Private di Chrome, Edge, atau Brave.
2. Login ke `https://www.roblox.com` memakai akun Stocker.
3. Tekan `F12` lalu buka tab **Application** (di Firefox namanya **Storage**).
4. Pilih **Cookies -> `https://www.roblox.com`**, klik baris `.ROBLOSECURITY`, lalu salin seluruh isi kolom **Value** (diawali `_|WARNING:-DO-NOT-SHARE-THIS...`).
5. Tutup jendela Incognito tanpa Log Out.

### Dari HP Android

Chrome bawaan Android menyembunyikan cookie `HttpOnly`, jadi tidak bisa diambil dari sana. Gunakan **Kiwi Browser** atau **Mises Browser** yang punya Developer Tools, lalu buka **Developer Tools -> Application -> Cookies -> `https://www.roblox.com`**, salin nilai `.ROBLOSECURITY`, dan tutup tab tanpa Log Out.

Tips supaya sesi lebih awet: usahakan login dan jalankan worker dari jaringan yang sama. Wi-Fi rumah umumnya jauh lebih stabil dibanding paket data seluler yang IP-nya sering berubah.

## 4. Hubungkan Akun Stocker & Buat Bridge Key

1. Masuk ke `https://sultanrobux.my.id/admin`, lalu buka tab **Stocker**.
2. Di bagian **Hubungkan Akun Stocker**, ketik username Roblox akun Stocker lalu klik **Cek Akun**. Isi saldo awal beserta limit harian dan bulanannya, kemudian klik **Hubungkan Akun Stocker**.
3. Gulir ke kartu **Worker Lokal Otomatis**, beri nama perangkat (contoh: `Worker Termux Utama`), lalu klik **Buat Bridge Key**.
4. Segera salin kunci `sltn_rbx_...` yang muncul dan simpan baik-baik, karena kunci ini cuma tampil sekali.

## 5. Atur `.env` dan Pasang Cookie

Di Termux, salin template `.env` terlebih dahulu:

```bash
cd ~/Sultan-robux
cp scripts/stocker-worker/.env.example scripts/stocker-worker/.env
nano scripts/stocker-worker/.env
```

Selanjutnya pilih salah satu cara di bawah.

### Opsi A: Cookie disimpan lokal di `.env` Termux

Isi `scripts/stocker-worker/.env` seperti ini:

```env
SULTAN_API_URL=https://sultanrobux.my.id
SULTAN_BRIDGE_KEY=sltn_rbx_tempel_bridge_key_di_sini
WORKER_LABEL=Termux HP Utama

POLL_INTERVAL_MS=2500
DELAY_BETWEEN_MS=2500

USE_ADMIN_COOKIES=false
ROBLOX_COOKIE_NamaStocker="_|WARNING:-DO-NOT-SHARE-THIS..."
```

Jika memakai lebih dari satu akun Stocker, tambahkan baris baru dengan pola `ROBLOX_COOKIE_NamaStocker2="..."`, atau pakai format JSON di `ROBLOX_COOKIES_JSON='{"UserId1":"cookie1","UserId2":"cookie2"}'`.

Untuk menyimpan di `nano`, tekan `CTRL + O`, tekan `Enter`, lalu keluar dengan `CTRL + X`.

### Opsi B: Tempel cookie lewat panel `/admin`

Dengan cara ini, file `scripts/stocker-worker/.env` cukup diisi koneksi dan `USE_ADMIN_COOKIES=true`:

```env
SULTAN_API_URL=https://sultanrobux.my.id
SULTAN_BRIDGE_KEY=sltn_rbx_tempel_bridge_key_di_sini
WORKER_LABEL=Termux HP Utama

POLL_INTERVAL_MS=2500
DELAY_BETWEEN_MS=2500
USE_ADMIN_COOKIES=true
```

Simpan (`CTRL + O`, `Enter`, `CTRL + X`), lalu:

1. Buka `https://sultanrobux.my.id/admin` -> tab **Stocker**.
2. Di kartu akun Stocker, klik **Sesi Cookie** (atau **Ganti Cookie** jika ingin memperbarui), tempel nilai `.ROBLOSECURITY`, lalu klik **Simpan Cookie**.
3. Awalnya status akun akan bertuliskan `Menunggu Cek Worker`. Ini normal karena server Vercel tidak menghubungi Roblox langsung. Begitu worker di Termux dijalankan, status otomatis berubah menjadi `Cookie Valid` dan saldo live Roblox ikut muncul.

## 6. Tes Koneksi dan Jalankan Worker

Sebelum dijalankan terus-menerus, cek dulu koneksinya memakai flag `--check`. Perintah ini tidak mengirim Robux, hanya memastikan Bridge Key, cookie, saldo, dan limit terbaca normal:

```bash
cd ~/Sultan-robux
node scripts/stocker-worker/index.mjs --check
```

Jika konfigurasi sudah benar, output-nya kira-kira seperti ini:

```text
[15:02:10 WIB] [OK] @NamaStocker (ID 123456789) [admin_panel] | Saldo: 10.500 R$ | Limit per-kirim: 5000 | Harian: 5000 | Bulanan: 10000
[15:02:11 WIB] [OK] Hasil cek saldo & status cookie berhasil disinkronkan ke Panel Admin.
```

Setelah hasil cek aman, jalankan di dalam `tmux` supaya tetap hidup meski jendela Termux ditutup:

```bash
cd ~/Sultan-robux
termux-wake-lock
tmux new -s sultan-worker "node scripts/stocker-worker/index.mjs"
```

Beberapa perintah `tmux` yang akan sering dipakai:

- Keluar dari tampilan log tanpa mematikan worker: tekan `CTRL + B`, lepas, lalu tekan `D`.
- Buka lagi log worker yang sedang berjalan: `tmux attach -t sultan-worker`
- Matikan worker: masuk dengan `tmux attach -t sultan-worker`, lalu tekan `CTRL + C`.
- Restart worker setelah mengubah `.env`:

```bash
tmux kill-session -t sultan-worker
tmux new -s sultan-worker "node scripts/stocker-worker/index.mjs"
```

## 7. Jika Muncul Status Kendala di `/admin`

**`Worker Offline`**
Biasanya terjadi jika Termux tertutup, HP kehabisan baterai atau sinyal, atau tidak ada heartbeat lebih dari 45 detik. Pesanan yang sudah lunas tetap aman menunggu di database. Nyalakan ulang worker di Termux dan antrean akan langsung diproses.

**`Cookie Kedaluwarsa (401)`**
Sesi `.ROBLOSECURITY` habis, akun sempat di-logout, atau IP berubah terlalu jauh. Ambil cookie baru seperti di langkah 3, lalu perbarui lewat tombol **Ganti Cookie** di `/admin` (atau edit `.env` lalu restart worker).

**`Menunggu Verifikasi` (`403` atau Timeout)**
Roblox meminta verifikasi tambahan atau koneksi sempat putus tepat saat proses transfer berjalan. Antrean akun ini sengaja dijeda sementara supaya tidak terjadi pengiriman ganda. Cek dulu halaman **My Transactions** di akun Stocker: jika Robux ternyata sudah masuk ke pembeli, klik **Konfirmasi Terkirim**. Jika belum masuk, klik **Tandai Batal (Belum Masuk)** terlebih dahulu, baru klik **Kirim Ulang (Retry)**.

**`Pengiriman Otomatis Gagal`**
Transfer ditolak sebelum berjalan, misalnya karena saldo kurang, limit harian/bulanan habis, atau username pembeli tidak ditemukan. Bereskan penyebabnya dulu (misalnya isi stok), lalu klik **Kirim Ulang (Retry)**.
