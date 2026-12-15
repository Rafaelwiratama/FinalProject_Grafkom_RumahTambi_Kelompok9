import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createRumahTambiFPS } from './fps-mode.js';
import './style.css';

const MODEL_URL = '/models/RumahTambi.glb';
const viewport = document.querySelector('#viewport');
const statusText = document.querySelector('#statusText');
const loadingPanel = document.querySelector('#loadingPanel');
const loadingTitle = document.querySelector('#loadingTitle');
const loadingDetail = document.querySelector('#loadingDetail');
const progressBar = document.querySelector('#progressBar');
const errorPanel = document.querySelector('#errorPanel');
const errorMessage = document.querySelector('#errorMessage');
const viewLabel = document.querySelector('#viewLabel');
const infoCategory = document.querySelector('#infoCategory');
const infoTitle = document.querySelector('#infoTitle');
const infoDescription = document.querySelector('#infoDescription');
const infoFacts = document.querySelector('#infoFacts');
const walkModeButton = document.querySelector('#walkModeButton');

const scene = new THREE.Scene();
scene.background = new THREE.Color('#dce6e4');
// Jangan pakai fog dengan jarak tetap: scene Blender dapat memiliki skala jauh lebih besar.
// Fog 90–260 unit dapat menelan seluruh model ketika kamera auto-fit menjauh.
scene.fog = null;

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 1500);
camera.position.set(24, 17, 24);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
// Keep GPU framebuffer use predictable on laptops with a large 77.9 MB GLB.
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.0));
renderer.outputColorSpace = THREE.SRGBColorSpace;
// AgX gives smoother highlights and keeps base material colors from washing out.
renderer.toneMapping = THREE.AgXToneMapping ?? THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = false;
viewport.appendChild(renderer.domElement);

// Daylight balance: lower energy than the previous setup, so wood, thatch,
// foliage, soil and stone retain their exported GLB base colors. Shadows stay off
// for smoother orbiting on a laptop.
scene.add(new THREE.HemisphereLight(0xe4efff, 0x79664d, 0.78));
const sun = new THREE.DirectionalLight(0xfff0dc, 1.15);
sun.position.set(-35, 55, 28);
scene.add(sun);
const fill = new THREE.DirectionalLight(0xd3e2ef, 0.28);
fill.position.set(35, 18, -35);
scene.add(fill);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.rotateSpeed = 0.55;
controls.zoomSpeed = 0.8;
controls.panSpeed = 0.65;
controls.minDistance = 2;
controls.maxDistance = 300;
controls.target.set(0, 2, 0);

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2(2, 2);
const pickables = [];
let modelRoot = null;
let modelCenter = new THREE.Vector3(0, 0, 0);
let modelRadius = 18;
let modelBounds = new THREE.Box3();
let frameMeshCount = 0;
let totalMeshCount = 0;
let hoveredObject = null;
let pinnedObject = null;
let pendingPointer = false;
let lastPointerEvent = null;
let cameraTween = null;
let walkMode = null;
let previousFrameTime = null;
let modelStatusText = 'Model Rumah Tambi siap dijelajahi.';
let lastOrbitViewLabel = 'PANDANGAN BEBAS';

const knowledge = [
  {
    key: 'palindo|megalit|arca bada|patung',
    title: 'Patung Megalitik Palindo', category: 'WARISAN MEGALITIK',
    description: 'Rekonstruksi edukatif patung megalitik dari kawasan Lembah Bada, Sulawesi Tengah. Ciri visual yang perlu diperhatikan pada referensi ialah bentuk batu monolit yang tinggi dan memanjang, bagian kepala membulat, wajah sederhana dengan mata cekung, hidung tegas, serta garis mulut yang dipahat. Bentuk model merupakan interpretasi 3D, bukan replika arkeologis berskala atau hasil pemindaian artefak asli.',
    facts: [['Bahan pada referensi','Batu'],['Bentuk','Monolit memanjang'],['Lokasi budaya','Lembah Bada, Sulawesi Tengah']]
  },
  {
    key: 'kalamba|wadah batu', title: 'Kalamba', category: 'WARISAN MEGALITIK',
    description: 'Kalamba merupakan wadah batu besar dari tradisi megalitik di kawasan Lore, Sulawesi Tengah. Bentuk umumnya menyerupai bejana atau silinder batu dengan rongga di bagian atas. Dalam penjelasan populer, kalamba sering dikaitkan dengan wadah atau tempat penyimpanan; fungsi pastinya perlu disampaikan secara hati-hati karena penafsiran arkeologis dapat berbeda.',
    facts: [['Bahan','Batu'],['Ciri bentuk','Silinder berongga'],['Kawasan','Lore, Sulawesi Tengah']]
  },
  {
    key: 'pasatimpo', title: 'Pasatimpo', category: 'SENJATA TRADISIONAL',
    description: 'Pasatimpo adalah senjata tradisional Sulawesi Tengah yang dikenal melalui bilah relatif pendek dan bentuk gagang yang khas serta melengkung. Pada model edukasi, perhatian visual diarahkan pada pertemuan bilah dengan gagang, proporsi bilah, sarung, dan detail pengikat. Model tiga dimensi ditujukan untuk pengenalan budaya, bukan penggunaan senjata.',
    facts: [['Komponen','Bilah, gagang, sarung'],['Konteks','Senjata tradisional'],['Penempatan','Interior / area display']]
  },
  {
    key: 'guma', title: 'Guma', category: 'SENJATA TRADISIONAL',
    description: 'Guma merupakan senjata tradisional masyarakat Kaili di Sulawesi Tengah. Referensi yang dibagikan menunjukkan bilah panjang dengan ujung meruncing, gagang kayu yang memiliki bentuk khas, serta sarung sebagai pelindung. Detail bentuk dan istilah bagian dapat bervariasi antar sumber dan jenis benda.',
    facts: [['Komponen','Bilah, gagang, sarung'],['Konteks','Tradisi Kaili'],['Penempatan','Interior / area display']]
  },
  {
    key: 'rapu|tungku|hearth|fireplace', title: 'Rapu / tungku perapian', category: 'INTERIOR RUMAH',
    description: 'Rapu atau area tungku merupakan bagian penting dari ruang dalam rumah. Pada model, area ini ditampilkan dengan susunan batu dan kayu bakar sebagai representasi zona memasak atau perapian. Perhatikan hubungan tungku dengan lantai, ruang aktivitas, dan elemen rumah panggung di sekitarnya.',
    facts: [['Kategori','Elemen interior'],['Material visual','Batu dan kayu'],['Fungsi representasi','Memasak / perapian']]
  },
  {
    key: 'pagar|fence|gate|gerbang', title: 'Pagar pekarangan', category: 'LINGKUNGAN RUMAH',
    description: 'Pagar membatasi pekarangan dan membantu membentuk area privat di sekitar rumah. Dalam kawasan permukiman, pagar juga memberi batas visual antar unit rumah dan mengarahkan pergerakan pengunjung menuju jalur masuk.',
    facts: [['Kategori','Elemen lingkungan'],['Material visual','Kayu / bambu'],['Peran','Pembatas pekarangan']]
  },
  {
    key: 'tangga|ladder|stair', title: 'Tangga rumah panggung', category: 'ARSITEKTUR',
    description: 'Tangga menghubungkan permukaan tanah dengan lantai rumah panggung. Selain fungsi akses, posisi tangga membantu menunjukkan orientasi pintu masuk dan hubungan rumah dengan halaman di sekitarnya.',
    facts: [['Kategori','Akses bangunan'],['Bentuk','Tangga kayu'],['Fungsi','Sirkulasi vertikal']]
  },
  {
    key: 'path|jalur|jalan|pijakan|batu', title: 'Jalur batu / pathway', category: 'LINGKUNGAN RUMAH',
    description: 'Jalur pijakan menghubungkan tangga rumah dengan area pekarangan dan jalur antarrumah. Susunan pijakan membantu pengunjung memahami sirkulasi di dalam lingkungan permukiman.',
    facts: [['Kategori','Sirkulasi lingkungan'],['Material visual','Batu'],['Fungsi','Penghubung antar area']]
  },
  {
    key: 'tree|pohon|vegetasi|shrub|semak|grass|fern|plant', title: 'Vegetasi pekarangan', category: 'LINGKUNGAN ALAM',
    description: 'Pohon, semak, rerumputan, dan tanaman pekarangan digunakan untuk menggambarkan lingkungan sekitar permukiman. Penataannya membantu memberi skala, membingkai rumah, dan membuat kawasan terasa menyatu dengan lanskap.',
    facts: [['Kategori','Vegetasi'],['Peran visual','Skala dan lanskap'],['Penempatan','Pekarangan / sekitar rumah']]
  },
  {
    key: 'rumah|tambi|house|a-frame', title: 'Rumah Tambi', category: 'ARSITEKTUR TRADISIONAL',
    description: 'Rumah Tambi merupakan rumah tradisional Sulawesi Tengah yang dikenal dengan bentuk atap tinggi menyerupai prisma atau piramida dan denah bangunan yang ringkas. Rumah ditopang struktur panggung dengan tiang kayu. Bentuk atap menjadi identitas visual yang paling menonjol.',
    facts: [['Wilayah','Sulawesi Tengah'],['Ciri utama','Atap tinggi dan curam'],['Struktur','Rumah panggung']]
  },
  {
    key: 'bamboo|bambu|rumbia|roof|atap|wall|dinding|floor|lantai', title: 'Komponen bangunan', category: 'ARSITEKTUR',
    description: 'Komponen rumah seperti rangka kayu, penutup atap, dinding, lantai, dan tiang membentuk satu sistem bangunan. Arahkan kursor pada bagian lain untuk melihat informasi yang lebih spesifik bila nama objek di file GLB dapat dikenali.',
    facts: [['Kategori','Elemen bangunan'],['Material representasi','Kayu, bambu, serat alami'],['Fungsi','Struktur dan pelindung ruang']]
  },
];

function metadataFacts(custom, object) {
  // Blender exporter stores the facts in infoFactsText as a pipe-delimited string.
  // Support both that format and array-based metadata from other exporters.
  const raw = custom.infoFactsText ?? custom.ModelNote ?? custom['Model Note'] ??
    custom.infoFacts ?? custom.facts ?? custom.Facts;

  if (Array.isArray(raw)) {
    return raw.map((item, index) => {
      if (Array.isArray(item)) return [String(item[0] ?? `Fakta ${index + 1}`), String(item[1] ?? '')];
      if (item && typeof item === 'object') {
        return [String(item.label ?? item.name ?? `Fakta ${index + 1}`), String(item.value ?? item.text ?? '')];
      }
      return [`Fakta ${index + 1}`, String(item ?? '')];
    }).filter((item) => item[1]);
  }

  if (typeof raw === 'string' && raw.trim()) {
    return raw.split(/[|\n;]+/).map((value, index) => value.trim())
      .filter(Boolean)
      .map((value, index) => [`Ciri ${index + 1}`, value]);
  }

  return [['Nama objek', object.name || 'Tidak bernama']];
}

function getHouseUnitLabel(object) {
  let current = object;
  while (current) {
    const match = (current.name || '').match(/^(Tambi 0[2-4])\s*\|/i);
    if (match) return match[1];
    current = current.parent;
  }
  return 'Tambi 01';
}

function findSpecificArchitecturalInfo(object) {
  const names = [];
  let current = object;
  while (current) {
    if (current.name) names.push(current.name);
    current = current.parent;
  }
  const haystack = names.join(' ').toLowerCase();
  const unit = getHouseUnitLabel(object);

  if (/daun pintu|papan vertikal daun pintu|bukaan pintu|kusen pintu|door leaf|door frame/.test(haystack)) {
    return {
      title: `Pintu Rumah Tambi — ${unit}`,
      category: 'AKSES MASUK RUMAH',
      description: `Pintu kayu ini merupakan akses utama dari tangga dan teras menuju ruang dalam ${unit}. Daun pintu tersusun dari beberapa papan vertikal yang membentuk satu bidang bukaan. Dalam mode Jalan, arahkan crosshair ke daun atau bidang pintu lalu tekan E untuk membuka atau menutupnya. Setelah terbuka, pemain dapat melanjutkan perjalanan ke interior rumah.`,
      facts: [
        ['Unit rumah', unit],
        ['Komponen', 'Daun pintu dan papan vertikal'],
        ['Fungsi', 'Menghubungkan area luar dengan interior'],
        ['Interaksi', 'Tekan E untuk membuka / menutup'],
      ],
    };
  }

  if (/anak tangga|tangga\s*\|\s*sisi|tangga rumah|ladder|stair/.test(haystack)) {
    return {
      title: `Tangga Rumah Panggung — ${unit}`,
      category: 'SIRKULASI VERTIKAL',
      description: `Tangga kayu menghubungkan permukaan pekarangan dengan dek lantai ${unit}. Pada model GLB, setiap unit memiliki sepuluh anak tangga berurutan dengan kenaikan sekitar 0,224 meter per anak tangga. Dalam mode Jalan, gunakan W untuk bergerak naik mengikuti arah tangga dan A/D untuk menjaga posisi di antara sisi tangga. Setelah mencapai dek, dekati pintu dan tekan E untuk masuk.`,
      facts: [
        ['Unit rumah', unit],
        ['Jumlah anak tangga pada model', '10'],
        ['Kenaikan tiap anak tangga', 'Sekitar 0,224 m (geometri model)'],
        ['Fungsi', 'Akses dari tanah ke lantai panggung'],
      ],
    };
  }

  if (/papan lantai dek|lantai panggung|deck plank/.test(haystack)) {
    return {
      title: `Lantai Panggung — ${unit}`,
      category: 'STRUKTUR LANTAI',
      description: `Dek ${unit} dibentuk dari susunan papan lantai yang menjadi permukaan aktivitas di dalam rumah panggung. Permukaan dek juga berfungsi sebagai jalur pijakan setelah pemain menaiki tangga. Dalam mode Jalan, pemain dapat bergerak di atas lantai ini untuk menjelajahi ruang dalam dan objek rumah tangga.`,
      facts: [
        ['Unit rumah', unit],
        ['Material visual', 'Papan kayu'],
        ['Fungsi', 'Platform lantai dan sirkulasi interior'],
      ],
    };
  }
  return null;
}

function findInfo(object) {
  // Correct the known duplicated Blender tags for all four house doors/stairs/deck parts.
  const specific = findSpecificArchitecturalInfo(object);
  if (specific) return specific;
  // Prefer metadata exported from Blender (glTF extras / userData), if available.
  const custom = object.userData || {};
  if (custom.infoTitle || custom.title || custom.infoDescription || custom.description) {
    return {
      title: custom.infoTitle || custom.title || object.name || 'Objek Rumah Tambi',
      category: custom.infoCategory || custom.category || custom.infoGroup || 'OBJEK RUMAH TAMBI',
      description: custom.infoDescription || custom.description || 'Informasi objek tersedia dari metadata model.',
      facts: metadataFacts(custom, object)
    };
  }
  const names = [];
  let current = object;
  while (current) {
    if (current.name) names.push(current.name);
    current = current.parent;
  }
  const haystack = names.join(' ').toLowerCase();
  for (const item of knowledge) {
    const terms = item.key.split('|');
    if (terms.some(term => haystack.includes(term))) return item;
  }
  return {
    title: (object.name || 'Objek model').replaceAll('_', ' '),
    category: 'OBJEK MODEL 3D',
    description: 'Objek ini merupakan bagian dari model Rumah Tambi. Nama objek berhasil dibaca dari file GLB, tetapi deskripsi khusus belum dipetakan. Kita dapat menambahkan penjelasan yang lebih akurat setelah memeriksa nama objek di Outliner Blender.',
    facts: [['Nama mesh', object.name || 'Tidak tersedia'], ['Sumber', 'Model GLB Rumah Tambi']]
  };
}

function showInfo(object, isPinned = false) {
  const info = findInfo(object);
  infoCategory.textContent = isPinned ? 'OBJEK DIPILIH' : info.category;
  infoTitle.textContent = info.title;
  infoDescription.textContent = info.description;
  infoFacts.replaceChildren();
  for (const fact of (info.facts || [])) {
    const row = document.createElement('div');
    const label = document.createElement('span');
    const value = document.createElement('strong');
    label.textContent = fact[0] ?? '';
    value.textContent = fact[1] ?? '';
    row.append(label, value);
    infoFacts.append(row);
  }
}

function showWelcome() {
  infoCategory.textContent = 'PANDUAN';
  infoTitle.textContent = 'Arahkan kursor ke objek';
  infoDescription.textContent = 'Informasi objek akan muncul di sini. Coba arahkan kursor ke rumah, tangga, pagar, vegetasi, tungku, atau artefak yang tersedia.';
  infoFacts.innerHTML = '<div><span>Interaksi</span><strong>Hover / klik</strong></div><div><span>Kamera</span><strong>Orbit 360°</strong></div>';
}

// Geometry environment seperti HorizonGround/terrain tidak dipakai untuk menentukan
// jarak kamera. Mesh tersebut tetap dirender, hanya tidak mendominasi framing.
const NON_FOCUS_NAMES = /horizon.?ground|lahan.?utama|tanah.?alami|tanah.?bergelombang|ground|terrain|landscape|world.?scale|soil|grass.?field|outer.?grass|ground.?cover|sky|background/i;

function calculateModelBounds(root) {
  const allBounds = new THREE.Box3();
  const focusBounds = new THREE.Box3();
  let allCount = 0;
  let focusCount = 0;

  root.updateMatrixWorld(true);
  root.traverse((object) => {
    if (!object.isMesh || !object.geometry || !object.visible) return;

    const geometry = object.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    if (!geometry.boundingBox) return;

    const worldBox = geometry.boundingBox.clone().applyMatrix4(object.matrixWorld);
    if (worldBox.isEmpty()) return;
    const values = [
      worldBox.min.x, worldBox.min.y, worldBox.min.z,
      worldBox.max.x, worldBox.max.y, worldBox.max.z
    ];
    if (!values.every(Number.isFinite)) return;

    allBounds.union(worldBox);
    allCount++;

    const name = object.name || '';
    if (!NON_FOCUS_NAMES.test(name)) {
      focusBounds.union(worldBox);
      focusCount++;
    }
  });

  // Prefer rumah, pagar, pathway, pepohonan, dan artefak. Jika tidak ada,
  // fallback ke seluruh objek yang terlihat agar kamera tetap dapat diposisikan.
  const useFocus = focusCount > 0 && !focusBounds.isEmpty();
  const bounds = useFocus ? focusBounds : allBounds;
  if (bounds.isEmpty()) {
    bounds.setFromCenterAndSize(new THREE.Vector3(0, 0, 0), new THREE.Vector3(20, 10, 20));
  }
  return { bounds, allCount, focusCount, usedFocusBounds: useFocus };
}

function fitDistanceForSphere(radius) {
  const verticalHalfFov = THREE.MathUtils.degToRad(camera.fov * 0.5);
  const aspect = Math.max(camera.aspect || 1, 0.1);
  const horizontalHalfFov = Math.atan(Math.tan(verticalHalfFov) * aspect);
  const limitingHalfFov = Math.min(verticalHalfFov, horizontalHalfFov);
  // Radius / sin(half FOV) fits a bounding sphere. Extra margin avoids clipping.
  return (radius / Math.max(Math.sin(limitingHalfFov), 0.05)) * 1.18;
}

function frameModel(direction = 'front') {
  if (!modelRoot) return;

  // Use the interior camera authored in Blender rather than guessing its angle.
  if (direction === 'interior') {
    const interiorCamera = modelRoot.getObjectByName('V8_INT_CAM_INTERIOR_RAPU | view from entrance corner')
      || modelRoot.getObjectByName('V8_INT_CAM_INTERIOR_RAPU');
    if (interiorCamera?.isCamera) {
      interiorCamera.updateWorldMatrix(true, false);
      camera.position.copy(interiorCamera.getWorldPosition(new THREE.Vector3()));
      camera.quaternion.copy(interiorCamera.getWorldQuaternion(new THREE.Quaternion()));
      const lookDirection = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      controls.target.copy(camera.position).addScaledVector(lookDirection, 5);
      cameraTween = null;
      camera.near = 0.03;
      camera.far = Math.max(1500, modelRadius * 20);
      camera.updateProjectionMatrix();
      controls.update();
      lastOrbitViewLabel = 'TAMPILAN INTERIOR · RAPU';
      viewLabel.textContent = lastOrbitViewLabel;
      document.querySelectorAll('[data-view]').forEach((btn) => btn.classList.toggle('active', btn.dataset.view === direction));
      return;
    }
    console.warn('[Rumah Tambi] Kamera interior tidak ditemukan pada GLB; gunakan tampak depan sebagai fallback.');
    direction = 'front';
  }

  const d = new THREE.Vector3();
  if (direction === 'front') d.set(0, 0.42, 1);
  else if (direction === 'side') d.set(1, 0.38, 0);
  else if (direction === 'back') d.set(0, 0.42, -1);
  else if (direction === 'top') d.set(0.02, 1, 0.02);
  else d.set(1, 0.55, 1);
  d.normalize();

  const distance = fitDistanceForSphere(modelRadius);
  camera.near = Math.max(0.01, distance / 10000);
  camera.far = Math.max(1000, distance + modelRadius * 12);
  camera.updateProjectionMatrix();
  controls.minDistance = Math.max(0.5, modelRadius * 0.025);
  controls.maxDistance = Math.max(distance * 5, modelRadius * 12);

  cameraTween = {
    fromPosition: camera.position.clone(),
    toPosition: modelCenter.clone().add(d.multiplyScalar(distance)),
    fromTarget: controls.target.clone(),
    toTarget: modelCenter.clone(),
    start: performance.now(),
    duration: 850
  };
  lastOrbitViewLabel = ({front:'TAMPAK DEPAN',side:'TAMPAK SAMPING',back:'TAMPAK BELAKANG',top:'TAMPAK ATAS',interior:'TAMPILAN INTERIOR'})[direction] || 'PANDANGAN BEBAS';
  viewLabel.textContent = lastOrbitViewLabel;
  document.querySelectorAll('[data-view]').forEach(btn => btn.classList.toggle('active', btn.dataset.view === direction));
}
function onPointerMove(event) {
  if (walkMode?.pointerControls?.isLocked) return;
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  lastPointerEvent = event;
  pendingPointer = true;
}

renderer.domElement.addEventListener('pointermove', onPointerMove);
renderer.domElement.addEventListener('pointerleave', () => {
  pendingPointer = false;
  if (!pinnedObject) { hoveredObject = null; renderer.domElement.classList.remove('hover-cursor'); showWelcome(); }
});
renderer.domElement.addEventListener('click', () => {
  if (walkMode?.pointerControls?.isLocked) return;
  if (hoveredObject) {
    pinnedObject = hoveredObject;
    showInfo(pinnedObject, true);
  } else {
    pinnedObject = null;
    showWelcome();
  }
});

function updateHover() {
  if (walkMode?.pointerControls?.isLocked) return;
  if (!pendingPointer || pickables.length === 0) return;
  pendingPointer = false;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(pickables, false);
  let hitObject = hits.length ? hits[0].object : null;
  // Use the first named parent that is not the glTF scene root.
  if (hitObject) {
    let candidate = hitObject;
    while (candidate.parent && candidate.parent !== modelRoot && candidate.name === '') candidate = candidate.parent;
    hitObject = candidate;
  }
  if (hitObject !== hoveredObject) {
    hoveredObject = hitObject;
    renderer.domElement.classList.toggle('hover-cursor', Boolean(hitObject));
    if (hitObject && !pinnedObject) showInfo(hitObject);
    else if (!hitObject && !pinnedObject) showWelcome();
  }
}

function resize() {
  const width = viewport.clientWidth;
  const height = viewport.clientHeight;
  if (!width || !height) return;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}
window.addEventListener('resize', resize);
new ResizeObserver(resize).observe(viewport);

function loadModel() {
  const loader = new GLTFLoader();
  loader.load(
    MODEL_URL,
    async (gltf) => {
      loadingTitle.textContent = 'Menyusun geometri 3D';
      loadingDetail.textContent = 'File selesai diunduh; menyiapkan mesh dan material…';
      statusText.textContent = 'Menyiapkan geometri Rumah Tambi…';
      await new Promise((resolve) => requestAnimationFrame(() => resolve()));
      modelRoot = gltf.scene;
      scene.add(modelRoot);
      const uniqueMaterials = new Set();
      modelRoot.traverse((object) => {
        if (!object.isMesh) return;
        pickables.push(object);
        if (object.material) {
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) {
            uniqueMaterials.add(material);
            // Do not overwrite material.color or texture maps from the GLB.
            if ('envMapIntensity' in material) material.envMapIntensity = 0.7;
            material.needsUpdate = true;
          }
        }
      });

      loadingDetail.textContent = `Membaca ${pickables.length.toLocaleString('id-ID')} mesh dan material…`;
      await new Promise((resolve) => requestAnimationFrame(() => resolve()));

      // Diagnostics: if these base colors are all white and maps are absent,
      // the colors were not included in the exported GLB and must be fixed in Blender.
      console.table([...uniqueMaterials].slice(0, 40).map((material) => ({
        material: material.name || '(unnamed)',
        baseColor: material.color ? `#${material.color.getHexString()}` : 'n/a',
        colorMap: Boolean(material.map),
        roughness: material.roughness ?? 'n/a',
        metalness: material.metalness ?? 'n/a'
      })));
      console.info(`[Rumah Tambi] ${uniqueMaterials.size} material unik terdeteksi dari GLB.`);

      modelRoot.visible = true;
      const framing = calculateModelBounds(modelRoot);
      modelBounds.copy(framing.bounds);
      modelBounds.getCenter(modelCenter);
      const sphere = modelBounds.getBoundingSphere(new THREE.Sphere());
      modelRadius = Math.max(sphere.radius, 5);
      totalMeshCount = framing.allCount;
      frameMeshCount = framing.focusCount;

      // Model dapat memiliki koordinat/ukuran jauh lebih besar daripada asumsi awal.
      // Matikan fog statis dan sesuaikan clipping plane dari ukuran model aktual.
      scene.fog = null;
      frameModel('front');

      const size = modelBounds.getSize(new THREE.Vector3());
      loadingTitle.textContent = 'Menyiapkan viewer 3D';
      loadingDetail.textContent = 'Menyusun kamera dan kontrol interaksi…';
      await new Promise((resolve) => requestAnimationFrame(() => resolve()));

      // FPS berjalan di atas model GLB yang sama; Blender tetap menjadi sumber geometri.
      // Kamera depan dari Blender dipakai sebagai spawn bila ikut diekspor ke GLB.
      loadingTitle.textContent = 'Menyiapkan mode eksplorasi';
      loadingDetail.textContent = 'Menyiapkan kontrol Jalan; collision dibuat saat tombol Jalan ditekan…';
      try {
        camera.near = 0.05;
        camera.far = Math.max(1500, modelRadius * 20);
        camera.updateProjectionMatrix();
        walkMode = createRumahTambiFPS({
          camera,
          renderer,
          modelRoot,
          modelBounds,
          orbitControls: controls,
          walkButton: walkModeButton,
          resolveObjectInfo: (object) => {
            const info = findInfo(object);
            return { ...info, subtitle: info.category };
          },
          // Spawn berada di depan gerbang/jalur batu rumah utama.
          // Koordinat ini mengikuti jalur batu sekitar z=14 yang mengarah ke tangga z=7..4.
          spawnPoint: [0.48, 1.69, 15.0],
          spawnLookAt: [0.48, 2.45, 3.67],
          spawnCameraName: null,
          spawnMarkerName: 'FPS_SPAWN_MAIN',
          eyeHeight: 1.65,
          moveSpeed: 3.8,
          sprintSpeed: 6.2,
          stepHeight: 0.32,
          playerRadius: 0.25,
          maxFocusDistance: 6.0,
          onFocusChange: (object, info, hit, action) => {
            hoveredObject = object;
            // FPS is continuous look-to-inspect: changing the aimed object always
            // updates the information panel instead of leaving an old object pinned.
            pinnedObject = null;
            if (object) {
              showInfo(object, false);
              if (action?.isDoor) {
                infoCategory.textContent = action.doorOpen ? `${action.doorId} · PINTU TERBUKA` : `${action.doorId} · PINTU TERTUTUP`;
                infoDescription.textContent = `${info.description} ${action.doorOpen
                  ? 'Daun pintu sedang terbuka; tekan E lagi ketika menatap pintu untuk menutupnya.'
                  : 'Tekan E ketika menatap pintu untuk membukanya.'}`;
              }
            } else {
              showWelcome();
            }
          },
          onInteract: (object, info, hit, action) => {
            pinnedObject = null;
            showInfo(object, false);
            if (action && typeof action.doorOpen === 'boolean') {
              infoCategory.textContent = action.doorOpen ? `${action.doorId} · PINTU TERBUKA` : `${action.doorId} · PINTU TERTUTUP`;
              infoDescription.textContent = `${info.description} ${action.doorOpen
                ? 'Daun pintu sedang terbuka; tekan E lagi ketika menatap pintu untuk menutupnya.'
                : 'Tekan E ketika menatap pintu untuk membukanya.'}`;
            }
          },
          onModeChange: (locked) => {
            cameraTween = null;
            walkModeButton?.classList.toggle('active', locked);
            renderer.domElement.classList.toggle('fps-active', locked);
            document.querySelector('.viewer')?.classList.toggle('walk-mode-active', locked);
            viewLabel.textContent = locked ? 'MODE JALAN · PANDANGAN ORANG PERTAMA' : lastOrbitViewLabel;
            statusText.textContent = locked
              ? 'Mode Jalan aktif · WASD bergerak · E informasi · Esc keluar'
              : modelStatusText;
            if (!locked) {
              pinnedObject = null;
              hoveredObject = null;
              renderer.domElement.classList.remove('hover-cursor');
              document.querySelector('.viewer')?.classList.remove('walk-mode-active');
              showWelcome();
            }
          },
        });
      } catch (fpsError) {
        console.error('[Rumah Tambi] Mode FPS gagal disiapkan:', fpsError);
        if (walkModeButton) {
          walkModeButton.disabled = true;
          walkModeButton.title = 'Mode Jalan tidak dapat disiapkan. Periksa Console.';
        }
        statusText.textContent = 'Viewer 3D aktif · Mode Jalan perlu diperiksa';
      }

      console.info('[Rumah Tambi] GLB berhasil dimuat', {
        meshes: pickables.length,
        visibleMeshes: totalMeshCount,
        framingMeshes: frameMeshCount,
        framingBoundsUsed: framing.usedFocusBounds ? 'non-ground scene objects' : 'all visible objects',
        bounds: { x: +size.x.toFixed(2), y: +size.y.toFixed(2), z: +size.z.toFixed(2) },
        center: { x: +modelCenter.x.toFixed(2), y: +modelCenter.y.toFixed(2), z: +modelCenter.z.toFixed(2) },
        radius: +modelRadius.toFixed(2),
        cameraDistance: +fitDistanceForSphere(modelRadius).toFixed(2)
      });

      loadingPanel.hidden = true;
      modelStatusText = `Model dimuat · ${pickables.length.toLocaleString('id-ID')} mesh · area ${size.x.toFixed(0)} × ${size.y.toFixed(0)} × ${size.z.toFixed(0)}`;
      if (!walkMode?.pointerControls?.isLocked) statusText.textContent = modelStatusText;
      showWelcome();
    },
    (event) => {
      if (event.total > 0) {
        const percent = Math.round((event.loaded / event.total) * 100);
        progressBar.style.width = `${percent}%`;
        loadingDetail.textContent = `${percent}% · ${(event.loaded / 1048576).toFixed(1)} MB`;
      } else {
        loadingDetail.textContent = `${(event.loaded / 1048576).toFixed(1)} MB diterima…`;
      }
    },
    (error) => {
      console.error('Gagal memuat GLB:', error);
      loadingPanel.hidden = true;
      errorPanel.hidden = false;
      errorMessage.textContent = `Tidak bisa membaca ${MODEL_URL}. Periksa nama file (termasuk ekstensi .glb), lalu pastikan file berada di folder public/models/.`;
      statusText.textContent = 'Gagal memuat model';
    }
  );
}

// Camera view buttons work without a numpad.
document.querySelectorAll('[data-view]').forEach(button => {
  button.addEventListener('click', () => {
    if (walkMode?.pointerControls?.isLocked) walkMode.stop();
    pinnedObject = null; showWelcome(); frameModel(button.dataset.view);
  });
});
document.querySelector('#resetCamera').addEventListener('click', () => {
  if (walkMode?.pointerControls?.isLocked) walkMode.stop();
  pinnedObject = null; showWelcome(); frameModel('front');
});
document.querySelector('#fullscreenButton').addEventListener('click', async () => {
  try {
    if (!document.fullscreenElement) await document.querySelector('.viewer').requestFullscreen();
    else await document.exitFullscreen();
  } catch (error) { console.warn('Fullscreen tidak tersedia:', error); }
});

function animate(now) {
  requestAnimationFrame(animate);
  const deltaSeconds = previousFrameTime === null
    ? 0
    : Math.min((now - previousFrameTime) / 1000, 0.05);
  previousFrameTime = now;

  if (walkMode?.pointerControls?.isLocked) {
    cameraTween = null;
    walkMode.update(deltaSeconds);
  } else {
    if (cameraTween) {
      const t = Math.min(1, (now - cameraTween.start) / cameraTween.duration);
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      camera.position.lerpVectors(cameraTween.fromPosition, cameraTween.toPosition, eased);
      controls.target.lerpVectors(cameraTween.fromTarget, cameraTween.toTarget, eased);
      if (t >= 1) cameraTween = null;
    }
    controls.update();
    updateHover();
  }
  renderer.render(scene, camera);
}

resize();
loadModel();
requestAnimationFrame(animate);
