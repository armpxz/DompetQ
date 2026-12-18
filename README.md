# DompetQ

Aplikasi Android pencatatan keuangan pribadi dengan pilihan mata uang tampilan, tersedia dalam
6 bahasa (Indonesia, English, Melayu, Español, 中文， 日本語）. Ringan,
data keuangan tersimpan lokal di HP dan tetap bisa dipakai offline —
tanpa server DompetQ dan tanpa akun DompetQ. Internet dipakai untuk memeriksa dan mengunduh versi terbaru dari
GitHub Releases langsung di dalam aplikasi, termasuk pemeriksaan berkala
untuk notifikasi pembaruan bila kamu mengizinkannya, dan — hanya bila
kamu mengaktifkannya — untuk Sinkron otomatis terenkripsi ke repo GitHub
privat milikmu sendiri.

build with 💕 by [Aliffatur](https://github.com/armpxz/DompetQ)

**Versi 1.7.2** — DompetQ adalah aplikasi baru (package `com.dompetq.app`).

## Fitur

- **Saldo saat ini** dari saldo awal + seluruh pemasukan − pengeluaran
- **Pilihan tema** di Pengaturan → Tampilan dengan pratinjau mini:
  Sistem, Bawaan Terang, Bawaan Gelap, **Anime** (pastel bintang/awan/garis
  kecepatan orisinal, tanpa aset franchise), Sakura, Cyberpunk, Samudra,
  Hutan, Senja, dan Galaksi. Tema berlaku di semua halaman, grafik, dialog,
  dan widget layar utama; pilihan lama terang/gelap/sistem dipertahankan
- **Palet tema mudah dibaca** (v1.5.1): kartu solid berbatas jelas, teks
  sekunder lebih tegas, gradasi header/saldo diperdalam, dan warna
  pemasukan vs pengeluaran dipisahkan tegas di semua tema dan widget
- **Ikon menyesuaikan tema** (v1.6.0): tiap tema punya gaya ikon sendiri
  sesuai namanya — Anime bintang/awan, Sakura bunga sakura, Cyberpunk neon,
  Samudra ombak, Hutan daun, Senja matahari, Galaksi planet/bintang, dan
  Terang/Gelap/Sistem bersih netral. Gaya itu tampil di pemilih tema, tab
  bawah, bingkai/badge ikon kategori & target tabungan, ikon pengaturan,
  tombol +, dan ikon header/label widget. Ikon kategori/target pilihanmu
  tidak diganti jenisnya; hanya bingkai, latar, badge, dan warnanya yang
  mengikuti tema
- **Pilihan mata uang** di Pengaturan → Keuangan: IDR (Rp), USD ($), EUR (€),
  GBP (£), JPY (¥), SGD (S$), MYR (RM), CNY (¥), dan AUD (A$), dengan format
  simbol/pemisah/desimal mengikuti mata uang dan bahasa aplikasi. Mengganti
  mata uang **hanya mengubah simbol dan format tampilan** — nominal tersimpan
  tidak berubah dan **tidak dikonversi dengan kurs** (tidak ada pengambilan
  kurs dari internet)
- **Sinkron otomatis** (v1.7.0, opsional, mati secara bawaan) di
  Pengaturan → Data: data dienkripsi di perangkat dengan kata sandi
  sinkron pilihanmu (PBKDF2-SHA256 210.000 iterasi → AES-GCM 256), lalu
  salinan terenkripsinya (`data.enc.json`) disimpan di repo GitHub
  **privat** milikmu (`armpxz/DompetQ-data`) lewat GitHub Contents API
  memakai token khusus repo itu. Saat aplikasi dibuka data terbaru
  ditarik; setiap perubahan diunggah otomatis (debounce ±3 detik).
  Bila data berubah di dua perangkat bersamaan, aplikasi meminta kamu
  memilih data mana yang menang — tidak pernah menimpa diam-diam.
  Token dan kata sandi sinkron hanya tersimpan di perangkat
  (`dompetq_sync_v1`, terpisah dari data utama), tidak ikut terenkripsi
  ke cloud, dan tidak masuk Backup JSON. Tanpa kata sandi itu isi
  salinan di cloud tidak bisa dibaca siapa pun
- **Kebijakan Privasi** di Pengaturan → Tentang dan di [PRIVACY.md](PRIVACY.md): data lokal di perangkat, tanpa akun/iklan/pelacakan, internet untuk pembaruan dari GitHub dan sinkron terenkripsi opsional ke repo privat milikmu
- **Bahasa menyeluruh** 6 bahasa: nama kategori bawaan diterjemahkan di semua
  tempat termasuk formulir edit kategori, tanpa menimpa nama tersimpan saat
  disimpan tanpa diubah; nama kategori buatan pengguna tetap apa adanya
- **Catat, ubah, hapus transaksi** pemasukan dan pengeluaran
- **Titik ribuan di nominal** (v1.6.1): kolom jumlah transaksi, budget,
  target/setoran tabungan, dan saldo awal tampil berformat saat diketik
  (mis. `50000` menjadi `50.000`) dan saat dibuka untuk diubah; nilai
  yang tersimpan tetap angka murni tanpa pemisah
- **Budget bulanan per kategori** dengan progress bar, peringatan kuning saat
  terpakai ≥80% dan merah saat melewati batas, plus salin budget bulan lalu, dan edit kategori budget (nama, ikon, warna) langsung dari tab Budget
- **Kategori** pemasukan & pengeluaran yang bisa ditambah/diubah/dihapus,
  lengkap dengan pilihan ikon dan warna
- **Grafik donut** pengeluaran per kategori bulan berjalan
- **Grafik batang** pemasukan vs pengeluaran dengan pilihan waktu:
  minggu ini, bulan ini, 3 bulan terakhir, 6 bulan terakhir, atau tahun
  ini, lengkap dengan total pemasukan, total pengeluaran, dan
  surplus/defisit rentang terpilih
- **Pencarian dan filter** transaksi berdasarkan jenis atau kategori
- **Navigasi antarbulan** untuk melihat riwayat bulan-bulan sebelumnya
- **Target tabungan** dengan setoran/penarikan dan riwayatnya, progres,
  tenggat, saran sisihan per bulan, dan ringkasan target terdekat — setoran
  tabungan dicatat terpisah dan tidak mengurangi saldo utama
- **Ekspor CSV** dan **backup JSON** (termasuk data target tabungan) lewat
  menu berbagi Android sebagai file sungguhan dengan nama file yang benar
- **Pembaruan dalam aplikasi**: Pengaturan → Tentang → **Cek pembaruan**
  memeriksa release terbaru di GitHub, menampilkan catatan rilis dan ukuran
  file, lalu mengunduh dan membuka installer Android langsung dari aplikasi
  tanpa membuka browser
- **Widget layar utama** yang bisa diubah ukurannya (sekitar 2×2, 4×2,
  dan 4×4): saldo saat ini, pemasukan/pengeluaran dan surplus/defisit
  bulan ini, budget yang paling dekat habis beserta sisa dan progresnya,
  dan (ukuran besar) target tabungan terdekat dengan progresnya. Tombol
  **+ Masuk** dan **+ Keluar** langsung membuka form catat transaksi
  dengan jenis terpilih; mengetuk saldo membuka Ringkasan, bagian budget
  membuka tab Budget, dan target tabungan membuka tab Tabungan. Teks
  widget mengikuti bahasa, tema, dan mata uang aplikasi; bila **Sembunyikan saldo**
  aktif, semua nominal di widget disamarkan. Cara menambahkannya:
  tekan lama area kosong layar utama → **Widget** → **DompetQ** → seret
  ke layar utama, lalu ubah ukurannya sesuai kebutuhan
- **Notifikasi lokal** (Pengaturan → Notifikasi, saklar per jenis):
  pembaruan aplikasi, peringatan budget saat mencapai 80% dan saat
  terlampaui, dan pengingat tenggat target tabungan. Ini **bukan push
  server/FCM**: aplikasi sendiri memeriksa secara berkala tiap ±12 jam
  memakai JobScheduler Android (job pembaruan butuh jaringan, pengingat
  budget/tabungan dievaluasi lokal dari data di HP). Saat pertama kali dibuka setelah install, aplikasi
  menampilkan penjelasan singkat lalu meminta izin notifikasi Android
  13+ (boleh dilewati; saklarnya tetap bisa diubah kapan saja di
  Pengaturan → Notifikasi). Izin yang
  dipakai: `INTERNET` dan `ACCESS_NETWORK_STATE` (cek/unduh pembaruan),
  `REQUEST_INSTALL_PACKAGES` (install pembaruan), `POST_NOTIFICATIONS`
  (menampilkan notifikasi), dan `RECEIVE_BOOT_COMPLETED` (jadwal
  pemeriksaan bertahan setelah HP restart). Data keuangan tetap lokal;
  internet hanya untuk cek/unduh update dan, bila kamu mengaktifkannya,
  sinkron terenkripsi ke repo GitHub privat milikmu sendiri

## Struktur proyek

```
.
├── app/src/main/
│   ├── AndroidManifest.xml
│   ├── assets/index.html          # Seluruh tampilan & logika aplikasi (HTML/CSS/JS)
│   ├── java/com/dompetq/app/MainActivity.java   # WebView + jembatan berbagi file & pembaruan
│   ├── java/com/dompetq/app/NotificationHelper.java  # Notifikasi lokal & penjadwalan berkala
│   ├── java/com/dompetq/app/NotificationJobService.java  # Job 12 jam: cek update & pengingat
│   ├── java/com/dompetq/app/ShareFileProvider.java  # Provider file backup/CSV/APK update
│   ├── java/com/dompetq/app/DompetQWidgetProvider.java  # Widget layar utama
│   └── res/                       # Ikon, tema, layout & metadata widget
├── build.sh                       # Skrip build APK (tanpa Gradle)
├── test/                          # Tes logika aplikasi (Node.js + jsdom)
└── .github/workflows/build-apk.yml  # Build APK otomatis di GitHub Actions
```

Package: `com.dompetq.app` · minSdk 24 (Android 7.0) · targetSdk 34

## Cara build

Butuh **JDK 17** dan **Android SDK** (platform + build-tools). Build memakai
`aapt2`, `javac`, `d8`, `zipalign`, dan `apksigner` langsung, tanpa Gradle.

```bash
export JAVA_HOME=/path/ke/jdk17        # sesuaikan
export ANDROID_HOME=/path/ke/android-sdk
chmod +x build.sh
./build.sh
```

Hasilnya `DompetQ.apk` di folder ini, sudah ditandatangani dan terverifikasi.
Skrip otomatis mencari build-tools dan platform yang terpasang (mengutamakan
build-tools 34.0.0 dan android-34).

### Build otomatis di GitHub

Setiap push ke branch `main`, GitHub Actions menjalankan workflow
**Build APK**, mengunggah hasilnya sebagai artifact bernama
`DompetQ-apk`, lalu mempublikasikan **release** sesuai versi di
`build.sh` (mis. `v1.7.0`) dengan `DompetQ.apk` terlampir — release
inilah yang dibaca fitur **Cek pembaruan** di aplikasi. Bila release
versi itu sudah ada, APK-nya diperbarui. Workflow juga bisa dijalankan
manual lewat tombol **Run workflow**.

## Tes

```bash
cd test
npm install
npm test
```

Tes memeriksa perhitungan saldo, total bulanan, grafik, budget, target
tabungan (buat target, setor, tarik, riwayat, dan penolakan penarikan
melebihi terkumpul), tambah/ubah/hapus transaksi dan kategori, serta
logika pembaruan dalam aplikasi (perbandingan versi dan panel update
dengan bridge Android tiruan), serta saklar notifikasi dan payload
sinkronisasi notifikasi dan widget ke native (saldo, bulan ini, budget,
target terdekat, sembunyikan saldo, keadaan kosong, bahasa), aksi
peluncuran dari widget, serta Sinkron otomatis (enkripsi/dekripsi
bolak-balik, pull data cloud lebih baru, push dengan sha, konflik, dan
kata sandi salah, dengan fetch + WebCrypto tiruan), memakai data contoh.

## Catatan keystore

APK ditandatangani dengan **keystore permanen** yang sama untuk semua
rilis, supaya versi baru bisa menimpa (update) versi lama tanpa menghapus
data. Keystore-nya tersimpan terenkripsi (AES-256, PBKDF2) di
`signing/keystore.jks.enc.b64`; kata sandinya hanya ada sebagai secret
GitHub Actions `DOMPETQ_KEYSTORE_PASSWORD`, dan workflow mendekripsinya
menjadi `keystore.jks` sebelum build. Bila secret belum diatur, build
di CI sengaja digagalkan daripada membuat keystore baru. Untuk build
lokal, `build.sh` membuat `keystore.jks` otomatis saat build pertama
dan memakainya ulang berikutnya. File keystore mentah **tidak**
disertakan di repo ini dan sudah masuk `.gitignore` — jangan pernah
mengunggahnya ke GitHub; yang boleh ada di repo hanya versi terenkripsi. APK yang dibangun dengan keystore berbeda tidak
bisa menimpa APK lama; aplikasi lama harus dihapus dulu (cadangkan data
lewat Backup JSON sebelum menghapus).

## Lisensi

[MIT](LICENSE)
