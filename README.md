# Rumah Tambi — Three.js starter

Starter aplikasi eksplorasi 3D untuk file Blender yang sudah diekspor ke GLB.

## 1. Letakkan model

Salin file GLB ke:

`public/models/RumahTambi.glb`

Pastikan nama lengkap filenya `RumahTambi.glb`. Windows mungkin menyembunyikan ekstensi file; aktifkan **View / Tampilan → Show / Tampilkan → File name extensions / Ekstensi nama file** untuk memeriksanya.

## 2. Instal dan jalankan

Buka terminal VS Code pada folder proyek ini (folder yang berisi `package.json`), lalu jalankan:

```bash
npm install
npm run dev
```

Buka alamat lokal yang ditampilkan Vite, biasanya `http://localhost:5173`.

## 3. Build untuk pengujian produksi

```bash
npm run build
npm run preview
```

## Fitur yang sudah disiapkan

- Memuat `RumahTambi.glb` dengan GLTFLoader.
- Kamera orbit, zoom, dan pan melalui OrbitControls.
- Tombol tampak depan, samping, belakang, atas, reset, dan layar penuh (tidak memerlukan numpad).
- Pencahayaan siang dasar dengan ambient/hemisphere dan directional fill; real-time shadows dimatikan agar lebih ringan.
- Panel hover dan klik objek dengan deskripsi berdasarkan nama objek/parent yang terbaca dari GLB.
- Jika metadata deskripsi sudah diekspor dari Blender melalui `userData`/glTF extras, aplikasi akan mengutamakannya.

## Catatan penting

Pemetaan hover berdasarkan nama merupakan fallback heuristik. Objek yang nama mesh-nya terlalu generik mungkin hanya menampilkan nama mesh. Untuk deskripsi yang akurat per objek, nama objek di Blender perlu konsisten atau metadata `infoTitle`, `infoCategory`, `infoDescription`, dan `facts` perlu diekspor ke glTF extras.
