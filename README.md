# Rumah Tambi — Interactive 3D Exploration

**Final Project Grafika Komputer · Kelas A · Kelompok 9**  
**Institut Teknologi Sepuluh Nopember (ITS)**

Rumah Tambi adalah proyek dokumentasi arsitektur dan budaya Sulawesi Tengah dalam bentuk kawasan 3D interaktif. Model lingkungan dan bangunan disiapkan menggunakan **Blender**, kemudian diintegrasikan ke aplikasi web menggunakan **JavaScript dan Three.js** agar pengguna dapat melihat kawasan dari beberapa sudut, memeriksa elemen arsitektur, dan membaca informasi objek.

> **Catatan distribusi aset:** Tidak seluruh file proyek disimpan di GitHub karena jumlah aset dan ukuran file keseluruhannya besar. File Blender utama serta folder lengkap aplikasi Three.js disediakan melalui Google Drive. Tautan unduhan resmi proyek dicantumkan di bagian [Aset dan file proyek](#aset-dan-file-proyek).

---

## Daftar isi

- [Tujuan proyek](#tujuan-proyek)
- [Teknologi](#teknologi)
- [Isi dan objek kawasan](#isi-dan-objek-kawasan)
- [Fitur aplikasi](#fitur-aplikasi)
- [Kontrol](#kontrol)
- [Persyaratan](#persyaratan)
- [Cara menjalankan](#cara-menjalankan)
- [Aset dan file proyek](#aset-dan-file-proyek)
- [Sumber aset dan referensi](#sumber-aset-dan-referensi)
- [Status pengembangan](#status-pengembangan)
- [Identitas proyek](#identitas-proyek)

## Tujuan proyek

Proyek ini bertujuan untuk:

1. Menampilkan rekonstruksi visual kawasan permukiman Rumah Tambi dalam lingkungan 3D.
2. Memperlihatkan bentuk arsitektur, struktur rumah panggung, lingkungan, serta elemen budaya Sulawesi Tengah.
3. Menyediakan viewer yang memungkinkan pengguna mengamati model dari beberapa sudut pandang.
4. Menyampaikan informasi edukatif tentang objek melalui fitur hover, pemilihan objek, dan panel deskripsi.

## Teknologi

| Teknologi | Penggunaan |
|---|---|
| Blender 5.3 | Pemodelan, penyusunan scene, material, kamera, dan environment 3D |
| JavaScript | Logika aplikasi web dan interaksi pengguna |
| Three.js | Rendering model 3D, kamera, raycasting, dan interaksi di browser |
| glTF / GLB | Format pertukaran model 3D dari Blender ke aplikasi web |
| Node.js dan npm | Pengelolaan dependency dan server pengembangan lokal |
| Vite | Menjalankan aplikasi web selama pengembangan |

## Isi dan objek kawasan

Scene mencakup beberapa kelompok objek berikut. Bentuk objek budaya merupakan **rekonstruksi edukatif berdasarkan foto dan dokumentasi**, bukan hasil pemindaian artefak asli.

| Kelompok | Objek dan fungsi |
|---|---|
| Arsitektur utama | Empat unit Rumah Tambi, atap A-frame, dinding, pintu, tiang rumah panggung, balok struktur, lantai, dan tangga |
| Interior | Lantai dan dinding kayu, struktur interior, area Rapu/tungku, keranjang, serta perlengkapan rumah tangga |
| Artefak megalitik | Palindo dan Kalamba pada area lingkungan |
| Senjata tradisional | Guma dan Pasatimpo pada area display interior |
| Bangunan pendamping | Bangunan tambahan dalam kawasan permukiman |
| Environment | Lahan/ground, jalur batu, pathway, pagar, gerbang, pepohonan, rumput, semak, dan bebatuan |

## Fitur aplikasi

- **Viewer 3D:** menampilkan kawasan Rumah Tambi dari sudut pandang bebas.
- **Preset kamera:** tampak depan, samping, belakang, atas, dan dalam.
- **Orbit dan zoom:** pengguna dapat memutar pandangan serta memperbesar atau memperkecil model.
- **Informasi objek:** hover atau pemilihan objek menampilkan nama, kategori, deskripsi, dan fakta pendukung yang tersedia pada metadata.
- **Panel informasi:** memberikan penjelasan lebih lengkap tentang elemen arsitektur dan objek budaya.
- **Mode Jalan (FPS):** menyediakan eksplorasi orang pertama dengan kontrol keyboard dan mouse.
- **Interaksi pintu:** daun pintu Rumah Tambi dapat dibuka dan ditutup melalui tombol interaksi ketika target pintu terdeteksi.
- **Navigasi tangga dan interior:** collision/ramp disediakan untuk membantu pemain menaiki tangga dan mengakses interior.
- **Reset dan layar penuh:** mengembalikan tampilan kamera serta memperluas viewer.

## Kontrol

| Kontrol | Fungsi |
|---|---|
| Drag mouse (mode viewer) | Memutar/orbit kamera |
| Scroll mouse | Zoom in / zoom out |
| Klik atau arahkan kursor ke objek | Memilih objek dan menampilkan informasi |
| Tombol **Depan / Samping / Belakang / Atas / Dalam** | Berpindah ke preset sudut pandang |
| Tombol **Jalan** | Mengaktifkan mode first-person |
| **W / A / S / D** | Bergerak maju, kiri, mundur, dan kanan pada mode FPS |
| Mouse (Pointer Lock) | Mengarahkan pandangan pada mode FPS |
| **Shift** | Berlari |
| **Space** | Melompat |
| **E** | Interaksi objek; membuka/menutup pintu saat pintu menjadi target |
| **Esc** | Melepaskan Pointer Lock / keluar dari kontrol pandangan FPS |
| **Reset** | Mengembalikan posisi/pandangan awal |
| **Layar penuh** | Mengaktifkan atau menonaktifkan fullscreen |

> Beberapa kontrol dapat bergantung pada status fokus objek dan dukungan Pointer Lock browser. Klik kembali area viewer apabila browser meminta aktivasi mouse-look.

## Persyaratan

- Windows, macOS, atau Linux.
- Blender 5.3 untuk membuka dan mengedit file model sumber.
- Node.js dan npm untuk menjalankan aplikasi Three.js.
- Browser desktop modern yang mendukung WebGL.
- File model `RumahTambi.glb` tersedia di folder model aplikasi.

## Cara menjalankan

### 1. Unduh folder aplikasi

Unduh folder lengkap Three.js dari tautan Google Drive pada bagian [Aset dan file proyek](#aset-dan-file-proyek), kemudian ekstrak ke lokasi kerja.

### 2. Pastikan model GLB tersedia

Pastikan file model berada di lokasi berikut:

```text
RumahTambi_ThreeJS/
└── public/
    └── models/
        └── RumahTambi.glb
```

Apabila file GLB belum ada, ambil dari folder lengkap Three.js pada Google Drive dan letakkan di lokasi tersebut.

### 3. Instal dependency

Buka terminal pada folder `RumahTambi_ThreeJS`, kemudian jalankan:

```bash
npm install
```

### 4. Jalankan server pengembangan

```bash
npm run dev
```

Buka alamat lokal yang ditampilkan Vite pada terminal. Pada konfigurasi standar proyek, alamatnya biasanya:

```text
http://localhost:5173
```

### 5. Menghentikan server

Kembali ke terminal dan tekan `Ctrl + C`.

## Aset dan file proyek

Karena file sumber Blender, model GLB, serta keseluruhan folder aplikasi terdiri dari banyak aset dan berukuran besar, **tidak semua file dapat dimasukkan ke repositori GitHub atau diunggah langsung ke LMS**. File besar disimpan di Google Drive agar dapat diakses terpisah.

| File / materi | Tautan |
|---|---|
| Repositori GitHub | [FinalProject_Grafkom_RumahTambi_Kelompok9](https://github.com/Rafaelwiratama/FinalProject_Grafkom_RumahTambi_Kelompok9) |
| Folder lengkap aplikasi Three.js | [Google Drive – RumahTambi_ThreeJS](https://drive.google.com/drive/folders/1ONeg8CWddTXS4ZrBZKrxqY5_wUJ6-5-2?usp=sharing) |
| File Blender utama | [Google Drive – RumahTambi.blend](https://drive.google.com/file/d/1w952DH_ZCGiJz8_F2sY7GXzjK9WkH-lm/view?usp=sharing) |
| Folder video presentasi/demo | [Google Drive – Video Final Project](https://drive.google.com/drive/folders/1f39LloUsm_soh6E0c7KfEtsGlS6gK5l6?usp=drive_link) |

**Catatan ukuran:** arsip ZIP keseluruhan yang disiapkan berukuran sekitar **61,6 MB**, sedangkan batas ukuran per file pada halaman pengumpulan myITS Classroom yang ditunjukkan adalah **50 MB**. Oleh karena itu, arsip tersebut belum dapat diunggah sebagai satu file ke LMS. File besar tetap disediakan melalui Google Drive; untuk pengumpulan LMS, siapkan arsip submission yang memenuhi batas 50 MB atau konfirmasikan alternatif tautan Drive kepada dosen/asisten.

## Sumber aset dan referensi

- **Model arsitektur, lingkungan, dan objek 3D:** dibuat dan disusun untuk proyek menggunakan Blender, berdasarkan foto referensi serta dokumentasi arsitektur dan budaya Sulawesi Tengah.
- **Palindo dan Kalamba:** direkonstruksi sebagai objek edukatif berdasarkan dokumentasi megalitik Lembah Bada/Lore Valley. Model bukan hasil pemindaian artefak asli.
- **Guma dan Pasatimpo:** direkonstruksi sebagai objek edukatif berdasarkan dokumentasi senjata tradisional Sulawesi Tengah dan Kaili.
- **Tekstur PBR:** proses pengembangan material merujuk pada aset tekstur Poly Haven, yang menyediakan aset berlisensi CC0. Periksa metadata/berkas tekstur yang benar-benar disertakan sebelum mendistribusikan ulang aset individual.
- **Kode aplikasi:** dikembangkan untuk kebutuhan viewer interaktif menggunakan JavaScript dan Three.js.

## Status pengembangan

Fitur yang telah berhasil ditunjukkan selama pengembangan meliputi pemuatan kawasan GLB di browser, tampilan viewer, preset sudut pandang, panel informasi objek, mode FPS, navigasi tangga, dan animasi buka/tutup pintu.

**Catatan keterbatasan:** collision dan navigasi first-person pada area interior serta transisi keluar-masuk rumah masih memerlukan pengujian dan penyempurnaan lebih lanjut pada beberapa posisi. Kinerja pemuatan juga dipengaruhi ukuran model dan kemampuan perangkat/browser. Karena itu, status proyek didokumentasikan sebagai prototipe interaktif yang telah memiliki fitur utama, bukan aplikasi navigasi yang seluruh kondisi pergerakannya sudah tervalidasi sempurna.

## Identitas proyek

| Keterangan | Detail |
|---|---|
| Mata kuliah | Grafika Komputer |
| Judul | Rumah Tambi — Interactive 3D Exploration |
| Kelas / Kelompok | Kelas A / Kelompok 9 (mengikuti catatan Progress FP 2 terbaru) |
| Institusi | Institut Teknologi Sepuluh Nopember (ITS) |
| Departemen | Teknik Informatika |
| Dosen pengampu | Wijayanti Nurul Khotimah, S.Kom., M.Sc., Ph.D. |
| Anggota yang tercatat dalam dokumentasi progres | Rafael Mulia Wiratama Simarmata — 5025241196 |

> Daftar anggota kelompok lengkap dan pembagian kontribusi mengikuti laporan final kelompok. Lengkapi bagian tersebut di laporan sebelum pengumpulan apabila anggota lain belum tercantum.

---

**Rumah Tambi — Dokumentasi arsitektur dan budaya Sulawesi Tengah dalam lingkungan 3D interaktif.**
