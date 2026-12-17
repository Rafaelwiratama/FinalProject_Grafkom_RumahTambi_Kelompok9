import {
  Box3,
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  Matrix4,
  Quaternion,
  Raycaster,
  Sphere,
  Vector3,
} from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { Octree } from 'three/addons/math/Octree.js';
import { Capsule } from 'three/addons/math/Capsule.js';

const UP = new Vector3(0, 1, 0);
// Vegetation is visible in the scene but intentionally not solid. This prevents
// leaves, grass, shrubs, and tree crowns from trapping the player.
const DEFAULT_NON_COLLIDERS =
  /leaf|leaves|daun|papan vertikal daun pintu|bukaan pintu|foliage|grass|rumput|shrub|semak|fern|flower|bunga|twig|branch|canopy|crown|tree|pohon|vegetasi|billboard|particle|smoke|flame|ember|camera|light|helper|guide|marker/i;

const DEFAULT_INFO_NAMES =
  /tambi|rapu|palindo|kalamba|guma|pasatimpo|atap|tiang|kolong|tangga|pintu|pagar|jalur|lumbung|buho/i;

function getObjectInfo(object) {
  const data = object?.userData ?? {};
  const cleanName = (object?.name ?? 'Objek').replace(/^OB/, '').trim();
  const rawFacts = data.infoFactsText ?? data['Model Note'] ?? data.infoFacts ?? data.facts ?? '';
  const facts = Array.isArray(rawFacts)
    ? rawFacts.map((value) => String(value).trim()).filter(Boolean)
    : String(rawFacts)
        .split(/[|\n;]/)
        .map((value) => value.trim())
        .filter(Boolean);

  return {
    title: (data.infoTitle ?? data['Info Title'] ?? data.infoName ?? cleanName) || 'Objek Rumah Tambi',
    subtitle: data.infoCategory ?? data['Info Category'] ?? data.infoGroup ?? data['Info Group'] ?? '',
    description:
      data.infoDescription ??
      data['Info Description'] ??
      data.infoLongDescription ??
      data.description ??
      'Objek ini merupakan bagian dari rekonstruksi edukatif kawasan Rumah Tambi.',
    facts,
    object,
  };
}

function findInformationObject(hitObject) {
  let current = hitObject;
  while (current) {
    const data = current.userData ?? {};
    const hasMetadata = Boolean(
      data.infoTitle || data['Info Title'] || data.infoDescription || data['Info Description'] ||
      data.infoLongDescription || data.infoFactsText || data.infoGroup || data['Info Group'],
    );
    const hasRecognizedName = DEFAULT_INFO_NAMES.test(current.name ?? '');
    if (hasMetadata || hasRecognizedName) return current;
    current = current.parent;
  }
  return null;
}

function makeLookQuaternion(camera, eyePosition, lookAt) {
  const orientationCamera = camera.clone();
  orientationCamera.position.copy(eyePosition);
  orientationCamera.lookAt(lookAt);
  return orientationCamera.quaternion.clone();
}

function resolveSpawn(modelRoot, options, camera) {
  if (Array.isArray(options.spawnPoint) && options.spawnPoint.length === 3) {
    const eyePosition = new Vector3(...options.spawnPoint);
    const quaternion = Array.isArray(options.spawnLookAt) && options.spawnLookAt.length === 3
      ? makeLookQuaternion(camera, eyePosition, new Vector3(...options.spawnLookAt))
      : camera.quaternion.clone();
    return { eyePosition, quaternion, source: 'koordinat spawn yang disetel dari jalur depan Rumah Tambi 01' };
  }

  const marker = modelRoot.getObjectByName(options.spawnMarkerName);
  if (marker) {
    marker.updateWorldMatrix(true, false);
    const eyePosition = marker.getWorldPosition(new Vector3());
    eyePosition.y += options.eyeHeight;
    const quaternion = marker.getWorldQuaternion(new Quaternion());
    return { eyePosition, quaternion, source: marker.name };
  }

  const cameraNode = options.spawnCameraName ? modelRoot.getObjectByName(options.spawnCameraName) : null;
  if (cameraNode?.isCamera) {
    cameraNode.updateWorldMatrix(true, false);
    return {
      eyePosition: cameraNode.getWorldPosition(new Vector3()),
      quaternion: cameraNode.getWorldQuaternion(new Quaternion()),
      source: cameraNode.name,
    };
  }

  // Last resort only. The normal Rumah Tambi configuration uses spawnPoint above.
  const bounds = new Box3().setFromObject(modelRoot);
  if (bounds.isEmpty()) {
    throw new Error('[RumahTambi FPS] Batas model kosong; titik awal pemain tidak dapat ditentukan.');
  }
  const center = bounds.getCenter(new Vector3());
  const eyePosition = new Vector3(center.x, 0 + options.eyeHeight, bounds.max.z * 0.9);
  const target = new Vector3(center.x, eyePosition.y, center.z);
  return {
    eyePosition,
    quaternion: makeLookQuaternion(camera, eyePosition, target),
    source: 'fallback otomatis dari batas model (perlu pemeriksaan visual)',
  };
}

function getTriangleCount(geometry) {
  if (geometry.index) return Math.floor(geometry.index.count / 3);
  return Math.floor((geometry.attributes.position?.count ?? 0) / 3);
}

// The current Blender-derived scene has a full triangular front gable panel behind each
// decorative door. The door leaf can swing open, but that uncut panel still blocks
// the entrance. Cut a real rectangular aperture in the loaded Three.js geometry.
// This is a runtime-only edit: the source .blend and source Blender file remains untouched.
const TAMBI_DOOR_OPENING_RECT = {
  minX: -0.08,
  maxX: 1.04,
  minY: 2.43,
  maxY: 4.30,
};

function clipDoorPolygon(vertices, axis, value, keepLess) {
  if (!vertices.length) return [];
  const output = [];
  const coord = (v) => v.position[axis === 'x' ? 0 : 1];
  const inside = (v) => keepLess ? coord(v) <= value + 1e-7 : coord(v) >= value - 1e-7;
  const intersect = (a, b) => {
    const av = coord(a), bv = coord(b);
    const t = Math.abs(bv - av) < 1e-12 ? 0 : (value - av) / (bv - av);
    const position = a.position.map((v, i) => v + (b.position[i] - v) * t);
    const normal = a.normal.map((v, i) => v + (b.normal[i] - v) * t);
    const normalLength = Math.hypot(...normal) || 1;
    return { position, normal: normal.map((v) => v / normalLength) };
  };
  let previous = vertices[vertices.length - 1];
  let previousInside = inside(previous);
  for (const current of vertices) {
    const currentInside = inside(current);
    if (currentInside) {
      if (!previousInside) output.push(intersect(previous, current));
      output.push(current);
    } else if (previousInside) {
      output.push(intersect(previous, current));
    }
    previous = current;
    previousInside = currentInside;
  }
  return output;
}

function clipTriangleOutsideDoor(vertices, rect) {
  // Four disjoint convex regions cover everything outside the doorway rectangle.
  const regions = [
    [['x', rect.minX, true]],
    [['x', rect.maxX, false]],
    [['x', rect.minX, false], ['x', rect.maxX, true], ['y', rect.minY, true]],
    [['x', rect.minX, false], ['x', rect.maxX, true], ['y', rect.maxY, false]],
  ];
  const result = [];
  for (const region of regions) {
    let polygon = vertices;
    for (const [axis, value, keepLess] of region) {
      polygon = clipDoorPolygon(polygon, axis, value, keepLess);
      if (polygon.length < 3) break;
    }
    if (polygon.length >= 3) {
      for (let i = 1; i < polygon.length - 1; i += 1) {
        result.push([polygon[0], polygon[i], polygon[i + 1]]);
      }
    }
  }
  return result;
}

function geometryCoversDoorCenter(geometry, x = 0.48, y = 3.30) {
  const position = geometry?.getAttribute?.('position');
  if (!position) return false;
  const index = geometry.index;
  const count = index ? Math.floor(index.count / 3) : Math.floor(position.count / 3);
  for (let tri = 0; tri < count; tri += 1) {
    const ids = index
      ? [index.getX(tri * 3), index.getX(tri * 3 + 1), index.getX(tri * 3 + 2)]
      : [tri * 3, tri * 3 + 1, tri * 3 + 2];
    const a = [position.getX(ids[0]), position.getY(ids[0])];
    const b = [position.getX(ids[1]), position.getY(ids[1])];
    const c = [position.getX(ids[2]), position.getY(ids[2])];
    const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(den) < 1e-10) continue;
    const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / den;
    const v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / den;
    const w = 1 - u - v;
    if (u >= -1e-6 && v >= -1e-6 && w >= -1e-6) return true;
  }
  return false;
}

function carveDoorRectangleFromMesh(mesh, { addRevealFaces = false } = {}) {
  const geometry = mesh?.geometry;
  const position = geometry?.getAttribute?.('position');
  let normal = geometry?.getAttribute?.('normal');
  if (!geometry || !position) return null;
  // The JavaScript geometry builder shares BufferGeometry resources across duplicated house nodes.
  // Once the common local geometry is carved, the remaining house nodes already
  // inherit the same doorway; count those instances as successfully handled.
  if (geometry.userData?.tambiDoorwayCarved) {
    return { mesh: mesh.name, sharedGeometry: true, clippedTriangles: 0, outputTriangles: getTriangleCount(geometry) };
  }
  if (!normal) geometry.computeVertexNormals();
  const usableNormal = geometry.getAttribute('normal');
  if (!usableNormal) return null;

  const rect = TAMBI_DOOR_OPENING_RECT;
  if (addRevealFaces && !geometry.boundingBox) geometry.computeBoundingBox();
  const index = geometry.index;
  const triangleCount = index ? Math.floor(index.count / 3) : Math.floor(position.count / 3);
  const outputPositions = [];
  const outputNormals = [];
  const removedFaces = [];
  let clippedTriangles = 0;

  const readVertex = (vertexIndex) => ({
    position: [position.getX(vertexIndex), position.getY(vertexIndex), position.getZ(vertexIndex)],
    normal: [usableNormal.getX(vertexIndex), usableNormal.getY(vertexIndex), usableNormal.getZ(vertexIndex)],
  });
  const appendTriangle = (triangle) => {
    for (const vertex of triangle) {
      outputPositions.push(...vertex.position);
      const n = vertex.normal;
      const len = Math.hypot(n[0], n[1], n[2]) || 1;
      outputNormals.push(n[0] / len, n[1] / len, n[2] / len);
    }
  };

  for (let tri = 0; tri < triangleCount; tri += 1) {
    const ids = index
      ? [index.getX(tri * 3), index.getX(tri * 3 + 1), index.getX(tri * 3 + 2)]
      : [tri * 3, tri * 3 + 1, tri * 3 + 2];
    const vertices = ids.map(readVertex);
    const xs = vertices.map((v) => v.position[0]);
    const ys = vertices.map((v) => v.position[1]);
    const overlaps = Math.min(...xs) < rect.maxX && Math.max(...xs) > rect.minX &&
      Math.min(...ys) < rect.maxY && Math.max(...ys) > rect.minY;
    if (!overlaps) {
      appendTriangle(vertices);
      continue;
    }

    const clipped = clipTriangleOutsideDoor(vertices, rect);
    if (!clipped.length) {
      clippedTriangles += 1;
      continue;
    }
    if (clipped.length !== 1 || clipped[0].length !== 3 ||
        clipped[0].some((v, i) => v.position.some((value, axis) => Math.abs(value - vertices[i].position[axis]) > 1e-6))) {
      clippedTriangles += 1;
    }
    clipped.forEach(appendTriangle);
  }

  // The large triangular front/back faces become two polygons with a doorway notch.
  // Add the three narrow reveal faces through the 12 cm gable thickness.
  if (addRevealFaces) {
    const zFront = geometry.boundingBox?.min.z ?? 3.36;
    const zBack = geometry.boundingBox?.max.z ?? 3.48;
    const x0 = rect.minX, x1 = rect.maxX, y0 = rect.minY, y1 = rect.maxY;
    const sideFaces = [
      // Left reveal, normal +X.
      [[x0,y0,zFront],[x0,y1,zFront],[x0,y1,zBack]],
      [[x0,y0,zFront],[x0,y1,zBack],[x0,y0,zBack]],
      // Right reveal, normal -X.
      [[x1,y0,zFront],[x1,y0,zBack],[x1,y1,zBack]],
      [[x1,y0,zFront],[x1,y1,zBack],[x1,y1,zFront]],
      // Top reveal, normal -Y.
      [[x0,y1,zFront],[x1,y1,zFront],[x1,y1,zBack]],
      [[x0,y1,zFront],[x1,y1,zBack],[x0,y1,zBack]],
    ];
    const sideNormals = [[1,0,0],[1,0,0],[-1,0,0],[-1,0,0],[0,-1,0],[0,-1,0]];
    sideFaces.forEach((triangle, i) => {
      appendTriangle(triangle.map((p) => ({ position: p, normal: sideNormals[i] })));
    });
  }

  // BufferGeometry constructors are injected by the caller to keep this module's
  // imports explicit and avoid any global THREE dependency.
  if (!mesh.userData.__makeDoorGeometry) return null;
  const replacement = mesh.userData.__makeDoorGeometry(outputPositions, outputNormals, geometry);
  if (!replacement) return null;
  replacement.userData.tambiDoorwayCarved = true;
  replacement.computeBoundingBox();
  replacement.computeBoundingSphere();
  mesh.geometry = replacement;
  geometry.dispose();
  return { mesh: mesh.name, clippedTriangles, outputTriangles: outputPositions.length / 9 };
}

function normalizeDoorwayName(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/[_]+/g, ' ')
    .replace(/[|]+/g, ' | ')
    .replace(/[\t\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function carveFrontGableDoorways(modelRoot, makeGeometry) {
  modelRoot.updateWorldMatrix(true, true);
  const report = {
    basePanels: [],
    facadePanelsDetected: [],
    facadePanelsPreserved: [],
    alreadyOpen: [],
    failed: [],
  };
  const getPath = (object) => {
    const names = [];
    let current = object;
    while (current && current !== modelRoot) {
      names.push(normalizeDoorwayName(current.name ?? ''));
      current = current.parent;
    }
    return normalizeDoorwayName(names.reverse().join(' | '));
  };

  modelRoot.traverse((object) => {
    if (!object.isMesh || !object.geometry?.getAttribute?.('position')) return;
    const path = getPath(object);
    if (!/gable\s+depan/i.test(path)) return;

    const isBase = /papan\s+dasar\s+segitiga\s+utuh/i.test(path);
    const isFacade = /sirap\s+fasad\s+bertumpuk/i.test(path);
    if (isFacade) {
      // In the current source scene the three fascia-shingle groups already leave the
      // central door opening clear. Preserve their material groups and detail.
      report.facadePanelsDetected.push(object.name || path);
      report.facadePanelsPreserved.push(object.name || path);
      return;
    }
    if (!isBase) return;

    // If the user has already run the Blender repair script and re-exported,
    // do not cut the same aperture or add duplicate reveal faces again.
    if (!geometryCoversDoorCenter(object.geometry)) {
      report.alreadyOpen.push(object.name || path);
      report.basePanels.push({ mesh: object.name, alreadyOpen: true });
      return;
    }

    object.userData.__makeDoorGeometry = makeGeometry;
    const result = carveDoorRectangleFromMesh(object, { addRevealFaces: true });
    delete object.userData.__makeDoorGeometry;
    if (!result) {
      report.failed.push({ name: object.name, path });
      return;
    }
    report.basePanels.push(result);
  });

  console.info('[RumahTambi FPS] Bukaan masuk gable diproses', {
    basePanelInstances: report.basePanels.length,
    carved: report.basePanels.filter((item) => !item.alreadyOpen).length,
    alreadyOpen: report.alreadyOpen.length,
    facadePanelsDetected: report.facadePanelsDetected.length,
    facadePanelsPreserved: report.facadePanelsPreserved.length,
    failed: report.failed,
    opening: TAMBI_DOOR_OPENING_RECT,
  });
  if (report.basePanels.length !== 4 || report.failed.length) {
    const candidates = [];
    modelRoot.traverse((object) => {
      if (!object.isMesh) return;
      const path = getPath(object);
      if (/gable/i.test(path)) candidates.push({ name: object.name, normalizedPath: path });
    });
    console.error(
      `[RumahTambi FPS] FATAL: hanya ${report.basePanels.length}/4 panel dasar gable depan diproses. ` +
      'Kandidat:', candidates,
      'Gagal:', report.failed,
    );
  }
  return report;
}

function normalizeDoorObjectName(name) {
  // model export pipelines can expose the same Blender name as either
  // 'Daun pintu kayu' or 'Daun_pintu_kayu'. Normalize before matching.
  return String(name ?? '')
    .normalize('NFKC')
    .replace(/[_]+/g, ' ')
    .replace(/[\t\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getDoorPrefix(name) {
  const normalized = normalizeDoorObjectName(name);
  const match = normalized.match(/^(Tambi 0[2-4])\s*\|/i);
  return match ? `${match[1]} | ` : '';
}

function getHouseLabelFromName(name = '') {
  const normalized = normalizeDoorObjectName(name);
  const match = normalized.match(/^(Tambi 0[2-4])\s*\|/i);
  return match ? match[1] : 'Tambi 01';
}

function collectDoorAssemblies(modelRoot) {
  modelRoot.updateWorldMatrix(true, true);
  const allMeshes = [];
  modelRoot.traverse((object) => {
    if (object.isMesh && object.geometry?.attributes?.position) allMeshes.push(object);
  });

  const leafPattern = /daun\s+pintu\s+kayu/i;
  const boardPattern = /papan\s+vertikal\s+daun\s+pintu\s*\d*/i;
  const panelPattern = /bukaan\s+pintu\s*\|\s*ruang\s+gelap/i;
  const doorLeaves = allMeshes.filter((object) => leafPattern.test(normalizeDoorObjectName(object.name)));
  const doors = [];
  const assigned = new Set();
  const modelRootInverse = modelRoot.matrixWorld.clone().invert();

  for (const leaf of doorLeaves) {
    if (assigned.has(leaf)) continue;
    const prefix = getDoorPrefix(leaf.name ?? '');
    const belongsToUnit = (objectName) => {
      const normalized = normalizeDoorObjectName(objectName);
      return prefix
        ? normalized.startsWith(prefix)
        : !/^Tambi 0[2-4]\s*\|/i.test(normalized);
    };

    const doorParts = allMeshes.filter((object) => {
      const name = normalizeDoorObjectName(object.name);
      return belongsToUnit(name) && (leafPattern.test(name) || boardPattern.test(name));
    });
    const darkPanels = allMeshes.filter((object) => {
      const name = normalizeDoorObjectName(object.name);
      return belongsToUnit(name) && panelPattern.test(name);
    });
    // IMPORTANT: the centre crosshair often intersects the lower sill or upper
    // lintel, not the leaf itself. The previous build only mapped leaf/boards/panel,
    // so the information card said 'Pintu rumah' but E had no door assembly to toggle.
    const interactionParts = allMeshes.filter((object) => {
      const name = normalizeDoorObjectName(object.name);
      return belongsToUnit(name) && DOOR_INTERACTION_PATTERN.test(name);
    });
    if (!doorParts.some((object) => object === leaf)) continue;

    // The source geometry stores the door leaf as a centered local mesh with its width
    // along local X, height along local Y, and thickness along local Z. Compute
    // the hinge from the leaf's local bounds, not the combined world AABB of boards.
    if (!leaf.geometry.boundingBox) leaf.geometry.computeBoundingBox();
    const localBounds = leaf.geometry.boundingBox;
    if (!localBounds || localBounds.isEmpty()) continue;
    leaf.updateWorldMatrix(true, false);
    const localCenter = localBounds.getCenter(new Vector3());
    const localSize = localBounds.getSize(new Vector3());
    const widthAxisIsX = localSize.x >= localSize.z;
    const hingeLocal = localCenter.clone();
    const freeLocal = localCenter.clone();
    hingeLocal.y = localBounds.min.y;
    freeLocal.y = localBounds.min.y;
    if (widthAxisIsX) {
      hingeLocal.x = localBounds.min.x;
      freeLocal.x = localBounds.max.x;
    } else {
      hingeLocal.z = localBounds.min.z;
      freeLocal.z = localBounds.max.z;
    }
    const hingeWorld = hingeLocal.clone().applyMatrix4(leaf.matrixWorld);
    const freeWorld = freeLocal.clone().applyMatrix4(leaf.matrixWorld);
    const widthAxis = freeWorld.sub(hingeWorld).setY(0).normalize();
    if (widthAxis.lengthSq() < 0.5) widthAxis.set(1, 0, 0);

    const leafWorldBox = new Box3().setFromObject(leaf);
    const doorCenter = leafWorldBox.getCenter(new Vector3());
    const roofName = prefix
      ? `${prefix}Atap utama | sirap kayu satu per satu`
      : 'Atap utama | sirap kayu satu per satu';
    const roofMarker = modelRoot.getObjectByName(roofName);
    const houseCenter = roofMarker
      ? roofMarker.getWorldPosition(new Vector3())
      : doorCenter.clone().add(new Vector3(0, 0, -1));
    const inward = houseCenter.sub(doorCenter).setY(0).normalize();
    if (inward.lengthSq() < 0.5) inward.set(0, 0, -1);
    const rotationSign = Math.sign(widthAxis.clone().cross(inward).dot(UP)) || 1;
    const openAngle = rotationSign * Math.PI * 0.5;

    const pivot = new Group();
    const unitLabel = prefix.trim().replace(/\s*\|$/, '') || 'Tambi 01';
    pivot.name = `${unitLabel} | Door Hinge Pivot`;
    pivot.position.copy(hingeWorld.clone().applyMatrix4(modelRootInverse));
    modelRoot.add(pivot);
    modelRoot.updateWorldMatrix(true, true);
    pivot.updateWorldMatrix(true, false);
    const pivotWorldInverse = pivot.matrixWorld.clone().invert();

    // Keep every board/leaf in precisely the same world pose while moving it
    // beneath a shared hinge pivot. The original Blender mesh/material stays intact.
    const originalWorldMatrices = doorParts.map((object) => {
      object.updateWorldMatrix(true, false);
      return [object, object.matrixWorld.clone()];
    });
    for (const [object, worldMatrix] of originalWorldMatrices) {
      object.parent?.remove(object);
      pivot.add(object);
      object.matrixAutoUpdate = false;
      object.matrix.copy(pivotWorldInverse.clone().multiply(worldMatrix));
      object.matrixWorldNeedsUpdate = true;
      assigned.add(object);
    }
    modelRoot.updateWorldMatrix(true, true);

    const blocker = new Box3();
    for (const object of doorParts) blocker.union(new Box3().setFromObject(object));
    for (const panel of darkPanels) blocker.union(new Box3().setFromObject(panel));

    doors.push({
      id: unitLabel,
      prefix,
      pivot,
      parts: doorParts,
      movingParts: doorParts,
      panels: darkPanels,
      interactionParts,
      triggerObjects: [...new Set([...doorParts, ...darkPanels, ...interactionParts])],
      blocker,
      openAngle,
      targetAngle: 0,
      startAngle: 0,
      animationProgress: 1,
      isOpen: false,
    });
  }

  modelRoot.updateWorldMatrix(true, true);
  console.info('[RumahTambi FPS] Pintu rumah yang berhasil disiapkan', {
    count: doors.length,
    units: doors.map((door) => door.id),
    interactionTargetCounts: doors.map((door) => ({
      unit: door.id,
      movingParts: door.movingParts.length,
      panels: door.panels.length,
      triggers: door.triggerObjects.length,
      bounds: { min: door.blocker.min.toArray(), max: door.blocker.max.toArray() },
      names: door.triggerObjects.map((object) => object.name),
    })),
    expectedUnits: ['Tambi 01', 'Tambi 02', 'Tambi 03', 'Tambi 04'],
  });
  console.info('[RumahTambi FPS] Ringkasan pemetaan pintu', {
    assembled: doors.length,
    normalizedLeafNames: doorLeaves.map((object) => normalizeDoorObjectName(object.name)),
    expected: ['Tambi 01', 'Tambi 02', 'Tambi 03', 'Tambi 04'],
  });
  if (doors.length !== 4) {
    console.warn(`[RumahTambi FPS] Terdeteksi ${doors.length}/4 pintu utama. Periksa nama Daun pintu kayu pada GLB.`);
  }
  return doors;
}

const WALKABLE_SURFACE_PATTERN =
  /lahan utama|horizon.?ground|tapak tanah padat|jalur tanah|jalur batu|batu pijakan|papan lantai dek|lantai panggung|dek rumah|platform lantai/i;
const STAIR_TREAD_PATTERN = /^(?:Tambi 0[2-4]\s*\|\s*)?Anak tangga\s*\d+$/i;
// Individual deck boards are visually separated by tiny gaps. Treat them as one
// continuous indoor walking surface so the FPS capsule does not pogo at board seams.
const DECK_FLOOR_BOARD_PATTERN = /^papan\s+lantai\s+dek\s+\d+$/i;
// Measured directly from the current RumahTambi.glb terrain accessor and node transform.
// This fallback is used if the named terrain mesh is not present in the FPS root.
const MEASURED_GLB_GROUND_BOUNDS = new Box3(
  new Vector3(-24.65, -0.0793, -21.025),
  new Vector3(24.65, 0.0896, 22.475),
);
const MEASURED_GLB_GROUND_TOP_Y = 0.04;
// Measured from the uploaded RumahTambi.glb deck-board accessors in world space.
// The visual boards stop at these bounds; the invisible support plate is extended
// 0.82 m toward the interior edges/door threshold so the capsule remains grounded
// while crossing the doorway and the rear edge of the raised room.
const MEASURED_DECK_FLOOR_BOUNDS = {
  'Tambi 01': { min: [-2.583, 2.300, -3.075], max: [ 2.573, 2.420,  3.075] },
  'Tambi 02': { min: [41.116, 2.300, 32.812], max: [46.623, 2.420, 39.254] },
  'Tambi 03': { min: [26.731, 2.300, -45.247], max: [32.238, 2.420, -38.805] },
  'Tambi 04': { min: [-40.950, 2.300, -29.853], max: [-35.795, 2.420, -23.703] },
};
const STRUCTURAL_COLLIDER_PATTERN =
  /pagar|fence|gerbang|gate|dinding|wall|tiang|kolom|umpak|pondasi|bracing|kusen|ambang pintu|balok|gelondong|papan|pintu|door|lumbung|bangunan samping|kolong|railing|struktur|tangga\s*\|\s*sisi/i;
const DYNAMIC_DOOR_PART_PATTERN =
  /daun pintu kayu|papan vertikal daun pintu|bukaan pintu\s*\|\s*ruang gelap/i;
// Scene raycasts can hit the sill/lintel before the moving leaf. These are valid door
// interaction targets too, but must remain static structural collision where appropriate.
const DOOR_INTERACTION_PATTERN =
  /daun\s+pintu\s+kayu|papan\s+vertikal\s+daun\s+pintu|bukaan\s+pintu\s*\|\s*ruang\s+gelap|ambang\s+pintu\s+bawah|kusen\s+pintu\s*\|\s*ambang\s+atas|kusen\s+pintu\s*\|\s*tiang/i;

/**
 * Build a deliberately low-poly collision world.
 *
 * IMPORTANT: Do not feed the complete visual GLB into Octree.fromGraphNode().
 * The Rumah Tambi render model contains millions of triangles; the Octree addon
 * expands each triangle into multiple Vector3/Triangle objects and can exhaust
 * browser memory. Walkable surfaces stay as real geometry (small triangle budget),
 * while walls, posts and fences are represented by one oriented box each.
 */
function getHouseUnitFromName(name = '') {
  const match = String(name).match(/^(Tambi 0[2-4])\s*\|/i);
  return match ? match[1] : 'Tambi 01';
}

/**
 * Create invisible, continuous stair ramps under the four visual Rumah Tambi
 * staircases. The Blender treads are narrow round rungs; treating each rung as
 * a separate walkable triangle made the FPS capsule slip between/under them.
 * This collision-only ramp follows the measured centers/heights of each tread
 * and connects the yard surface to the actual deck height.
 */
function rayBoxEntryDistanceXZ(origin, direction, bounds) {
  let enter = -Infinity;
  let exit = Infinity;
  for (const axis of ['x', 'z']) {
    const d = direction[axis];
    const value = origin[axis];
    const min = bounds.min[axis];
    const max = bounds.max[axis];
    if (Math.abs(d) < 1e-7) {
      if (value < min || value > max) return null;
      continue;
    }
    let a = (min - value) / d;
    let b = (max - value) / d;
    if (a > b) [a, b] = [b, a];
    enter = Math.max(enter, a);
    exit = Math.min(exit, b);
    if (exit < enter) return null;
  }
  if (exit < Math.max(enter, 0)) return null;
  return Math.max(0, enter);
}

function createCollisionRampSegment(collisionRoot, material, unit, label, start, end, width, thickness) {
  const delta = end.clone().sub(start);
  const length = delta.length();
  if (length < 0.12) return null;
  const direction = delta.clone().normalize();
  const side = UP.clone().cross(direction).normalize();
  const normal = direction.clone().cross(side).normalize();
  if (normal.y < 0) {
    normal.negate();
    side.negate();
  }
  const basis = new Matrix4().makeBasis(side, normal, direction);
  const orientation = new Quaternion().setFromRotationMatrix(basis);
  const midpoint = start.clone().add(end).multiplyScalar(0.5);
  const mesh = new Mesh(new BoxGeometry(width, thickness, length), material);
  mesh.name = `FPS_STAIR_RAMP_${unit.replace(/\s+/g, '_')}_${label} [collision only]`;
  mesh.position.copy(midpoint).addScaledVector(normal, -thickness * 0.5);
  mesh.quaternion.copy(orientation);
  mesh.updateMatrix();
  collisionRoot.add(mesh);
  mesh.updateWorldMatrix(true, false);
  const horizontalDirection = new Vector3(delta.x, 0, delta.z).normalize();
  const horizontalLength = Math.hypot(delta.x, delta.z);
  return {
    mesh, label, start: start.clone(), end: end.clone(), direction,
    horizontalDirection, side, normal, width, length, horizontalLength,
  };
}

/**
 * Build stair surfaces from the measured coordinates of the four staircases
 * in the currently supplied RumahTambi.glb. This intentionally avoids relying
 * on the runtime node-name traversal that previously produced no usable ramp
 * in the user's browser session.
 *
 * Coordinates below are Scene world coordinates measured from:
 * - Anak tangga 01 and 10 bounding boxes
 * - Jalur tanah utama menuju tangga
 * - Papan lantai dek 01..23
 */
function createHouseStairRamps(modelRoot, collisionRoot, rampMaterial) {
  modelRoot.updateWorldMatrix(true, true);
  const rootMatrix = modelRoot.matrixWorld.clone();
  const worldPoint = (value) => new Vector3(...value).applyMatrix4(rootMatrix);

  const measured = [
    {
      unit: 'Tambi 01',
      groundStart: [0.480, 0.040, 7.774],
      stairTop: [0.480, 2.326, 4.118],
      deckEnd: [0.480, 2.420, 2.975],
      treadCount: 10,
    },
    {
      unit: 'Tambi 02',
      groundStart: [43.842, 0.040, 28.245],
      stairTop: [43.627, 2.326, 31.894],
      deckEnd: [43.567, 2.420, 32.912],
      treadCount: 10,
    },
    {
      unit: 'Tambi 03',
      groundStart: [29.512, 0.040, -34.237],
      stairTop: [29.727, 2.326, -37.887],
      deckEnd: [29.787, 2.420, -38.905],
      treadCount: 10,
    },
    {
      unit: 'Tambi 04',
      groundStart: [-37.888, 0.040, -19.004],
      stairTop: [-37.888, 2.326, -22.660],
      deckEnd: [-37.888, 2.420, -23.803],
      treadCount: 10,
    },
  ];

  const ramps = [];
  const rampWidth = 0.72;       // fits the measured clear gap between stair stringers
  const connectorWidth = 0.78;
  const rampThickness = 0.10;
  const approachBehind = 5.5;
  const approachSide = 4.2;

  for (const item of measured) {
    const start = worldPoint(item.groundStart);
    const top = worldPoint(item.stairTop);
    const deckEnd = worldPoint(item.deckEnd);

    const mainSegment = createCollisionRampSegment(
      collisionRoot, rampMaterial, item.unit, 'STAIRS',
      start, top, rampWidth, rampThickness,
    );
    const connectorSegment = createCollisionRampSegment(
      collisionRoot, rampMaterial, item.unit, 'DECK_CONNECTOR',
      top, deckEnd, connectorWidth, rampThickness,
    );

    if (!mainSegment || !connectorSegment) {
      console.error(`[RumahTambi FPS] Ramp ${item.unit} gagal dibuat dari koordinat GLB.`, item);
      continue;
    }

    // Keep the player's capsule center inside the actual clear stair lane.
    // The visible stair treads are about 0.86 m wide; the two side rails leave
    // roughly 0.62 m clear, so do not use the full visual AABB as a walking lane.
    mainSegment.walkableHalfWidth = 0.34;
    connectorSegment.walkableHalfWidth = 0.42;

    ramps.push({
      unit: item.unit,
      mesh: mainSegment.mesh,
      segments: [mainSegment, connectorSegment],
      start: start.clone(),
      end: deckEnd.clone(),
      horizontalDirection: mainSegment.horizontalDirection.clone(),
      side: mainSegment.side.clone(),
      width: rampWidth,
      stepCount: item.treadCount,
      slopeDegrees: Math.atan2(top.y - start.y, Math.hypot(top.x - start.x, top.z - start.z)) * 180 / Math.PI,
      groundY: start.y,
      deckTop: deckEnd.y,
      approachBehind,
      approachSide,
      measuredFromGLB: true,
    });
  }

  console.info('[RumahTambi FPS] RAMP TERUKUR: 4 jalur tangga + 4 konektor dek dibuat', ramps.map((ramp) => ({
    unit: ramp.unit,
    treads: ramp.stepCount,
    slopeDegrees: +ramp.slopeDegrees.toFixed(1),
    groundY: +ramp.groundY.toFixed(3),
    deckTop: +ramp.deckTop.toFixed(3),
    start: ramp.start.toArray().map((v) => +v.toFixed(3)),
    end: ramp.end.toArray().map((v) => +v.toFixed(3)),
    segments: ramp.segments.map((segment) => segment.label),
  })));

  if (ramps.length !== 4) {
    console.error(`[RumahTambi FPS] FATAL: hanya ${ramps.length}/4 ramp tangga dibuat.`);
  }
  return ramps;
}

function buildCollisionOctree(modelRoot, nonColliderPattern, doors = []) {
  modelRoot.updateWorldMatrix(true, true);

  const collisionRoot = new Group();
  const sharedCollisionMaterial = new MeshBasicMaterial();
  const sharedBoxGeometry = new BoxGeometry(1, 1, 1);
  const doorParts = new Set();
  for (const door of doors) {
    // Only meshes that move/disappear with the door are removed from the static
    // Octree. Sill and lintel are interaction targets but remain structural solids.
    for (const object of [...(door.movingParts ?? door.parts ?? []), ...(door.panels ?? [])]) {
      doorParts.add(object);
    }
  }

  const localCenter = new Vector3();
  const localSize = new Vector3();
  const worldPosition = new Vector3();
  const worldQuaternion = new Quaternion();
  const worldScale = new Vector3();
  const proxyMatrix = new Matrix4();
  let surfaceMeshes = 0;
  const walkableSurfaces = [];
  let boxMeshes = 0;
  let excludedMeshes = 0;
  let surfaceTriangles = 0;
  let namedWalkableMatches = 0;
  let doorwayGableTriangleMeshes = 0;
  let doorwayGableTriangles = 0;
  let doorwayThresholdsExcluded = 0;
  let terrainSource = null;
  let terrainSourceName = null;
  // Real GLB deck planks are 23 separate narrow boards per house. Their tiny
  // seams and many independent OBB contacts can make the capsule visibly bounce.
  // Accumulate their world bounds and replace them with one seamless floor plate.
  const deckFloorBoundsByHouse = new Map();

  modelRoot.traverse((object) => {
    if (!object.isMesh || !object.geometry?.attributes?.position) return;

    const rawName = object.name ?? '';
    // Duplicated houses prefix object names with "Tambi 02 |", etc.
    const name = rawName.replace(/^Tambi 0[2-4]\s*\|\s*/i, '');
    const normalizedName = normalizeDoorwayName(name);
    const isDeckFloorBoard = DECK_FLOOR_BOARD_PATTERN.test(normalizedName);
    if (isDeckFloorBoard) {
      object.updateWorldMatrix(true, false);
      const boardBounds = new Box3().setFromObject(object);
      if (!boardBounds.isEmpty()) {
        const unit = getHouseUnitFromName(rawName);
        let record = deckFloorBoundsByHouse.get(unit);
        if (!record) {
          record = { unit, bounds: new Box3().makeEmpty(), topY: -Infinity, boardCount: 0 };
          deckFloorBoundsByHouse.set(unit, record);
        }
        record.bounds.union(boardBounds);
        record.topY = Math.max(record.topY, boardBounds.max.y);
        record.boardCount += 1;
      }
      // Do not create one collider per plank; a continuous plate is added below.
      excludedMeshes += 1;
      return;
    }
    const isStairTread = STAIR_TREAD_PATTERN.test(normalizeDoorwayName(rawName));
    const isStairSideRail = /tangga\s*\|\s*sisi/i.test(normalizeDoorwayName(name));
    const isDiagonalGableTrim = /balok\s+tepi\s+segitiga\s+depan/i.test(normalizeDoorwayName(name));
    const normalizedMeshName = normalizeDoorwayName(name);
    const isPrimaryTerrain = /lahan\s+utama.*tanah\s+alami/i.test(normalizedMeshName);
    // The front gable backing panel has a real doorway cut-out in the loaded GLB.
    // Never replace this mesh with its full rectangular AABB: that AABB spans the
    // doorway and behaves like an invisible wall when the player tries to exit.
    const isFrontGableDoorPanel = /gable\s+depan\s*\|\s*papan\s+dasar\s+segitiga\s+utuh/i.test(normalizedMeshName);
    // The wooden lower sill is only a visual threshold (~10 cm high). Its box
    // collider blocks the capsule when leaving the deck, so keep it visible but
    // non-solid; the ramp/deck floor supplies continuous support underneath.
    const isDoorThresholdSill = /ambang\s+pintu\s+bawah/i.test(normalizedMeshName);
    const isWalkableSurface = !isStairTread && (isPrimaryTerrain || WALKABLE_SURFACE_PATTERN.test(name));
    // Every round wooden tread receives a light box collider. Earlier builds
    // excluded all treads, leaving the staircase physically empty whenever the
    // analytic ramp was not selected. Side rails remain excluded to preserve
    // the measured clear passage.
    const isStructuralSolid = isStairTread || (
      !isStairSideRail && STRUCTURAL_COLLIDER_PATTERN.test(name)
    );

    if (isPrimaryTerrain && object.isMesh) {
      terrainSource = object;
      terrainSourceName = rawName;
    }
    if (isWalkableSurface) namedWalkableMatches += 1;
    if (isStairSideRail || isDiagonalGableTrim) {
      // The two sloped front-gable trim beams have very large diagonal AABBs.
      // Replacing them with axis-aligned box colliders creates a false solid wall
      // across the doorway even though the wooden beams themselves flank it.
      excludedMeshes += 1;
      return;
    }

    // Do not let a vegetation/non-collider filter discard a surface explicitly
    // named as ground, path, stepping stone, stair, or raised floor.
    if (
      doorParts.has(object) ||
      DYNAMIC_DOOR_PART_PATTERN.test(name) ||
      object.userData?.noCollision === true ||
      object.userData?.collision === false ||
      ((object.visible === false || nonColliderPattern.test(name)) && !isWalkableSurface)
    ) {
      excludedMeshes += 1;
      return;
    }

    if (!isWalkableSurface && !isStructuralSolid) {
      excludedMeshes += 1;
      return;
    }

    const geometry = object.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const localBounds = geometry.boundingBox;
    if (!localBounds || localBounds.isEmpty()) {
      excludedMeshes += 1;
      return;
    }

    const triangleCount = getTriangleCount(geometry);

    // The broad main terrain is represented by one measured box floor below.
    // This avoids using thousands of terrain triangles for character collision.
    if (isPrimaryTerrain) return;

    if (isDoorThresholdSill) {
      doorwayThresholdsExcluded += 1;
      excludedMeshes += 1;
      return;
    }

    if (isFrontGableDoorPanel) {
      // Critical exit fix: use the panel's actual post-cut triangles, not a box
      // collider made from geometry.boundingBox. The full AABB covers the doorway
      // even when the mesh itself has an opening. The gable panel is small (~80
      // triangles per house), so retaining its true geometry is inexpensive.
      const hasClearOpening = !geometryCoversDoorCenter(geometry);
      if (!hasClearOpening) {
        console.error(
          `[RumahTambi FPS] Panel gable ${rawName} masih menutup pusat pintu; ` +
          'collider panel dilewati agar tidak membuat tembok AABB palsu.'
        );
        excludedMeshes += 1;
        return;
      }
      const portalAwareProxy = new Mesh(geometry, sharedCollisionMaterial);
      portalAwareProxy.name = `${rawName} [triangle collider with doorway opening]`;
      portalAwareProxy.matrixAutoUpdate = false;
      portalAwareProxy.matrix.copy(object.matrixWorld);
      portalAwareProxy.matrixWorld.copy(object.matrixWorld);
      collisionRoot.add(portalAwareProxy);
      doorwayGableTriangleMeshes += 1;
      doorwayGableTriangles += triangleCount;
      return;
    }

    if (isWalkableSurface && triangleCount <= 15000) {
      walkableSurfaces.push(object);
      const proxy = new Mesh(geometry, sharedCollisionMaterial);
      proxy.name = `${rawName} [walk surface]`;
      proxy.matrixAutoUpdate = false;
      proxy.matrix.copy(object.matrixWorld);
      proxy.matrixWorld.copy(object.matrixWorld);
      collisionRoot.add(proxy);
      surfaceMeshes += 1;
      surfaceTriangles += triangleCount;
      return;
    }

    if (!isStructuralSolid) {
      excludedMeshes += 1;
      return;
    }

    // Replace visual geometry with a small oriented bounding box. This keeps
    // fence planks, walls, posts and beams solid without copying their triangles.
    localBounds.getCenter(localCenter);
    localBounds.getSize(localSize);
    if (
      localSize.lengthSq() < 0.0025 ||
      localSize.x < 0.018 || localSize.y < 0.018 || localSize.z < 0.018
    ) {
      excludedMeshes += 1;
      return;
    }

    object.matrixWorld.decompose(worldPosition, worldQuaternion, worldScale);
    const center = localCenter.clone().applyMatrix4(object.matrixWorld);
    const size = localSize.clone().multiply(worldScale).set(
      Math.abs(localSize.x * worldScale.x),
      Math.abs(localSize.y * worldScale.y),
      Math.abs(localSize.z * worldScale.z),
    );
    if (
      !Number.isFinite(size.x + size.y + size.z) ||
      Math.max(size.x, size.y, size.z) > 18
    ) {
      excludedMeshes += 1;
      return;
    }

    const proxy = new Mesh(sharedBoxGeometry, sharedCollisionMaterial);
    proxy.name = `${rawName} [box collider]`;
    proxy.matrixAutoUpdate = false;
    proxyMatrix.compose(center, worldQuaternion, size);
    proxy.matrix.copy(proxyMatrix);
    proxy.matrixWorld.copy(proxyMatrix);
    collisionRoot.add(proxy);
    boxMeshes += 1;

    // The top face of each simplified tread box is also raycastable as a
    // walkable surface. The 0.224 m rise is below the 0.32 m FPS stepHeight.
    if (isStairTread) {
      proxy.name = `${rawName} [stair tread collider]`;
      walkableSurfaces.push(proxy);
      surfaceMeshes += 1;
      surfaceTriangles += 12;
    }
  });

  console.info('[RumahTambi FPS] COLLISION JALUR PINTU KELUAR disiapkan', {
    gablePanelsUsingActualTriangles: doorwayGableTriangleMeshes,
    gableTriangles: doorwayGableTriangles,
    lowerDoorSillsNonSolid: doorwayThresholdsExcluded,
    note: 'AABB gable utuh tidak dipakai; bukaan pintu tidak menjadi tembok collision.',
  });

  // Replace separate deck boards with one continuous collision plate per house.
  // The v9 runtime log showed only one detected deck region on some exports, and
  // the user's camera reached z=-3.69 while the visible boards ended at z=-3.075.
  // Seed any missing unit from measured GLB bounds, then extend the hidden plate
  // to the interior/threshold edges so a small gap cannot drop the capsule.
  for (const [unit, measured] of Object.entries(MEASURED_DECK_FLOOR_BOUNDS)) {
    const measuredBox = new Box3(
      new Vector3(...measured.min),
      new Vector3(...measured.max),
    ).applyMatrix4(modelRoot.matrixWorld);
    let record = deckFloorBoundsByHouse.get(unit);
    if (!record) {
      record = { unit, bounds: new Box3().makeEmpty(), topY: -Infinity, boardCount: 0, measuredFallback: true };
      deckFloorBoundsByHouse.set(unit, record);
    }
    record.bounds.union(measuredBox);
    record.topY = Math.max(record.topY, measuredBox.max.y);
  }

  const deckFloorRegions = [];
  for (const [unit, record] of deckFloorBoundsByHouse) {
    if (record.bounds.isEmpty() || !Number.isFinite(record.topY)) continue;
    const supportBounds = record.bounds.clone();
    // Slightly widen the plate and extend it along the house's long axis. This
    // bridges the measured 0.62 m rear-edge gap seen in the supplied screenshot.
    supportBounds.min.x -= 0.12;
    supportBounds.max.x += 0.12;
    supportBounds.min.z -= 0.82;
    supportBounds.max.z += 0.82;
    const deckSize = supportBounds.getSize(new Vector3());
    const deckCenter = supportBounds.getCenter(new Vector3());
    const plateThickness = 0.10;
    const plateSize = new Vector3(
      Math.max(1, deckSize.x),
      plateThickness,
      Math.max(1, deckSize.z),
    );
    const plate = new Mesh(sharedBoxGeometry, sharedCollisionMaterial);
    plate.name = `FPS_DECK_FLOOR_${unit.replace(/\s+/g, '_')} [collision only]`;
    plate.matrixAutoUpdate = false;
    const platePosition = new Vector3(deckCenter.x, record.topY - plateThickness * 0.5, deckCenter.z);
    proxyMatrix.compose(platePosition, new Quaternion(), plateSize);
    plate.matrix.copy(proxyMatrix);
    plate.matrixWorld.copy(proxyMatrix);
    collisionRoot.add(plate);
    walkableSurfaces.push(plate);
    surfaceMeshes += 1;
    boxMeshes += 1;
    surfaceTriangles += 12;
    deckFloorRegions.push({
      unit,
      minX: supportBounds.min.x,
      maxX: supportBounds.max.x,
      minZ: supportBounds.min.z,
      maxZ: supportBounds.max.z,
      topY: record.topY,
      boardCount: record.boardCount,
      usedMeasuredFallback: Boolean(record.measuredFallback),
      bounds: supportBounds.clone(),
      surface: plate,
      plateName: plate.name,
    });
  }
  console.info('[RumahTambi FPS] AREA PIJAK INTERIOR 4 RUMAH SIAP', deckFloorRegions.map((region) => ({
    unit: region.unit,
    boardsDetected: region.boardCount,
    measuredFallback: region.usedMeasuredFallback,
    topY: +region.topY.toFixed(3),
    x: [+region.minX.toFixed(2), +region.maxX.toFixed(2)],
    z: [+region.minZ.toFixed(2), +region.maxZ.toFixed(2)],
    collider: region.plateName,
  })));
  console.info('[RumahTambi FPS] LANTAI INTERIOR STABIL dibuat', deckFloorRegions.map((region) => ({
    unit: region.unit, boardsMerged: region.boardCount, topY: +region.topY.toFixed(3),
    x: [ +region.minX.toFixed(2), +region.maxX.toFixed(2) ],
    z: [ +region.minZ.toFixed(2), +region.maxZ.toFixed(2) ],
    collider: region.plateName,
  })));

  // Add four measured continuous ramps as a second support layer. Tread boxes
  // remain as the physical fallback so the staircase never becomes empty.
  const stairRamps = createHouseStairRamps(modelRoot, collisionRoot, sharedCollisionMaterial);
  for (const ramp of stairRamps) {
    for (const segment of ramp.segments) {
      walkableSurfaces.push(segment.mesh);
      surfaceMeshes += 1;
      surfaceTriangles += getTriangleCount(segment.mesh.geometry);
    }
  }

  // IMPORTANT: always create a floor collider. The console screenshot showed
  // that the runtime could not resolve the named terrain (surfaceMeshes: 0,
  // fallbackGround: null), even though the source scene contains it. Use the
  // measured GLB ground bounds as a deterministic fallback instead of leaving
  // the player with no floor at all.
  let terrainBounds;
  let groundSource = 'measured GLB bounds fallback';
  if (terrainSource?.isMesh) {
    terrainSource.updateWorldMatrix(true, false);
    const candidateBounds = new Box3().setFromObject(terrainSource);
    if (!candidateBounds.isEmpty()) {
      terrainBounds = candidateBounds;
      groundSource = `mesh bounds: ${terrainSourceName}`;
    }
  }
  if (!terrainBounds) {
    terrainBounds = MEASURED_GLB_GROUND_BOUNDS.clone().applyMatrix4(modelRoot.matrixWorld);
  }

  const terrainSize = terrainBounds.getSize(new Vector3());
  const terrainCenter = terrainBounds.getCenter(new Vector3());
  const floorTopY = groundSource.startsWith('mesh bounds:')
    ? Math.min(terrainBounds.max.y, Math.max(terrainBounds.min.y, MEASURED_GLB_GROUND_TOP_Y))
    : MEASURED_GLB_GROUND_TOP_Y;
  const floorThickness = 0.16;
  const floorGeometry = new BoxGeometry(
    Math.max(1, terrainSize.x),
    floorThickness,
    Math.max(1, terrainSize.z),
  );
  const floorMaterial = new MeshBasicMaterial({ side: DoubleSide });
  const floorProxy = new Mesh(floorGeometry, floorMaterial);
  floorProxy.name = 'FPS_FALLBACK_GROUND [collision only]';
  floorProxy.matrixAutoUpdate = false;
  floorProxy.position.set(
    terrainCenter.x,
    floorTopY - floorThickness * 0.5,
    terrainCenter.z,
  );
  floorProxy.updateMatrix();
  floorProxy.matrixWorld.copy(floorProxy.matrix);
  collisionRoot.add(floorProxy);
  walkableSurfaces.push(floorProxy);
  surfaceMeshes += 1;
  surfaceTriangles += 12;

  const fallbackGround = {
    minX: terrainBounds.min.x,
    maxX: terrainBounds.max.x,
    minZ: terrainBounds.min.z,
    maxZ: terrainBounds.max.z,
    height: floorTopY,
    name: floorProxy.name,
    source: groundSource,
  };

  collisionRoot.updateMatrixWorld(true);
  const octree = new Octree();
  octree.fromGraphNode(collisionRoot);

  // The Octree owns copied triangle data; dispose the generated floor resources
  // only after the raycast surface has been retained by walkableSurfaces.
  sharedBoxGeometry.dispose();
  sharedCollisionMaterial.dispose();
  // Keep the tiny 12-triangle fallback plane geometry alive for the ground raycaster.
  floorMaterial.dispose();
  collisionRoot.clear();

  const includedMeshes = surfaceMeshes + boxMeshes;
  if (includedMeshes === 0) {
    throw new Error('[RumahTambi FPS] Tidak ditemukan permukaan jalan atau struktur untuk collision.');
  }

  const stairStats = { 'Tambi 01': 0, 'Tambi 02': 0, 'Tambi 03': 0, 'Tambi 04': 0 };
  modelRoot.traverse((object) => {
    const normalizedName = normalizeDoorwayName(object.name ?? '');
    if (!object.isMesh || !/^(?:Tambi 0[2-4]\s*\|\s*)?Anak tangga\s*\d+$/i.test(normalizedName)) return;
    const match = normalizedName.match(/^(Tambi 0[2-4])\s*\|/i);
    const unit = match ? match[1] : 'Tambi 01';
    stairStats[unit] = (stairStats[unit] ?? 0) + 1;
  });
  const estimatedCollisionTriangles = surfaceTriangles + boxMeshes * 12;
  console.info('[RumahTambi FPS] COLLISION TANGGA + RAMP TERUKUR SIAP', {
    stairTreadsByHouse: stairStats,
    stairRamps: stairRamps.map(({ mesh, ...data }) => data),
    stairRampCount: stairRamps.length,
    deckFloorRegions: deckFloorRegions.map(({ unit, boardCount, topY, plateName }) => ({ unit, boardCount, topY, plateName })),
    surfaceMeshes,
    boxMeshes,
    excludedMeshes,
    surfaceTriangles,
    namedWalkableMatches,
    terrainSourceName,
    groundSource,
    fallbackGround,
    estimatedCollisionTriangles,
    sourceVisualTrianglesAvoided: 'Visual mesh penuh tidak dimasukkan ke Octree.',
  });

  return {
    octree,
    walkableSurfaces,
    includedMeshes,
    surfaceMeshes,
    boxMeshes,
    excludedMeshes,
    includedTriangles: estimatedCollisionTriangles,
    fallbackGround,
    stairRamps,
    deckFloorRegions,
  };
}

export class RumahTambiFPS {
  constructor({
    camera,
    renderer,
    modelRoot,
    modelBounds = null,
    orbitControls = null,
    walkButton = null,
    onFocusChange = () => {},
    onInteract = () => {},
    resolveObjectInfo = getObjectInfo,
    onModeChange = () => {},
    spawnPoint = [0.48, 1.65, 15.5],
    spawnLookAt = [0.48, 2.45, 3.67],
    spawnCameraName = null,
    spawnMarkerName = 'FPS_SPAWN_MAIN',
    eyeHeight = 1.65,
    playerRadius = 0.27,
    moveSpeed = 4.2,
    sprintSpeed = 7.0,
    gravity = 22,
    jumpSpeed = 5.8,
    stepHeight = 0.29,
    maxFocusDistance = 5.0,
    focusInterval = 0.22,
    nonColliderPattern = DEFAULT_NON_COLLIDERS,
  }) {
    if (!camera?.isCamera) throw new TypeError('RumahTambiFPS: camera harus berupa kamera Three.js.');
    if (!renderer?.domElement) throw new TypeError('RumahTambiFPS: renderer tidak tersedia.');
    if (!modelRoot?.isObject3D) throw new TypeError('RumahTambiFPS: model geometri belum dimuat.');

    this.camera = camera;
    this.renderer = renderer;
    this.modelRoot = modelRoot;
    this.modelBounds = modelBounds?.isBox3 ? modelBounds.clone() : new Box3().setFromObject(modelRoot);
    this.orbitControls = orbitControls;
    this.walkButton = walkButton;
    this.onFocusChange = onFocusChange;
    this.onInteract = onInteract;
    this.resolveObjectInfo = resolveObjectInfo;
    this.onModeChange = onModeChange;
    this.options = {
      spawnPoint,
      spawnLookAt,
      spawnCameraName,
      spawnMarkerName,
      eyeHeight,
      playerRadius,
      moveSpeed,
      sprintSpeed,
      gravity,
      jumpSpeed,
      stepHeight,
      maxFocusDistance,
      focusInterval,
    };

    this.pointerControls = new PointerLockControls(camera, renderer.domElement);
    const makeDoorGeometry = (positions, normals, originalGeometry) => {
      const replacement = new BufferGeometry();
      replacement.name = `${originalGeometry.name || 'Gable'} | doorway cutout`;
      replacement.setAttribute('position', new Float32BufferAttribute(positions, 3));
      replacement.setAttribute('normal', new Float32BufferAttribute(normals, 3));
      replacement.userData = { ...originalGeometry.userData, tambiDoorwayCarved: true };
      return replacement;
    };
    this.doorwayCutouts = carveFrontGableDoorways(modelRoot, makeDoorGeometry);
    this.doors = collectDoorAssemblies(modelRoot);
    this.doorObjectMap = new Map();
    this.doorNameMap = new Map();
    for (const door of this.doors) {
      for (const object of door.triggerObjects) {
        this.doorObjectMap.set(object, door);
        this.doorNameMap.set(normalizeDoorObjectName(object.name).toLowerCase(), door);
      }
    }
    // Collision is built lazily only when the user enters Walk mode.
    // This lets the normal 3D viewer finish loading without a large startup spike.
    this.collision = null;
    this.nonColliderPattern = nonColliderPattern;
    this.raycaster = new Raycaster();
    this.raycaster.far = maxFocusDistance;
    this.groundRaycaster = new Raycaster();
    this.groundRaycaster.far = 1.25;
    this.groundDown = new Vector3(0, -1, 0);
    this.groundProbeOrigin = new Vector3();
    this.walkableSurfaces = [];
    this.fallbackGround = null;
    this.stairRamps = [];
    this.deckFloorRegions = [];
    this.lastGroundSurfaceName = null;
    this.debugHud = null;
    this.debugTimer = 0;
    this.focusTargets = [];
    this.focusRecords = [];
    const focusNamePattern = /palindo|kalamba|guma|pasatimpo|rapu|tungku|pintu|tangga|anak tangga|pagar|jalur|pijakan|lumbung|bangunan samping|keranjang|tiang|umpak|kolong|atap|bambu|batu|lantai|dinding|jendela|kusen|pohon|vegetasi|rumput/i;
    modelRoot.updateWorldMatrix(true, true);
    modelRoot.traverse((object) => {
      if (!object.isMesh || !object.geometry?.attributes?.position) return;
      const data = object.userData ?? {};
      const name = object.name ?? '';
      const hasMetadata = Boolean(
        data.infoTitle || data['Info Title'] || data.infoDescription || data['Info Description'] ||
        data.infoFactsText || data['Model Note'] || data.infoLongDescription,
      );
      if (!hasMetadata && !focusNamePattern.test(name)) return;
      if (!object.geometry.boundingSphere) object.geometry.computeBoundingSphere();
      if (!object.geometry.boundingSphere) return;
      this.focusTargets.push(object);
      this.focusRecords.push({ object, localSphere: object.geometry.boundingSphere.clone(), worldSphere: new Sphere() });
    });
    this.velocity = new Vector3();
    this.forward = new Vector3();
    this.right = new Vector3();
    this.desiredMove = new Vector3();
    this.focusedObject = null;
    this.focusedHit = null;
    this.focusedDoor = null;
    this.isOnFloor = false;
    this.isDisposed = false;
    this.jumpRequested = false;
    this.focusTimer = 0;
    this.keys = new Set();
    this.savedOrbitEnabled = orbitControls?.enabled ?? true;
    this.savedOrbitState = null;

    const spawn = resolveSpawn(modelRoot, this.options, camera);
    this.spawnEyePosition = spawn.eyePosition.clone();
    this.spawnQuaternion = spawn.quaternion.clone();

    this.overlayRoot = renderer.domElement.closest('.viewer') ?? renderer.domElement.parentElement;
    this.crosshair = this.createCrosshair();
    this.statusHint = this.createStatusHint();
    this.debugHud = this.createDebugHud();
    this.focusCard = this.createFocusCard();

    this.handleLock = () => this.handlePointerLock(true);
    this.handleUnlock = () => this.handlePointerLock(false);
    this.handleKeyDown = (event) => this.onKeyDown(event);
    this.handleKeyUp = (event) => this.onKeyUp(event);
    this.handleButtonClick = () => this.toggle();
    this.handlePointerLockError = () => this.handleLockError();

    this.pointerControls.addEventListener('lock', this.handleLock);
    this.pointerControls.addEventListener('unlock', this.handleUnlock);
    window.addEventListener('keydown', this.handleKeyDown, true);
    window.addEventListener('keyup', this.handleKeyUp, true);
    document.addEventListener('pointerlockerror', this.handlePointerLockError);
    this.walkButton?.addEventListener('click', this.handleButtonClick);

    console.info('[RumahTambi FPS] Kontrol siap; collision akan dibuat saat mode Jalan dimulai.', {
      spawn: spawn.source,
      spawnEye: this.spawnEyePosition.toArray().map((value) => +value.toFixed(2)),
      doors: this.doors.length,
      doorUnits: this.doors.map((door) => door.id),
      focusTargets: this.focusTargets.length,
      metadataAwareFocus: true,
      stepHeight: this.options.stepHeight,
    });
  }

  createCrosshair() {
    const element = document.createElement('div');
    element.className = 'fps-crosshair';
    element.setAttribute('aria-hidden', 'true');
    element.hidden = true;
    this.overlayRoot.appendChild(element);
    return element;
  }

  createStatusHint() {
    const element = document.createElement('div');
    element.className = 'fps-status-hint';
    element.textContent = 'W A S D bergerak  ·  Mouse melihat  ·  Shift berlari  ·  Space lompat  ·  E informasi  ·  Esc keluar';
    element.hidden = true;
    this.overlayRoot.appendChild(element);
    return element;
  }

  createDebugHud() {
    const element = document.createElement('div');
    element.className = 'fps-debug-hud';
    element.textContent = 'FPS: menyiapkan posisi pemain…';
    element.hidden = true;
    this.overlayRoot.appendChild(element);
    return element;
  }


  createFocusCard() {
    const root = document.createElement('section');
    root.className = 'fps-focus-card';
    root.hidden = true;
    root.setAttribute('aria-live', 'polite');
    const category = document.createElement('div');
    category.className = 'fps-focus-category';
    const title = document.createElement('strong');
    title.className = 'fps-focus-title';
    const description = document.createElement('p');
    description.className = 'fps-focus-description';
    const facts = document.createElement('ul');
    facts.className = 'fps-focus-facts';
    const action = document.createElement('div');
    action.className = 'fps-focus-action';
    root.append(category, title, description, facts, action);
    this.overlayRoot.appendChild(root);
    return { root, category, title, description, facts, action };
  }

  updateFocusCard(object, info, door = null) {
    if (!this.focusCard) return;
    if (!object || !info) {
      this.focusCard.root.hidden = true;
      return;
    }
    const card = this.focusCard;
    card.root.hidden = false;
    card.category.textContent = info.subtitle || 'INFORMASI OBJEK';
    card.title.textContent = info.title || object.name || 'Objek Rumah Tambi';
    card.description.textContent = info.description || 'Informasi objek belum tersedia.';
    card.facts.replaceChildren();
    for (const item of (info.facts || []).slice(0, 4)) {
      const li = document.createElement('li');
      li.textContent = Array.isArray(item) ? `${item[0]}: ${item[1]}` : String(item);
      card.facts.appendChild(li);
    }
    card.action.textContent = door
      ? (door.isOpen ? `${door.id} · PINTU TERBUKA · TEKAN E UNTUK MENUTUP` : `${door.id} · PINTU TERDETEKSI · TEKAN E UNTUK MEMBUKA`)
      : 'Deskripsi lengkap juga tampil pada panel informasi di samping.';
  }

  findDoorAlongView(maxDistance = 5.0) {
    // Resolve the doorway from the actual FPS crosshair ray. This does not depend
    // on which metadata ancestor the geometry scene builder supplied for the information card.
    if (!this.camera || !this.doors?.length || !this.raycaster) return null;
    this.camera.getWorldDirection(this.forward);
    this.raycaster.set(this.camera.position, this.forward);

    let bestDoor = null;
    let bestDistance = Infinity;
    const hitPoint = new Vector3();
    for (const door of this.doors) {
      // The blocker is the measured world AABB of this door leaf + dark opening.
      // A small expansion includes the frame/sill while avoiding neighbouring doors.
      const targetBox = door.blocker.clone().expandByScalar(0.28);
      const point = this.raycaster.ray.intersectBox(targetBox, hitPoint);
      if (!point) continue;
      const distance = this.camera.position.distanceTo(point);
      if (distance <= maxDistance && distance < bestDistance) {
        bestDistance = distance;
        bestDoor = door;
      }
    }
    return bestDoor;
  }

  findDoorForObject(object) {
    // Resolve only semantic door targets. Do not infer a door merely because one
    // happens to be somewhere along the view ray; that used to close an open door
    // when the crosshair moved to the adjacent gable/wall.
    const candidates = [object, this.focusedHit?.object].filter(Boolean);
    let semanticDoorTarget = false;
    for (const candidate of candidates) {
      let current = candidate;
      while (current) {
        const found = this.doorObjectMap.get(current);
        if (found) return found;
        current = current.parent;
      }

      const objectName = normalizeDoorObjectName(candidate.name);
      const isDoorName = DOOR_INTERACTION_PATTERN.test(objectName) || /\b(pintu|door)\b/i.test(objectName);
      semanticDoorTarget ||= isDoorName;
      if (!isDoorName) continue;

      const byNormalizedName = this.doorNameMap?.get(objectName.toLowerCase());
      if (byNormalizedName) return byNormalizedName;
      const unit = getHouseLabelFromName(objectName);
      const byUnit = this.doors.find((door) => door.id === unit);
      if (byUnit && DOOR_INTERACTION_PATTERN.test(objectName)) return byUnit;
    }

    // Only use the exact ray hit point when the hit is already identified as a
    // door/frame/panel. A nearby gable triangle is never a door interaction.
    if (!semanticDoorTarget) return null;
    const hitPoint = this.focusedHit?.point;
    if (!hitPoint?.isVector3) return null;
    let bestDoor = null;
    let bestDistance = Infinity;
    for (const door of this.doors) {
      const expanded = door.blocker.clone().expandByScalar(0.22);
      if (!expanded.containsPoint(hitPoint)) continue;
      const distance = expanded.getCenter(new Vector3()).distanceTo(hitPoint);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestDoor = door;
      }
    }
    return bestDoor;
  }

  findDoorForFocusedHit(object, hit = null, info = null) {
    if (!this.doors?.length || !hit?.point?.isVector3) return null;
    const hitObject = hit.object ?? null;
    const semanticText = [
      object?.name,
      hitObject?.name,
      info?.title,
      object?.userData?.infoTitle,
      object?.userData?.['Info Title'],
      hitObject?.userData?.infoTitle,
      hitObject?.userData?.['Info Title'],
    ].filter(Boolean).map(normalizeDoorObjectName).join(' ');
    if (!/(pintu|door)/i.test(semanticText)) return null;

    let bestDoor = null;
    let bestDistance = Infinity;
    for (const door of this.doors) {
      const expanded = door.blocker.clone().expandByScalar(0.22);
      if (!expanded.containsPoint(hit.point)) continue;
      const distance = expanded.getCenter(new Vector3()).distanceTo(hit.point);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestDoor = door;
      }
    }
    return bestDoor;
  }

  updateDebugHud() {
    if (!this.debugHud || !this.camera) return;
    const position = this.camera.position;
    const surface = this.lastGroundSurfaceName || 'belum terdeteksi';
    const approach = this.getNearestStairApproach();
    const stairText = approach
      ? ` · ARAH TANGGA ${approach.unit} · offset ${approach.lateral.toFixed(2)} m`
      : '';
    this.debugHud.textContent =
      `X ${position.x.toFixed(2)} · Y ${position.y.toFixed(2)} · Z ${position.z.toFixed(2)}  |  ` +
      `${this.isOnFloor ? 'BERPIJAK' : 'TIDAK BERPIJAK'} · ${surface}${stairText}`;
  }

  resetPlayerToSpawn() {
    const radius = this.options.playerRadius;
    const height = this.options.eyeHeight;
    const eye = this.spawnEyePosition;

    this.playerCollider = new Capsule(
      new Vector3(eye.x, eye.y - height + radius, eye.z),
      new Vector3(eye.x, eye.y - radius, eye.z),
      radius,
    );
    this.camera.position.copy(eye);
    this.camera.quaternion.copy(this.spawnQuaternion);
    this.velocity.set(0, 0, 0);
  }

  /**
   * Ground support in addition to the low-poly Octree.
   * Some Ground patches are very thin and can be missed by a capsule
   * during the first physics frame. Probe the authored walkable meshes from
   * above, then snap the player's feet to the nearest valid surface.
   */
  isInsideFallbackGround(point) {
    const ground = this.fallbackGround;
    return Boolean(ground &&
      point.x >= ground.minX && point.x <= ground.maxX &&
      point.z >= ground.minZ && point.z <= ground.maxZ);
  }

  snapPlayerToWalkableSurface({ maxDrop = 0.62, allowStepUp = true } = {}) {
    if (!this.playerCollider || (!this.walkableSurfaces.length && !this.fallbackGround)) return false;
    // Do not pull the player down while the jump is rising.
    if (this.velocity.y > 0.15) return false;

    const radius = this.options.playerRadius;
    const footY = this.playerCollider.start.y - radius;
    const maxStep = allowStepUp ? this.options.stepHeight + 0.045 : 0.08;
    this.groundProbeOrigin.set(
      this.playerCollider.start.x,
      footY + maxStep + 0.24,
      this.playerCollider.start.z,
    );
    this.groundRaycaster.set(this.groundProbeOrigin, this.groundDown);
    this.groundRaycaster.near = 0;
    this.groundRaycaster.far = maxStep + 0.24 + maxDrop;

    const activeDeckRegion = this.getHouseDeckRegion(this.playerCollider.start);
    const surfacesToTest = activeDeckRegion?.surface
      ? [activeDeckRegion.surface]
      : this.walkableSurfaces;
    const hits = this.groundRaycaster.intersectObjects(surfacesToTest, false);
    let bestHit = null;
    let bestY = -Infinity;
    for (const hit of hits) {
      const difference = hit.point.y - footY;
      if (difference > maxStep || difference < -maxDrop) continue;
      if (hit.point.y > bestY) {
        bestY = hit.point.y;
        bestHit = hit;
      }
    }
    if (!bestHit) {
      // Analytic fallback support, derived from the imported Blender terrain bounds.
      if (!this.fallbackGround || !this.isInsideFallbackGround(this.playerCollider.start)) return false;
      const difference = this.fallbackGround.height - footY;
      if (difference > maxStep || difference < -maxDrop) return false;
      this.lastGroundSurfaceName = this.fallbackGround.name;
      if (Math.abs(difference) > 0.0005) {
        this.playerCollider.translate(new Vector3(0, difference, 0));
      }
      if (this.velocity.y < 0) this.velocity.y = 0;
      this.isOnFloor = true;
      return true;
    }

    const difference = bestHit.point.y - footY;
    this.lastGroundSurfaceName = bestHit.object?.name ?? '(walkable surface)';
    if (Math.abs(difference) > 0.0005) {
      this.playerCollider.translate(new Vector3(0, difference, 0));
    }
    if (this.velocity.y < 0) this.velocity.y = 0;
    this.isOnFloor = true;
    return true;
  }

  /**
   * Deterministic safety support for the explicitly measured Blender terrain.
   * The uploaded GLB contains the main path at y=0.04 and the main terrain
   * around y=-0.08..+0.09. This floor support catches small downward drift even
   * if a browser raycast misses a thin/irregular terrain triangle.
   */
  applyFallbackGroundSupport({ tolerance = 0.075 } = {}) {
    if (!this.playerCollider || !this.fallbackGround) return false;
    if (!this.isInsideFallbackGround(this.playerCollider.start)) return false;
    // Do not cancel an upward jump.
    if (this.velocity.y > 0.15) return false;

    const radius = this.options.playerRadius;
    const footY = this.playerCollider.start.y - radius;
    const difference = this.fallbackGround.height - footY;
    // Only catch contact and shallow penetration; never teleport a player down
    // from a stair tread or pull a player up from a deep fall.
    if (difference < -tolerance || difference > 0.22) return false;

    if (difference > 0.0005) {
      this.playerCollider.translate(new Vector3(0, difference, 0));
    }
    if (this.velocity.y < 0) this.velocity.y = 0;
    this.isOnFloor = true;
    this.lastGroundSurfaceName = `${this.fallbackGround.name} [analytical support]`;
    return true;
  }

  requestPointerLockFromGesture() {
    // IMPORTANT: call the browser API synchronously from the real Jalan button
    // click, BEFORE building the relatively expensive collision world. If we
    // wait until after buildCollisionOctree(), transient user activation may
    // expire and Chrome rejects the request with NotAllowedError.
    const element = this.renderer?.domElement;
    if (!element || typeof element.requestPointerLock !== 'function') {
      console.error('[RumahTambi FPS] Elemen viewer tidak mendukung Pointer Lock API.');
      this.handleLockError();
      return false;
    }

    try {
      const activation = navigator.userActivation?.isActive ?? 'unknown';
      console.info('[RumahTambi FPS] Meminta Pointer Lock langsung dari klik Jalan.', {
        userActivation: activation,
        elementConnected: element.isConnected,
      });

      // PointerLockControls already listens to document pointerlockchange and
      // pointerlockerror events, so using the same DOM element directly keeps
      // its internal isLocked state and lock/unlock events synchronized.
      const request = element.requestPointerLock();
      if (request && typeof request.catch === 'function') {
        request.catch((error) => {
          console.error('[RumahTambi FPS] Browser menolak Pointer Lock:', error);
          this.handleLockError();
        });
      }
      return true;
    } catch (error) {
      console.error('[RumahTambi FPS] Gagal meminta Pointer Lock:', error);
      this.handleLockError();
      return false;
    }
  }

  start() {
    if (this.isDisposed || this.pointerControls.isLocked) return;

    // Save the orbit state first (fast), then request pointer lock immediately
    // while the click's transient user activation is still valid.
    this.savedOrbitEnabled = this.orbitControls?.enabled ?? true;
    this.savedOrbitState = {
      cameraPosition: this.camera.position.clone(),
      cameraQuaternion: this.camera.quaternion.clone(),
      target: this.orbitControls?.target?.clone() ?? null,
    };
    if (this.orbitControls) this.orbitControls.enabled = false;

    if (!this.requestPointerLockFromGesture()) return;

    // Collision preparation may take noticeable time on this 3-million-triangle
    // settlement model. It must happen AFTER requestPointerLock(), not before it.
    if (!this.collision) {
      if (this.walkButton) {
        this.walkButton.disabled = true;
        this.walkButton.textContent = 'Menyiapkan collision…';
      }
      try {
        this.collision = buildCollisionOctree(this.modelRoot, this.nonColliderPattern, this.doors);
        this.walkableSurfaces = this.collision.walkableSurfaces ?? [];
        this.fallbackGround = this.collision.fallbackGround ?? null;
        this.stairRamps = this.collision.stairRamps ?? [];
        this.deckFloorRegions = this.collision.deckFloorRegions ?? [];
      } catch (error) {
        console.error('[RumahTambi FPS] Collision gagal dibuat:', error);
        this.pointerControls.unlock();
        if (this.walkButton) {
          this.walkButton.disabled = false;
          this.walkButton.textContent = 'Jalan';
        }
        return;
      }
      if (this.walkButton) {
        this.walkButton.disabled = false;
        this.walkButton.textContent = 'Jalan';
      }
    }

    this.resetPlayerToSpawn();
    this.isOnFloor = this.snapPlayerToWalkableSurface({ maxDrop: 0.85, allowStepUp: true });
    if (!this.isOnFloor) this.isOnFloor = this.applyFallbackGroundSupport({ tolerance: 0.075 });
    this.camera.position.copy(this.playerCollider.end).addScaledVector(UP, this.options.playerRadius);
    this.camera.quaternion.copy(this.spawnQuaternion);
    this.jumpRequested = false;
    console.info('[RumahTambi FPS] Posisi awal pemain', {
      eye: this.camera.position.toArray().map((value) => +value.toFixed(3)),
      footY: +(this.playerCollider.start.y - this.options.playerRadius).toFixed(3),
      grounded: this.isOnFloor,
      groundSurface: this.lastGroundSurfaceName,
      walkableSurfaces: this.walkableSurfaces.length,
      fallbackGround: this.fallbackGround,
    });
    if (!this.isOnFloor) {
      console.warn('[RumahTambi FPS] Tidak ada permukaan jalan tepat di bawah spawn. Periksa koordinat spawn dan nama mesh ground.');
    }
  }

  stop() {
    if (this.isDisposed) return;
    this.pointerControls.unlock();
  }

  toggle() {
    if (this.pointerControls.isLocked) this.stop();
    else this.start();
  }

  restoreOrbitState() {
    if (this.orbitControls) this.orbitControls.enabled = this.savedOrbitEnabled;
    if (this.savedOrbitState) {
      this.camera.position.copy(this.savedOrbitState.cameraPosition);
      this.camera.quaternion.copy(this.savedOrbitState.cameraQuaternion);
      if (this.savedOrbitState.target && this.orbitControls?.target) {
        this.orbitControls.target.copy(this.savedOrbitState.target);
      }
      this.savedOrbitState = null;
    }
  }

  handleLockError() {
    if (this.pointerControls.isLocked) return;
    this.restoreOrbitState();
    this.crosshair.hidden = true;
    this.statusHint.hidden = true;
    if (this.focusCard) this.focusCard.root.hidden = true;
    if (this.walkButton) {
      this.walkButton.textContent = 'Jalan';
      this.walkButton.setAttribute('aria-pressed', 'false');
    }
    this.onModeChange(false);
  }

  handlePointerLock(locked) {
    if (this.orbitControls) this.orbitControls.enabled = locked ? false : this.savedOrbitEnabled;
    if (!locked) this.restoreOrbitState();
    this.crosshair.hidden = !locked;
    this.statusHint.hidden = !locked;
    if (this.debugHud) this.debugHud.hidden = !locked;
    if (!locked && this.focusCard) this.focusCard.root.hidden = true;
    if (this.walkButton) {
      this.walkButton.textContent = locked ? 'Keluar dari Jalan' : 'Jalan';
      this.walkButton.setAttribute('aria-pressed', locked ? 'true' : 'false');
    }
    if (!locked) {
      this.keys.clear();
      this.velocity.set(0, 0, 0);
      this.jumpRequested = false;
      this.focusedDoor = null;
      this.setFocusedObject(null, null);
    }
    this.onModeChange(locked);
  }

  onKeyDown(event) {
    const isInteractKey = event.code === 'KeyE' || String(event.key ?? '').toLowerCase() === 'e';
    if (!this.pointerControls.isLocked) {
      if (isInteractKey) console.warn('[RumahTambi FPS] Tombol E diterima tetapi Pointer Lock tidak aktif; klik tombol Jalan lagi sebelum berinteraksi.');
      return;
    }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight', 'Space'].includes(event.code) || isInteractKey) {
      event.preventDefault();
    }
    if (event.code) this.keys.add(event.code);
    if (event.code === 'Space' && !event.repeat) this.jumpRequested = true;

    if (isInteractKey && !event.repeat) {
      // Prefer the door resolved at the exact metadata-bearing ray hit. This is
      // the same assembly that causes the on-screen card to show the E prompt.
      const currentInfo = this.focusedObject ? this.resolveObjectInfo(this.focusedObject) : null;
      const hitName = normalizeDoorObjectName(this.focusedHit?.object?.name);
      const door = this.focusedDoor
        ?? this.findDoorForObject(this.focusedHit?.object)
        ?? this.findDoorForObject(this.focusedObject)
        ?? this.findDoorForFocusedHit(this.focusedObject, this.focusedHit, currentInfo);
      console.info('[RumahTambi FPS] Interaksi E diterima', {
        key: event.code || event.key,
        pointerLocked: this.pointerControls.isLocked,
        focusedObject: this.focusedObject?.name ?? null,
        focusedTitle: currentInfo?.title ?? null,
        focusedHitObject: this.focusedHit?.object?.name ?? null,
        normalizedHitName: hitName,
        normalizedNameMapped: this.doorNameMap?.has(hitName.toLowerCase()) ?? false,
        focusedHitPoint: this.focusedHit?.point?.toArray?.().map((v) => +v.toFixed(3)) ?? null,
        storedDoor: this.focusedDoor?.id ?? null,
        targetDoor: door?.id ?? null,
        doorCount: this.doors.length,
      });

      if (door) {
        const changed = this.toggleDoor(door);
        if (changed) {
          if (this.focusedObject) this.setFocusedObject(this.focusedObject, this.focusedHit, true);
          else this.updateFocus(0.2);
          const infoObject = this.focusedObject ?? door.parts[0] ?? null;
          if (infoObject) {
            this.onInteract(infoObject, this.resolveObjectInfo(infoObject), this.focusedHit, {
              isDoor: true, doorId: door.id, doorOpen: door.isOpen,
            });
          }
        }
      } else {
        console.warn('[RumahTambi FPS] E diterima tetapi pintu belum terpetakan.', { doorCount: this.doors.length, hitName, normalizedNameMapped: this.doorNameMap?.has(hitName.toLowerCase()) ?? false, focusedTitle: currentInfo?.title ?? null });
        if (this.focusedObject) {
          this.onInteract(this.focusedObject, this.resolveObjectInfo(this.focusedObject), this.focusedHit, { isDoor: false });
        }
      }
    }
  }

  onKeyUp(event) {
    this.keys.delete(event.code);
  }

  toggleDoor(door) {
    if (!door) return false;
    if (door.isOpen) {
      const playerBox = this.getPlayerAABB();
      if (playerBox.intersectsBox(door.blocker)) {
        console.info('[RumahTambi FPS] Mundur sedikit sebelum menutup pintu.');
        return false;
      }
    }
    door.isOpen = !door.isOpen;
    door.startAngle = door.pivot.rotation.y;
    door.targetAngle = door.isOpen ? door.openAngle : 0;
    door.animationProgress = 0;
    for (const panel of door.panels) panel.visible = !door.isOpen;
    console.info(`[RumahTambi FPS] ${door.id} pintu ${door.isOpen ? 'dibuka' : 'ditutup'}.`);
    return true;
  }

  getPlayerAABB() {
    const radius = this.options.playerRadius;
    return new Box3(
      new Vector3(
        Math.min(this.playerCollider.start.x, this.playerCollider.end.x) - radius,
        Math.min(this.playerCollider.start.y, this.playerCollider.end.y) - radius,
        Math.min(this.playerCollider.start.z, this.playerCollider.end.z) - radius,
      ),
      new Vector3(
        Math.max(this.playerCollider.start.x, this.playerCollider.end.x) + radius,
        Math.max(this.playerCollider.start.y, this.playerCollider.end.y) + radius,
        Math.max(this.playerCollider.start.z, this.playerCollider.end.z) + radius,
      ),
    );
  }

  resolveClosedDoorCollisions() {
    const playerBox = this.getPlayerAABB();
    for (const door of this.doors) {
      if (door.isOpen || !playerBox.intersectsBox(door.blocker)) continue;
      const overlapX = Math.min(playerBox.max.x - door.blocker.min.x, door.blocker.max.x - playerBox.min.x);
      const overlapZ = Math.min(playerBox.max.z - door.blocker.min.z, door.blocker.max.z - playerBox.min.z);
      const doorCenter = door.blocker.getCenter(new Vector3());
      const playerCenter = playerBox.getCenter(new Vector3());
      if (overlapZ <= overlapX) {
        const direction = playerCenter.z >= doorCenter.z ? 1 : -1;
        this.playerCollider.translate(new Vector3(0, 0, direction * (overlapZ + 0.012)));
        if (this.velocity.z * direction < 0) this.velocity.z = 0;
      } else {
        const direction = playerCenter.x >= doorCenter.x ? 1 : -1;
        this.playerCollider.translate(new Vector3(direction * (overlapX + 0.012), 0, 0));
        if (this.velocity.x * direction < 0) this.velocity.x = 0;
      }
      playerBox.copy(this.getPlayerAABB());
    }
  }

  updateDoors(delta) {
    for (const door of this.doors) {
      if (door.animationProgress >= 1) continue;
      door.animationProgress = Math.min(1, door.animationProgress + delta / 0.5);
      const t = door.animationProgress;
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      door.pivot.rotation.y = door.startAngle + (door.targetAngle - door.startAngle) * eased;
    }
  }

  snapPlayerToStairRamp({ maxRaise = 2.65 } = {}) {
    if (!this.playerCollider || !this.stairRamps?.length) return false;
    if (this.velocity.y > 0.15) return false;

    const radius = this.options.playerRadius;
    const player = this.playerCollider.start;
    const footY = player.y - radius;
    for (const ramp of this.stairRamps) {
      for (const segment of ramp.segments) {
        const fromStart = new Vector3(player.x - segment.start.x, 0, player.z - segment.start.z);
        const along = fromStart.dot(segment.horizontalDirection);
        if (along < -0.12 || along > segment.horizontalLength + 0.18) continue;
        const lateral = fromStart.addScaledVector(segment.horizontalDirection, -along).dot(segment.side);
        const walkableHalfWidth = segment.walkableHalfWidth ?? 0.38;
        if (Math.abs(lateral) > walkableHalfWidth) continue;

        const t = Math.max(0, Math.min(1, along / Math.max(segment.horizontalLength, 1e-5)));
        const rampY = segment.start.y + (segment.end.y - segment.start.y) * t;
        const difference = rampY - footY;
        // Lift only when the player is below/at the ramp. Never pull them down
        // from the deck or from a jump trajectory.
        if (difference > maxRaise || difference < -0.20) continue;
        if (Math.abs(difference) > 0.0005) {
          this.playerCollider.translate(new Vector3(0, difference, 0));
        }
        if (this.velocity.y < 0) this.velocity.y = 0;
        this.isOnFloor = true;
        this.lastGroundSurfaceName = `FPS_STAIR_RAMP_${ramp.unit}_${segment.label}`;
        return true;
      }
    }
    return false;
  }

  getHouseDeckRegion(position = this.playerCollider?.start) {
    if (!position || !this.deckFloorRegions?.length) return null;
    const footY = position.y - this.options.playerRadius;
    return this.deckFloorRegions.find((region) =>
      position.x >= region.minX && position.x <= region.maxX &&
      position.z >= region.minZ && position.z <= region.maxZ &&
      footY >= region.topY - 0.95 && footY <= region.topY + 0.32
    ) ?? null;
  }

  // Deterministic interior support: use the measured deck plane directly instead
  // of letting the stair connector or the broad yard floor win the ground test.
  // Small drops are recovered; upward jumps are never cancelled.
  snapPlayerToDeckFloor({ maxDrop = 0.62, maxRaise = 0.16 } = {}) {
    if (!this.playerCollider || this.velocity.y > 0.15) return false;
    const region = this.getHouseDeckRegion(this.playerCollider.start);
    if (!region) return false;
    const footY = this.playerCollider.start.y - this.options.playerRadius;
    const difference = region.topY - footY;
    if (difference > maxRaise || difference < -maxDrop) return false;
    if (Math.abs(difference) > 0.0005) {
      this.playerCollider.translate(new Vector3(0, difference, 0));
    }
    if (this.velocity.y < 0) this.velocity.y = 0;
    this.isOnFloor = true;
    this.lastGroundSurfaceName = region.plateName;
    return true;
  }

  isInsideHouseDeck(position = this.playerCollider?.start) {
    return Boolean(this.getHouseDeckRegion(position));
  }

  getNearestStairApproach() {
    if (!this.playerCollider || !this.stairRamps?.length) return null;
    const player = this.playerCollider.start;
    let best = null;
    for (const ramp of this.stairRamps) {
      const main = ramp.segments[0];
      const offset = new Vector3(player.x - main.start.x, 0, player.z - main.start.z);
      const along = offset.dot(main.horizontalDirection);
      const lateral = offset.addScaledVector(main.horizontalDirection, -along).dot(main.side);
      const behind = Math.max(0, -along);
      const withinApproach = along >= -ramp.approachBehind &&
        along <= main.horizontalLength + 1.2 &&
        Math.abs(lateral) <= ramp.approachSide;
      if (!withinApproach) continue;
      const score = Math.abs(lateral) + behind * 0.12;
      if (!best || score < best.score) best = { unit: ramp.unit, along, lateral, score };
    }
    return best;
  }

  applyStairLaneAssist(delta, horizontalMove) {
    if (!this.stairRamps?.length || horizontalMove.lengthSq() < 1e-6) return;
    let best = null;
    const player = this.playerCollider.start;
    for (const ramp of this.stairRamps) {
      const main = ramp.segments[0];
      const offset = new Vector3(player.x - main.start.x, 0, player.z - main.start.z);
      const along = offset.dot(main.horizontalDirection);
      const lateral = offset.addScaledVector(main.horizontalDirection, -along).dot(main.side);
      if (along < -ramp.approachBehind || along > main.horizontalLength + 1.2) continue;
      if (Math.abs(lateral) > ramp.approachSide) continue;
      // Assist only while the player is actually moving toward/up the stairs.
      if (horizontalMove.dot(main.horizontalDirection) <= 0.02) continue;
      const score = Math.abs(lateral) + Math.max(0, -along) * 0.12;
      if (!best || score < best.score) best = { ramp, main, lateral, score };
    }
    if (!best) return;

    const { ramp, main, lateral } = best;
    const deadZone = 0.12;
    if (Math.abs(lateral) <= deadZone) return;
    // The previous 0.95 m capture radius could not help a player 2.3 m off the
    // stair centerline (as shown in the user's screenshot). This wider approach
    // funnel gradually centers the player before they reach the first tread.
    const correctionRate = Math.abs(lateral) > 1.25 ? 3.0 : 2.0;
    const correction = Math.min(Math.abs(lateral) - deadZone, delta * correctionRate);
    if (correction <= 0) return;
    this.playerCollider.translate(main.side.clone().multiplyScalar(-Math.sign(lateral) * correction));
  }

  tryStepUp(wasOnFloor, horizontalDistance) {
    if (!wasOnFloor || horizontalDistance < 0.0001) return false;
    const hit = this.collision.octree.capsuleIntersect(this.playerCollider);
    if (!hit || hit.normal.y > 0.45) return false;

    const beforeStart = this.playerCollider.start.clone();
    const beforeEnd = this.playerCollider.end.clone();
    this.playerCollider.translate(UP.clone().multiplyScalar(this.options.stepHeight));
    const raisedHit = this.collision.octree.capsuleIntersect(this.playerCollider);
    if (raisedHit && raisedHit.normal.y < 0.45) {
      this.playerCollider.start.copy(beforeStart);
      this.playerCollider.end.copy(beforeEnd);
      return false;
    }

    // The player has cleared a low step (the Rumah Tambi stair risers are about 0.22 m).
    // Gravity settles the capsule onto the next tread on the following frame.
    this.isOnFloor = false;
    return true;
  }

  resolvePlayerCollision() {
    this.isOnFloor = false;
    // A few passes resolve simultaneous contact with a wall and a floor more reliably.
    for (let pass = 0; pass < 3; pass += 1) {
      const result = this.collision.octree.capsuleIntersect(this.playerCollider);
      if (!result) break;
      if (result.normal.y > 0.55) {
        this.isOnFloor = true;
        if (this.velocity.y < 0) this.velocity.y = 0;
      } else {
        this.velocity.addScaledVector(result.normal, -result.normal.dot(this.velocity));
      }
      this.playerCollider.translate(result.normal.multiplyScalar(result.depth));
    }
  }

  isEffectivelyVisible(object) {
    let current = object;
    while (current) {
      if (!current.visible) return false;
      current = current.parent;
    }
    return true;
  }

  updateFocus(delta) {
    this.focusTimer += delta;
    if (this.focusTimer < this.options.focusInterval) return;
    this.focusTimer = 0;

    this.camera.getWorldDirection(this.forward);
    this.raycaster.set(this.camera.position, this.forward);
    this.modelRoot.updateWorldMatrix(true, true);
    const candidates = [];
    const origin = this.camera.position;
    const maxDistance = this.options.maxFocusDistance;

    // Broad-phase ray/sphere checks keep focus responsive with thousands of
    // metadata-bearing scene meshes; exact triangle raycasts run only on nearby hits.
    for (const record of this.focusRecords) {
      const object = record.object;
      if (!this.isEffectivelyVisible(object)) continue;
      record.worldSphere.copy(record.localSphere).applyMatrix4(object.matrixWorld);
      const toCenter = record.worldSphere.center.sub(origin);
      const along = toCenter.dot(this.forward);
      const radius = record.worldSphere.radius;
      if (along + radius < 0 || along - radius > maxDistance) continue;
      const perpendicularSq = Math.max(0, toCenter.lengthSq() - along * along);
      if (perpendicularSq <= radius * radius) candidates.push(object);
    }

    let selected = null;
    let selectedHit = null;
    if (candidates.length) {
      const intersections = this.raycaster.intersectObjects(candidates, false);
      for (const hit of intersections) {
        if (hit.distance > maxDistance) break;
        const candidate = findInformationObject(hit.object);
        if (candidate) {
          selected = candidate;
          selectedHit = hit;
          break;
        }
      }
    }
    this.setFocusedObject(selected, selectedHit);
  }

  setFocusedObject(object, hit, force = false) {
    const changed = this.focusedObject !== object;
    this.focusedObject = object;
    this.focusedHit = hit;
    const info = object ? this.resolveObjectInfo(object) : null;
    const door = object
      ? (this.findDoorForObject(object) ?? this.findDoorForFocusedHit(object, hit, info))
      : null;
    this.focusedDoor = door;
    this.updateFocusCard(object, info, door);
    if (!changed && !force) return;
    this.onFocusChange(object, info, hit, door ? {
      isDoor: true, doorId: door.id, doorOpen: door.isOpen,
    } : null);
  }

  update(deltaSeconds) {
    if (this.isDisposed || !this.pointerControls.isLocked) return;
    const delta = Math.min(Math.max(deltaSeconds, 0), 0.05);
    const forwardInput = Number(this.keys.has('KeyW')) - Number(this.keys.has('KeyS'));
    const rightInput = Number(this.keys.has('KeyD')) - Number(this.keys.has('KeyA'));

    this.camera.getWorldDirection(this.forward);
    this.forward.y = 0;
    if (this.forward.lengthSq() > 0) this.forward.normalize();
    this.right.crossVectors(this.forward, UP).normalize();
    this.desiredMove.set(0, 0, 0)
      .addScaledVector(this.forward, forwardInput)
      .addScaledVector(this.right, rightInput);
    if (this.desiredMove.lengthSq() > 1) this.desiredMove.normalize();

    const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const speed = sprinting ? this.options.sprintSpeed : this.options.moveSpeed;
    const acceleration = Math.min(1, delta * 14);
    const targetX = this.desiredMove.x * speed;
    const targetZ = this.desiredMove.z * speed;
    this.velocity.x += (targetX - this.velocity.x) * acceleration;
    this.velocity.z += (targetZ - this.velocity.z) * acceleration;

    if (this.isOnFloor) {
      if (this.jumpRequested) this.velocity.y = this.options.jumpSpeed;
      else if (this.velocity.y < 0) this.velocity.y = 0;
    } else {
      this.velocity.y -= this.options.gravity * delta;
    }
    this.jumpRequested = false;

    const wasOnFloor = this.isOnFloor;
    const horizontalMove = new Vector3(this.velocity.x * delta, 0, this.velocity.z * delta);
    this.applyStairLaneAssist(delta, horizontalMove);
    this.playerCollider.translate(horizontalMove);

    // Acquire the continuous deck plane before deciding whether to use stair
    // support. This prevents the ramp connector from competing with the interior.
    const deckSupportBeforeCollision = this.snapPlayerToDeckFloor({ maxDrop: 0.62, maxRaise: 0.16 });
    const onHouseDeckBeforeCollision = deckSupportBeforeCollision || this.isInsideHouseDeck(this.playerCollider.start);
    const rampSupportBeforeCollision = onHouseDeckBeforeCollision
      ? false
      : this.snapPlayerToStairRamp({ maxRaise: 2.85 });
    if (!deckSupportBeforeCollision && !rampSupportBeforeCollision && !onHouseDeckBeforeCollision) {
      this.tryStepUp(wasOnFloor, horizontalMove.length());
    }

    this.playerCollider.translate(new Vector3(0, this.velocity.y * delta, 0));
    this.resolvePlayerCollision();

    // The Octree collision pass resets isOnFloor. Re-assert the deck support
    // analytically after it, so a visually valid interior position never falls
    // through merely because individual deck-board triangles are separated.
    const deckSupportAfterCollision = this.snapPlayerToDeckFloor({ maxDrop: 0.62, maxRaise: 0.16 });
    const onHouseDeckAfterCollision = deckSupportAfterCollision || this.isInsideHouseDeck(this.playerCollider.start);
    const supportedByStairRamp = onHouseDeckAfterCollision
      ? false
      : this.snapPlayerToStairRamp({ maxRaise: 2.85 });
    // Keep the capsule supported by real Blender ground/path/deck meshes.
    if (!deckSupportAfterCollision && !supportedByStairRamp && (!this.isOnFloor || this.velocity.y <= 0.05)) {
      this.snapPlayerToWalkableSurface({ maxDrop: 0.62, allowStepUp: !onHouseDeckAfterCollision });
    }
    // Independent ground catch is for the yard only; it must not replace an
    // interior deck surface when the user walks near the back/door threshold.
    if (!this.isOnFloor && !onHouseDeckAfterCollision) this.applyFallbackGroundSupport({ tolerance: 0.075 });
    this.resolveClosedDoorCollisions();
    this.updateDoors(delta);

    this.camera.position.copy(this.playerCollider.end).addScaledVector(UP, this.options.playerRadius);
    if (this.camera.position.y < this.modelBounds.min.y - 3) {
      console.warn('[RumahTambi FPS] Pemain keluar dari area pijakan; posisi dikembalikan ke spawn.');
      this.resetPlayerToSpawn();
      this.isOnFloor = this.snapPlayerToWalkableSurface({ maxDrop: 0.85, allowStepUp: true });
      if (!this.isOnFloor) this.applyFallbackGroundSupport({ tolerance: 0.075 });
    }
    this.debugTimer += delta;
    if (this.debugTimer >= 0.2) {
      this.debugTimer = 0;
      this.updateDebugHud();
    }
    this.updateFocus(delta);
  }

  dispose() {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.pointerControls.unlock();
    this.pointerControls.removeEventListener('lock', this.handleLock);
    this.pointerControls.removeEventListener('unlock', this.handleUnlock);
    window.removeEventListener('keydown', this.handleKeyDown, true);
    window.removeEventListener('keyup', this.handleKeyUp, true);
    document.removeEventListener('pointerlockerror', this.handlePointerLockError);
    this.walkButton?.removeEventListener('click', this.handleButtonClick);
    this.crosshair.remove();
    this.statusHint.remove();
    this.debugHud?.remove();
    this.focusCard?.root.remove();
    this.pointerControls.dispose?.();
  }
}

export function createRumahTambiFPS(options) {
  return new RumahTambiFPS(options);
}

export default createRumahTambiFPS;
