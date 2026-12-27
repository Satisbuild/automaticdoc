/* =====================================================================
   GREJSRALLY - render/lod.js
   Instancing med Level of Detail og afstands-culling.

   Hver "art" (fx en træsort) har en detaljeret og en simpel geometri.
   Alle instanser ligger i to InstancedMesh'er (nær/fjern). Når kameraet
   har flyttet sig et stykke, fordeles instanserne igen efter afstand:
   tæt på -> detaljeret model, længere væk -> simpel model, uden for
   sigtafstanden -> tegnes slet ikke. Det giver få draw calls og få
   trekanter, også med tusindvis af træer.
   ===================================================================== */
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

export class LodField {
  constructor(group) {
    this.group = group;
    this.species = new Map();
    this.last = new THREE.Vector3(1e9, 0, 1e9);
    this.disposables = [];
  }

  /**
   * hi/lo: geometrier (lo kan være null = skjul langt væk).
   * opts: { near, far, shadow }
   */
  addSpecies(key, hi, lo, material, opts) {
    this.species.set(key, { hi, lo, material, opts, mats: [], cols: [], xs: [], zs: [], meshHi: null, meshLo: null });
    this.disposables.push(hi);
    if (lo) this.disposables.push(lo);
  }

  has(key) { return this.species.has(key); }

  /** Tilføjer en instans: position, rotation om y, skala (tal eller [x,y,z]), farve. */
  add(key, x, y, z, rotY, scale, color) {
    const sp = this.species.get(key);
    if (!sp) return;
    _q.setFromAxisAngle(_up, rotY);
    if (Array.isArray(scale)) _s.set(scale[0], scale[1], scale[2]); else _s.set(scale, scale, scale);
    _m.compose(_p.set(x, y, z), _q, _s);
    sp.mats.push(..._m.elements);
    sp.cols.push(color ? color.r : 1, color ? color.g : 1, color ? color.b : 1);
    sp.xs.push(x); sp.zs.push(z);
  }

  /** Opretter de instancede meshes. Kaldes når alle instanser er tilføjet. */
  finalize() {
    for (const sp of this.species.values()) {
      const n = sp.xs.length;
      sp.matArr = Float32Array.from(sp.mats);
      sp.colArr = Float32Array.from(sp.cols);
      sp.mats = sp.cols = null;
      if (!n) continue;
      const make = (geo, shadow) => {
        const m = new THREE.InstancedMesh(geo, sp.material, n);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
        m.instanceColor.setUsage(THREE.DynamicDrawUsage);
        m.count = 0;
        m.frustumCulled = false;
        m.castShadow = !!shadow;
        m.receiveShadow = false;
        this.group.add(m);
        return m;
      };
      sp.meshHi = make(sp.hi, sp.opts.shadow);
      sp.meshLo = sp.lo ? make(sp.lo, false) : null;
    }
  }

  /** Fordeler instanserne efter afstand til kameraet (kaldes hver frame - billig når intet er ændret). */
  update(camPos, force = false) {
    const dx = camPos.x - this.last.x, dz = camPos.z - this.last.z;
    if (!force && dx * dx + dz * dz < 18 * 18) return;
    this.last.copy(camPos);
    for (const sp of this.species.values()) {
      if (!sp.meshHi) continue;
      const near2 = sp.opts.near * sp.opts.near, far2 = sp.opts.far * sp.opts.far;
      const hm = sp.meshHi.instanceMatrix.array, hc = sp.meshHi.instanceColor.array;
      const lm = sp.meshLo ? sp.meshLo.instanceMatrix.array : null, lc = sp.meshLo ? sp.meshLo.instanceColor.array : null;
      let nh = 0, nl = 0;
      const n = sp.xs.length;
      for (let i = 0; i < n; i++) {
        const ex = sp.xs[i] - camPos.x, ez = sp.zs[i] - camPos.z;
        const d2 = ex * ex + ez * ez;
        if (d2 < near2) {
          hm.set(sp.matArr.subarray(i * 16, i * 16 + 16), nh * 16);
          hc.set(sp.colArr.subarray(i * 3, i * 3 + 3), nh * 3);
          nh++;
        } else if (lm && d2 < far2) {
          lm.set(sp.matArr.subarray(i * 16, i * 16 + 16), nl * 16);
          lc.set(sp.colArr.subarray(i * 3, i * 3 + 3), nl * 3);
          nl++;
        }
      }
      sp.meshHi.count = nh;
      sp.meshHi.instanceMatrix.needsUpdate = true;
      sp.meshHi.instanceColor.needsUpdate = true;
      if (sp.meshLo) {
        sp.meshLo.count = nl;
        sp.meshLo.instanceMatrix.needsUpdate = true;
        sp.meshLo.instanceColor.needsUpdate = true;
      }
    }
  }

  /** Antal instanser i alt (til statistik/test). */
  get total() {
    let t = 0;
    for (const sp of this.species.values()) t += sp.xs.length;
    return t;
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
    for (const sp of this.species.values()) {
      if (sp.meshHi) sp.meshHi.dispose();
      if (sp.meshLo) sp.meshLo.dispose();
    }
  }
}
