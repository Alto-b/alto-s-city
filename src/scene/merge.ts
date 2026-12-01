import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const defaultBefore = THREE.Object3D.prototype.onBeforeRender;

/** Meshes with the same look can share one draw call: this is the key that decides which ones. */
function signature(m: THREE.Material): string | null {
  if (!(m instanceof THREE.MeshLambertMaterial || m instanceof THREE.MeshBasicMaterial || m instanceof THREE.MeshPhongMaterial)) return null;
  const mat = m as THREE.MeshLambertMaterial & THREE.MeshBasicMaterial;
  const ph = m instanceof THREE.MeshPhongMaterial ? `${m.shininess}|${m.specular.getHex()}` : '';
  if (mat.transparent) return null; // keep glass and other blended surfaces separate so they sort correctly
  if (mat.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return mat.uuid; // custom shader: never share
  const em = (mat as THREE.MeshLambertMaterial).emissive;
  return [
    mat.type,
    mat.color.getHex(),
    em ? em.getHex() : 0,
    (mat as THREE.MeshLambertMaterial).emissiveIntensity ?? 1,
    mat.map ? mat.map.uuid : '-',
    mat.vertexColors ? 1 : 0,
    mat.side,
    mat.flatShading ? 1 : 0,
    ph,
  ].join('|');
}

function blocked(o: THREE.Object3D, root: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p && p !== root.parent; p = p.parent) if (p.userData.noMerge) return true;
  return false;
}

/**
 * Collapses a finished, static scene branch: every plain opaque Mesh under `root` is baked into `root`'s local space and
 * merged with the others that share a material look, so hundreds of small meshes become a handful of draw calls.
 * Skipped: instanced meshes, anything with `userData.noMerge` (or inside such a branch), meshes with their own
 * onBeforeRender (animated), transparent materials and multi-material meshes.
 */
export function mergeStaticMeshes(root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<string, { material: THREE.Material; meshes: THREE.Mesh[] }>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material)) return;
    if (m.onBeforeRender !== defaultBefore || blocked(m, root)) return;
    const key = signature(m.material);
    if (!key) return;
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = { material: m.material, meshes: [] }));
    b.meshes.push(m);
  });
  for (const { material, meshes } of buckets.values()) {
    if (meshes.length < 2) continue;
    const geos = meshes.map((m) => {
      const g = m.geometry.clone();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
      return g;
    });
    // Attributes must agree: unify indexed-ness, and keep only attributes every geometry has.
    const anyIndexed = geos.some((g) => g.index);
    const allIndexed = geos.every((g) => g.index);
    const prepared = anyIndexed && !allIndexed ? geos.map((g) => (g.index ? g.toNonIndexed() : g)) : geos;
    const names = Object.keys(prepared[0].attributes).filter((n) => prepared.every((g) => g.attributes[n]));
    for (const g of prepared) for (const n of Object.keys(g.attributes)) if (!names.includes(n)) g.deleteAttribute(n);
    const merged = mergeGeometries(prepared);
    if (!merged) continue;
    for (const m of meshes) m.removeFromParent();
    const out = new THREE.Mesh(merged, material);
    out.matrixAutoUpdate = false;
    root.add(out);
  }
  root.updateMatrixWorld(true);
}
