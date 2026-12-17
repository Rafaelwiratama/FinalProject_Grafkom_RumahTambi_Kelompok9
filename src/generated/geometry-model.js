import { SCENE_MANIFEST } from './scene-manifest.js';
import { CHUNK_LOADERS } from './chunk-registry.js';

const COMPONENTS = {
  SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4,
  MAT2: 4, MAT3: 9, MAT4: 16,
};
const TYPED_ARRAYS = {
  5120: Int8Array, 5121: Uint8Array, 5122: Int16Array,
  5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array,
};

function decodeBase64(value) {
  const compact = value.replace(/\s+/g, '');
  const binary = atob(compact);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function inflateGeometry(encoded) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Browser tidak mendukung DecompressionStream. Gunakan Chrome/Edge versi terbaru.');
  }
  const compressed = decodeBase64(encoded);
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate'));
  return await new Response(stream).arrayBuffer();
}

function makeMaterial(THREE, data, index) {
  const rgba = data.baseColorFactor ?? [0.8, 0.8, 0.8, 1];
  const material = new THREE.MeshStandardMaterial({
    name: data.name || `Material_${index}`,
    color: new THREE.Color().setRGB(rgba[0], rgba[1], rgba[2], THREE.LinearSRGBColorSpace),
    opacity: rgba[3] ?? 1,
    transparent: data.alphaMode === 'BLEND' || (rgba[3] ?? 1) < 1,
    alphaTest: data.alphaMode === 'MASK' ? (data.alphaCutoff ?? 0.5) : 0,
    metalness: data.metallicFactor ?? 0,
    roughness: data.roughnessFactor ?? 1,
    side: data.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
  });
  const emissive = data.emissiveFactor ?? [0, 0, 0];
  material.emissive.setRGB(emissive[0], emissive[1], emissive[2], THREE.LinearSRGBColorSpace);
  return material;
}

function getAttributeArray(buffer, descriptor) {
  const itemSize = COMPONENTS[descriptor.type];
  if (!itemSize) throw new Error(`Accessor type ${descriptor.type} belum didukung.`);
  const length = descriptor.count * itemSize;
  if (descriptor.encoding === 'UNORM16') {
    const quantized = new Uint16Array(buffer, descriptor.offset, length);
    const decoded = new Float32Array(length);
    const minimum = descriptor.min;
    const maximum = descriptor.max;
    for (let i = 0; i < length; i += 1) {
      const component = i % itemSize;
      decoded[i] = minimum[component] + (quantized[i] / 65535) * (maximum[component] - minimum[component]);
    }
    return { array: decoded, itemSize };
  }
  const ArrayType = TYPED_ARRAYS[descriptor.componentType];
  if (!ArrayType) throw new Error(`Component type ${descriptor.componentType} belum didukung.`);
  return { array: new ArrayType(buffer, descriptor.offset, length), itemSize };
}

function makeGeometry(THREE, buffer, primitive) {
  const geometry = new THREE.BufferGeometry();
  const names = { POSITION: 'position', NORMAL: 'normal', TEXCOORD_0: 'uv', TANGENT: 'tangent', COLOR_0: 'color' };
  for (const [sourceName, descriptor] of Object.entries(primitive.attributes)) {
    const targetName = names[sourceName];
    if (!targetName) continue;
    const { array, itemSize } = getAttributeArray(buffer, descriptor);
    geometry.setAttribute(targetName, new THREE.BufferAttribute(array, itemSize, false));
  }
  if (primitive.indices) {
    const { array } = getAttributeArray(buffer, primitive.indices);
    geometry.setIndex(new THREE.BufferAttribute(array, 1, false));
  }
  if (primitive.mode !== 4) {
    geometry.userData.primitiveMode = primitive.mode;
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function makeCamera(THREE, cameraData) {
  if (cameraData.type === 'orthographic') {
    const p = cameraData.orthographic;
    const camera = new THREE.OrthographicCamera(-p.xmag, p.xmag, p.ymag, -p.ymag, p.znear, p.zfar);
    camera.name = cameraData.name || 'Blender Orthographic Camera';
    return camera;
  }
  const p = cameraData.perspective ?? { yfov: Math.PI / 4, znear: 0.1, zfar: 1000 };
  const camera = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(p.yfov), p.aspectRatio ?? 1, p.znear, p.zfar ?? 2000);
  camera.name = cameraData.name || 'Blender Perspective Camera';
  return camera;
}

/**
 * Rebuild the Blender-exported scene as native Three.js Object3D / Mesh / BufferGeometry.
 * No GLTFLoader, GLB URL, or binary model fetch is used at runtime.
 */
export async function createRumahTambiModel(THREE, onProgress = () => {}) {
  const materialList = SCENE_MANIFEST.materials.map((item, index) => makeMaterial(THREE, item, index));
  const geometryByMesh = new Map();
  let primitiveCount = 0;

  for (let i = 0; i < CHUNK_LOADERS.length; i += 1) {
    const chunk = await CHUNK_LOADERS[i]();
    const rawBuffer = await inflateGeometry(chunk.compressedGeometry);
    for (const meshRecord of chunk.records) {
      const built = meshRecord.primitives.map((primitive) => ({
        geometry: makeGeometry(THREE, rawBuffer, primitive),
        material: primitive.material >= 0 ? materialList[primitive.material] : new THREE.MeshStandardMaterial({ color: 0x999999 }),
      }));
      geometryByMesh.set(meshRecord.meshIndex, built);
      primitiveCount += built.length;
    }
    onProgress({
      phase: 'geometry',
      loaded: i + 1,
      total: CHUNK_LOADERS.length,
      percent: Math.round(((i + 1) / CHUNK_LOADERS.length) * 100),
      detail: `Menyusun geometri JavaScript ${i + 1}/${CHUNK_LOADERS.length}`,
    });
    // Yield to the browser so the loading UI can update between chunks.
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }

  const cameras = SCENE_MANIFEST.cameras.map((camera) => makeCamera(THREE, camera));
  const nodeObjects = new Array(SCENE_MANIFEST.nodes.length);

  // First create all node containers so parent-child references can be assigned in one pass.
  for (let i = 0; i < SCENE_MANIFEST.nodes.length; i += 1) {
    const node = SCENE_MANIFEST.nodes[i];
    const object = Number.isInteger(node.camera)
      ? makeCamera(THREE, SCENE_MANIFEST.cameras[node.camera])
      : new THREE.Group();
    object.name = node.name || `BlenderNode_${i}`;
    if (node.extras && typeof node.extras === 'object') object.userData = { ...node.extras };
    if (Array.isArray(node.matrix) && node.matrix.length === 16) {
      object.matrix.fromArray(node.matrix);
      object.matrixAutoUpdate = false;
    } else {
      if (node.translation) object.position.fromArray(node.translation);
      if (node.rotation) object.quaternion.fromArray(node.rotation);
      if (node.scale) object.scale.fromArray(node.scale);
    }
    nodeObjects[i] = object;
  }

  // Attach mesh geometry as unnamed children; the named Blender node remains the semantic parent.
  for (let i = 0; i < SCENE_MANIFEST.nodes.length; i += 1) {
    const node = SCENE_MANIFEST.nodes[i];
    const object = nodeObjects[i];
    if (Number.isInteger(node.mesh)) {
      const primitives = geometryByMesh.get(node.mesh) ?? [];
      for (let p = 0; p < primitives.length; p += 1) {
        const { geometry, material } = primitives[p];
        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = object.name;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData = { ...object.userData, blenderNodeName: object.name };
        object.add(mesh);
      }
    }
    for (const childIndex of node.children ?? []) {
      const child = nodeObjects[childIndex];
      if (child) object.add(child);
    }
  }

  const root = new THREE.Group();
  root.name = SCENE_MANIFEST.sceneName || 'Rumah Tambi';
  root.userData = { ...SCENE_MANIFEST.sceneExtras };
  for (const rootIndex of SCENE_MANIFEST.roots) {
    const child = nodeObjects[rootIndex];
    if (child) root.add(child);
  }
  root.updateMatrixWorld(true);

  const stats = {
    blenderNodes: SCENE_MANIFEST.nodeCount,
    meshDefinitions: SCENE_MANIFEST.meshCount,
    primitives: primitiveCount,
    materials: materialList.length,
    sceneRoots: SCENE_MANIFEST.roots.length,
    cameras: cameras.length,
  };
  console.info('[Rumah Tambi JS] Geometri dari Blender selesai dibangun:', stats);
  return root;
}
