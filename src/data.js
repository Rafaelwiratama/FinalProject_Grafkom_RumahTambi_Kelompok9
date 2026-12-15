export const OBJECTS = [
  {
    id: 'tambi', group: 'Arsitektur', title: 'Rumah Tambi', category: 'Arsitektur tradisional',
    match: /rumah tambi|main tambi|tambi utama|tambi 0[1-9]|duplikasi/i,
    description: 'Rumah Tambi merupakan rumah tradisional masyarakat di wilayah Lore, Sulawesi Tengah. Ciri visual yang paling menonjol adalah bentuk rumah panggung dengan tiang penyangga, denah sederhana, serta atap sangat curam yang mendominasi bangunan dan pada bentuk tradisionalnya dapat sekaligus berfungsi sebagai dinding luar. Model ini menampilkan satu rumah utama dan beberapa unit Tambi dalam susunan permukiman.',
    facts: ['Rumah panggung dengan umpak/pondasi batu', 'Rangka utama menggunakan kayu', 'Atap curam dari bahan alami seperti rumbia atau ijuk'],
    sources: [{ label: 'Indonesia Travel — Rumah Tambi', url: 'https://www.indonesia.travel/id/id/travel-ideas/heritage/tambi-traditional-house' }, { label: 'Buku Kemendikbud — Mengenal Rancang Bangun Rumah Adat', url: 'https://bahasa-dev.kemendikdasmen.go.id/resource/doc/files/48._Isi_dan_Sampul_Mengenal_Rancang_Bangun_Rumah_Adat_di_Indonesia.pdf' }]
  },
  {
    id: 'roof', group: 'Arsitektur', title: 'Atap dan rangka A-frame', category: 'Struktur bangunan',
    match: /atap|roof|a-frame|gable|rangka|shingle|ijuk|rumbia/i,
    description: 'Atap Tambi memiliki kemiringan tajam dan siluet tinggi menyerupai prisma atau piramida. Atap bukan hanya penutup bagian atas; pada bentuk tradisionalnya bidang atap turun jauh dan ikut membentuk selubung/dinding rumah. Dalam model ini, material penutup dan rangka atap diperlihatkan terpisah agar struktur serta lapisan penutupnya mudah dipelajari.',
    facts: ['Bentuk atap menjadi identitas visual utama', 'Penutup tradisional dapat berupa ijuk atau daun rumbia', 'Bubungan dan rangka menopang bidang atap yang curam'],
    sources: [{ label: 'Indonesia Travel — Struktur Rumah Tambi', url: 'https://www.indonesia.travel/id/id/travel-ideas/heritage/tambi-traditional-house' }]
  },
  {
    id: 'stilts', group: 'Arsitektur', title: 'Tiang, umpak, dan kolong', category: 'Struktur bangunan',
    match: /umpak|footing|pondasi|tiang|stilt|kolong|bracing|balok|kaki rumah/i,
    description: 'Rumah Tambi ditinggikan dari permukaan tanah dengan tiang kayu yang bertumpu pada umpak atau batu pondasi. Kolong dan rangka bawah memperlihatkan bagaimana beban lantai disalurkan ke penyangga. Susunan pada model merupakan interpretasi visual terhadap rumah yang sedang direkonstruksi, bukan klaim ukuran hasil pengukuran lapangan.',
    facts: ['Tiang kayu menopang lantai panggung', 'Umpak batu menjadi titik tumpu', 'Balok dan elemen pengaku menghubungkan rangka'],
    sources: [{ label: 'Indonesia Travel — Rumah Tambi', url: 'https://www.indonesia.travel/id/id/travel-ideas/heritage/tambi-traditional-house' }]
  },
  {
    id: 'stairs', group: 'Arsitektur', title: 'Tangga dan akses rumah', category: 'Sirkulasi',
    match: /tangga|ladder|akses|ramp/i,
    description: 'Tangga menghubungkan permukaan tanah dengan lantai rumah panggung. Pada model Rumah Tambi, tangga ditempatkan di sisi bukaan masuk dan menjadi jalur utama menuju ruang dalam. Perhatikan hubungan tinggi lantai, kemiringan tangga, dan ruang bebas di depan pintu.',
    facts: ['Menghubungkan tanah dengan lantai panggung', 'Arah tangga menunjukkan orientasi akses masuk', 'Jalur batu menghubungkan tangga dengan area pekarangan'],
    sources: [{ label: 'Indonesia Travel — Rumah Tambi', url: 'https://www.indonesia.travel/id/id/travel-ideas/heritage/tambi-traditional-house' }]
  },
  {
    id: 'fence', group: 'Lingkungan', title: 'Pagar dan pekarangan', category: 'Lingkungan permukiman',
    match: /pagar|fence|gate|gerbang|gateway|pekarangan|boundary/i,
    description: 'Pagar membatasi pekarangan setiap unit rumah dan membentuk ruang transisi antara area privat rumah dengan jalur bersama. Dalam rancangan permukiman ini, pagar, gerbang, dan pathway ditampilkan untuk menjelaskan hubungan antarrumah serta sirkulasi pengunjung.',
    facts: ['Menandai batas pekarangan', 'Gerbang menghubungkan pekarangan dengan pathway', 'Jalur antar-rumah dirancang agar mudah dibaca saat eksplorasi'],
    sources: []
  },
  {
    id: 'path', group: 'Lingkungan', title: 'Jalur batu dan pathway', category: 'Sirkulasi lingkungan',
    match: /jalur|pathway|path|pijakan|batu pijak|stone path|jalan penghubung/i,
    description: 'Jalur batu berfungsi sebagai sirkulasi pejalan kaki dari tangga rumah utama menuju gerbang dan unit Tambi lainnya. Jalur ini dirancang untuk menghubungkan beberapa rumah tanpa memotong pagar atau menabrak objek pekarangan. Posisi akhir perlu tetap diperiksa dari tampak atas dan perspektif kamera.',
    facts: ['Menghubungkan rumah utama dan unit lainnya', 'Membantu orientasi pengguna dalam lingkungan', 'Lebar dan kelengkungan jalur disesuaikan dengan ruang antarobjek'],
    sources: []
  },
  {
    id: 'rapu', group: 'Interior', title: 'Rapu — tungku/perapian', category: 'Elemen interior',
    match: /rapu|hearth|fireplace|tungku|perapian|abu|firewood/i,
    description: 'Rapu pada model ditampilkan sebagai area tungku/perapian di ruang utama. Elemen batu, abu, dan kayu bakar membantu memperlihatkan zona memasak atau aktivitas rumah tangga. Penjelasan ini menerangkan objek yang direpresentasikan pada model; fungsi dan tata letak historisnya tetap perlu dicocokkan dengan dokumentasi rumah Tambi yang dijadikan acuan.',
    facts: ['Ditempatkan di ruang interior utama', 'Terdiri dari area batu/tungku dan kayu bakar', 'Menjadi objek penting untuk demonstrasi hover'],
    sources: [{ label: 'Indonesia Travel — Rumah Tambi', url: 'https://www.indonesia.travel/id/id/travel-ideas/heritage/tambi-traditional-house' }]
  },
  {
    id: 'basket', group: 'Interior', title: 'Keranjang anyaman', category: 'Peralatan rumah tangga',
    match: /keranjang|basket|anyaman|woven|bakul|tampi/i,
    description: 'Keranjang anyaman merupakan properti edukatif yang ditambahkan untuk memperkaya konteks aktivitas rumah tangga dan penggunaan bahan lokal. Anyaman membentuk wadah melalui susunan bilah atau serat yang saling silang. Model ini adalah visualisasi umum keranjang anyaman; jangan menganggap pola tersebut sebagai motif etnis tertentu tanpa sumber dokumentasi khusus.',
    facts: ['Bentuk wadah dari bahan yang dianyam', 'Dapat dijelaskan sebagai peralatan penyimpanan atau membawa hasil', 'Detail pola pada model bersifat ilustratif'],
    sources: []
  },
  {
    id: 'palindo', group: 'Warisan budaya', title: 'Palindo — arca megalitik Bada', category: 'Megalit antropomorfik',
    match: /palindo|arca bada|megalit.*arca|patung.*bada|stone figure/i,
    description: 'Palindo adalah salah satu arca megalitik paling dikenal dari Lembah Bada, kawasan Lore Lindu, Sulawesi Tengah. Arca ini menggambarkan figur manusia secara stilistis: tubuh batu memanjang, sedikit condong, dengan wajah besar pada bagian atas. Foto referensi memperlihatkan bidang kepala/wajah yang menyatu dengan tubuh batu, mata bulat cekung, hidung lebar memanjang, dan mulut sederhana. Model 3D ini merupakan rekonstruksi edukatif berdasarkan referensi visual, bukan replika arkeologis terukur.',
    facts: ['Palindo dikenal sebagai figur batu antropomorfik', 'Sumber pariwisata Sulawesi mencatat tinggi sekitar 4,5 meter', 'Bentuk dan makna arca megalitik masih menjadi kajian arkeologi'],
    sources: [{ label: 'Sulawesi Travel — Bada Valley Megaliths', url: 'https://sulawesi.travel/en/articles/bada-valley-megaliths' }, { label: 'Archaeopress — Indonesian Megaliths (fig. Palindo)', url: 'https://www.archaeopress.com/Archaeopress/download/9781784918439' }]
  },
  {
    id: 'kalamba', group: 'Warisan budaya', title: 'Kalamba — wadah batu megalitik', category: 'Tinggalan megalitik',
    match: /kalamba|stone vat|stone jar|wadah batu|tempayan batu/i,
    description: 'Kalamba adalah wadah batu besar yang menjadi salah satu tinggalan megalitik khas kawasan Lembah Lore, termasuk Lembah Bada, Behoa, dan Napu. Bentuknya menyerupai bejana atau silinder batu berongga; beberapa temuan memiliki penutup. Kajian arkeologi menyebut kalamba umumnya berkaitan dengan wadah penguburan, termasuk penguburan komunal dan sekunder. Karena itu, objek ini tidak tepat diperlakukan sekadar sebagai tempayan air biasa.',
    facts: ['Dibentuk dari batu besar yang dilubangi', 'Dapat ditemukan bersama penutup atau ornamen', 'Penelitian arkeologi mengaitkannya dengan praktik penguburan'],
    sources: [{ label: 'BRIN — Stone Vats (Kalambas) in the Lore Valley', url: 'https://ejournal.brin.go.id/berkalaarkeologi/article/view/4604' }, { label: 'Repositori Kemendikdasmen — Kajian Kalamba', url: 'https://repositori.kemendikdasmen.go.id/15689/' }]
  },
  {
    id: 'guma', group: 'Warisan budaya', title: 'Guma — senjata tradisional Kaili', category: 'Artefak budaya',
    match: /guma|golok|parang|display senjata kaili/i,
    description: 'Guma merupakan senjata tradisional yang dikenal pada masyarakat Kaili di Sulawesi Tengah. Bentuk umumnya menyerupai pedang atau parang panjang, dengan bilah logam dan gagang kayu yang dapat memiliki bentuk serta ragam hias berbeda. Informasi dari Dinas Perindag Kabupaten Sigi dan RRI menjelaskan bahwa bentuk gagang, ornamen, dan kelengkapan sarung dapat berkaitan dengan identitas atau kedudukan pemilik. Model dipajang sebagai artefak edukatif di interior, bukan sebagai objek penggunaan.',
    facts: ['Bilah panjang bermata satu', 'Gagang kayu memiliki variasi bentuk dan ukiran', 'Dikenal dalam tradisi masyarakat Kaili dan Sulawesi Tengah'],
    sources: [{ label: 'Dinas Perindag Kabupaten Sigi — Senjata Tradisional Guma', url: 'https://disperindag.sigikab.go.id/gallery' }, { label: 'RRI — Guma, Senjata Tradisional Suku Kaili', url: 'https://rri.co.id/palu/regional/1222726/guma-senjata-tradisional-suku-kaili-di-sulawesi-tengah' }, { label: 'ASAD — Golok Guma Sulawesi Tengah', url: 'https://official.asad.or.id/golok-guma-sulawesi-tengah/' }]
  },
  {
    id: 'pasatimpo', group: 'Warisan budaya', title: 'Pasatimpo — senjata tradisional', category: 'Artefak budaya',
    match: /pasatimpo|pasatipo|senjata.*display|belati/i,
    description: 'Pasatimpo adalah senjata tradisional Sulawesi Tengah yang bentuknya menyerupai parang atau senjata bermata satu. Ciri yang dijelaskan Kompas adalah bilah yang membengkok membentuk sudut terhadap gagang, bagian tengah bilah lebih menggembung, serta ujung yang meruncing. Pasatimpo juga memiliki sarung kayu dengan tali dan cincin logam pada sambungan bilah-gagang. Model 3D diposisikan sebagai koleksi edukatif di interior.',
    facts: ['Bilah tunggal dengan perubahan arah dekat gagang', 'Bagian tengah bilah lebih lebar dan ujung meruncing', 'Sarung kayu dilengkapi tali'],
    sources: [{ label: 'Kompas — Mengenal Senjata Tradisional Sulawesi Tengah', url: 'https://amp.kompas.com/skola/read/2021/05/21/100000169/mengenal-senjata-tradisional-sulawesi-tengah' }, { label: 'Budaya Indonesia — Pasatimpo', url: 'https://budaya-indonesia.org/Pasatimpo' }]
  },
  {
    id: 'vegetation', group: 'Lingkungan', title: 'Pohon, semak, dan vegetasi', category: 'Lingkungan alami',
    match: /tree|pohon|vegetasi|shrub|semak|grass|fern|rumput|banana|pisang/i,
    description: 'Vegetasi membantu membangun konteks pekarangan dan lingkungan tropis di sekitar rumah-rumah Tambi. Penempatan pohon, semak, dan rumput perlu menjaga ruang gerak, tidak menutupi fasad utama, tidak menghalangi pathway, serta tetap memberi ruang pandang ke bangunan dan artefak.',
    facts: ['Membentuk skala dan suasana lingkungan', 'Pohon besar ditempatkan di luar jalur sirkulasi', 'Vegetasi rendah mengisi ruang pekarangan tanpa menutup objek utama'],
    sources: []
  }
];

export const GROUPS = ['Semua', 'Arsitektur', 'Interior', 'Warisan budaya', 'Lingkungan'];

export function findInfo(name = '', userData = {}) {
  const fallback = OBJECTS.find((item) => item.match.test(name));
  const title = userData.infoTitle || userData['Info Title'];
  const description = userData.infoDescription || userData['Info Description'];
  if (title && description) {
    const factsText = userData.infoFactsText || userData['Model Note'] || '';
    const sourceUrl = userData.infoSourceUrl || userData['Source URL'] || userData['Info Source'];
    const facts = Array.isArray(userData.infoFacts) ? userData.infoFacts : (typeof factsText === 'string' && factsText.includes('|') ? factsText.split('|').filter(Boolean) : (fallback?.facts || []));
    const sources = Array.isArray(userData.infoSources) ? userData.infoSources : (sourceUrl ? [{ label: 'Sumber objek', url: sourceUrl }] : (fallback?.sources || []));
    return {
      title,
      category: userData.infoCategory || userData['Info Category'] || fallback?.category || 'Objek model',
      description,
      facts,
      sources,
      id: userData.infoId || fallback?.id || 'custom',
      group: userData.infoGroup || fallback?.group || userData['Cultural Region'] || 'Model'
    };
  }
  const found = fallback;
  if (found) return found;
  return {
    id: 'generic', group: 'Model', title: name || 'Objek model 3D', category: 'Komponen model',
    description: 'Objek ini merupakan bagian dari rekonstruksi digital Rumah Tambi. Nama objek pada model dapat digunakan untuk mengidentifikasi komponen yang sedang ditampilkan. Deskripsi yang lebih spesifik dapat ditambahkan pada metadata objek melalui script ekspor Blender.',
    facts: ['Berasal dari file Blender proyek Rumah Tambi', 'Pilih objek lain untuk melihat penjelasan yang lebih spesifik'], sources: []
  };
}
