import * as T from 'three';
// Few draw calls: all closed surfaces share one shader. Colour, roughness, metal, coat, glow and the number of the picture (texture) are stored per vertex.
// Moving things become one skinned mesh (one bone per moving group), still things one mesh. Shadows are drawn from merged copies that carry positions only.
const NT = 10, SLOT = { value: Array.from({ length: NT }, () => null) }, IMG = [];
const slotOf = t => { let i = IMG.indexOf(t.image); if (i < 0) { i = IMG.push(t.image) - 1; if (i >= NT) throw Error('too many textures'); const c = t.clone(); c.colorSpace = T.SRGBColorSpace; c.repeat.set(1, 1); c.needsUpdate = true; SLOT.value[i] = c; } return i; };
const WET = { value: null };
function vary(side = T.BackSide) {
  const m = new T.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: .12, side: T.DoubleSide, shadowSide: side });
  m.onBeforeCompile = s => {
    s.uniforms.pics = SLOT; s.uniforms.wet = WET;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 pbr,glow;attribute vec4 lay;varying vec3 vPbr,vGlow;varying vec2 vU;varying vec4 vLay;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPbr=pbr;vGlow=glow;vU=uv;vLay=lay;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D pics[${NT}];uniform sampler2D wet;varying vec3 vPbr,vGlow;varying vec2 vU;varying vec4 vLay;
vec4 pic(int k,vec2 u,vec2 a,vec2 b){${Array.from({ length: NT }, (_, i) => `if(k==${i})return textureGrad(pics[${i}],u,a,b);`).join('')}return vec4(1.);}
float hgt(int k,vec2 u,vec2 a,vec2 b){float c=pic(k,u,a,b).x;return (c<=.0031308?c*12.92:1.055*pow(c,.41666)-.055)*vLay.y;}
vec3 bumped(vec3 P,vec3 N,vec2 H,float f){vec3 x=normalize(dFdx(P)),y=normalize(dFdy(P)),r1=cross(y,N),r2=cross(N,x);float d=dot(x,r1)*f;vec3 g=sign(d)*(H.x*r1+H.y*r2);return normalize(abs(d)*N-g);}`)
      .replace('#include <map_fragment>', 'int pk=int(floor(vLay.x+.5));vec2 pa=dFdx(vU),pb=dFdy(vU);if(pk>=0)diffuseColor*=pic(pk,vU,pa,pb);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vPbr.x;if(vLay.w>.5)roughnessFactor*=textureGrad(wet,vU*vec2(.5,1.),pa*vec2(.5,1.),pb*vec2(.5,1.)).g;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vPbr.y;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(vLay.y>0.){float h0=hgt(pk,vU,pa,pb);normal=bumped(-vViewPosition,normal,vec2(hgt(pk,vU+pa,pa,pb)-h0,hgt(pk,vU+pb,pa,pb)-h0),faceDirection);}')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vGlow;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=vPbr.z;material.clearcoatRoughness=min(max(vLay.z,.0525)+geometryRoughness,1.);');
  }; m.customProgramCacheKey = () => 'vary2'; return m;
}
// still and skinned meshes need their own copy: a shared one is looked up again at every switch
const VS = vary(), VB = vary(), SD = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }), SS = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }), VD = vary(T.DoubleSide); // VD: same program, only for shadows of thin things
const plain = m => !m.transparent && !m.userData.own && (m.isMeshStandardMaterial || m.isMeshBasicMaterial);
const col = new T.Color(), glo = new T.Color();
function look(w) { // the numbers one old material becomes
  const basic = w.isMeshBasicMaterial, d = basic ? 0 : 1, e = basic ? glo.copy(w.color) : glo.copy(w.emissive || col.set(0)).multiplyScalar(w.emissiveIntensity ?? 0), t = w.map; if (w.roughnessMap) { WET.value = w.roughnessMap.clone(); WET.value.repeat.set(1, 1); WET.value.needsUpdate = true; }
  return { c: [w.color.r * d, w.color.g * d, w.color.b * d], x: [w.roughness ?? 1, w.metalness ?? 0, w.clearcoat ?? 0], e: [e.r, e.g, e.b], l: [t ? slotOf(t) : -1, w.bumpMap ? w.bumpScale : 0, w.clearcoatRoughness ?? 0, w.roughnessMap ? 1 : 0], r: t ? t.repeat : { x: 1, y: 1 } };
}
export function dress(o) { // one mesh of its own (it changes shape, or is hidden for films) gets the common shader
  const two = o.material.side === T.DoubleSide, k = look(o.material), n = o.geometry.attributes.position.count, A = (name, v) => { const a = new Float32Array(n * v.length); for (let i = 0; i < a.length; i++) a[i] = v[i % v.length]; o.geometry.setAttribute(name, new T.BufferAttribute(a, v.length)); }; A('color', k.c); A('pbr', k.x); A('glow', k.e); A('lay', k.l);
  const u = o.geometry.attributes.uv; for (let i = 0; i < n; i++) u.setXY(i, u.getX(i) * k.r.x, u.getY(i) * k.r.y); o.material = two ? VD : VS; return o; // a sheet casts from both sides
}
// every mesh under root: its nearest moving group and its place in that group. A moving mesh is its own bone.
export function collect(root, moving, skip = () => false, tag = () => null) {
  const L = []; root.traverse(o => {
    if (!o.isMesh || skip(o)) return; const M = new T.Matrix4(); let b = o; while (b !== root && !moving.has(b)) { b.updateMatrix(); M.premultiply(b.matrix); b = b.parent; }
    const at = []; if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { const m = new T.Matrix4(); o.getMatrixAt(i, m); at.push(m.premultiply(M)); } else at.push(M); L.push({ o, bone: b, at, tag: tag(o) });
  }); for (const { o, bone } of L) if (bone === o) o.layers.disableAll(); else o.removeFromParent(); return L;
}
// three.js asks layers.test once when it lists the picture and once for the shadow; a caster answers yes only the second time
export const casters = []; function caster(h) { let k = 0; h.castShadow = true; h.receiveShadow = false; h.layers.test = () => k++ > 0; h.userData.again = () => { k = 0; }; casters.push(h); return h; }
export function bake(list, root, { skin = false, shadow = T.BackSide } = {}) { // -> meshes. still ones belong in root, skinned ones in the scene
  const groups = new Map(), out = [], bones = [], skins = []; /* all skins of one body share one skeleton: one upload per picture */
  const put = (k, g, e) => { if (!groups.has(k)) groups.set(k, { ...g, l: [] }); groups.get(k).l.push(e); };
  for (const e of list) { const w = e.m ||= e.o.material, v = plain(w), sk = skin || e.bone !== root; put([v ? 'v' : w.uuid, sk].join(), { v, sk, m: w }, e); if (e.o.castShadow) put('cast' + sk, { cast: true, sk }, e); }
  const nm = new T.Matrix3(), done = new Map();
  for (const { v, sk, cast, m, l } of groups.values()) {
    let nv = 0, ni = 0; for (const { o, at } of l) { const g = o.geometry; nv += g.attributes.position.count * at.length; ni += (g.index ? g.index.count : g.attributes.position.count) * at.length; }
    const P = new Float32Array(nv * 3), N = !cast && new Float32Array(nv * 3), U = !cast && new Float32Array(nv * 2), Cc = v && new Float32Array(nv * 3), X = v && new Float32Array(nv * 3), E = v && new Float32Array(nv * 3), Y = v && new Float32Array(nv * 4), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), B = sk && new Uint16Array(nv * 4), Wt = sk && new Uint8Array(nv * 4); let a = 0, b = 0;
    for (const { o, at, bone, m: mat0 } of l) {
      const g = o.geometry, gp = g.attributes.position.array, gn = g.attributes.normal.array, gu = g.attributes.uv?.array, n = g.attributes.position.count, ix = g.index?.array; let bi = 0; if (sk) { bi = bones.indexOf(bone); if (bi < 0) bi = bones.push(bone) - 1; }
      let w = null; if (v) { w = done.get(mat0); if (!w) done.set(mat0, w = look(mat0)); }
      for (const M of at) {
        const z = M.elements; for (let i = 0, k = a * 3; i < n * 3; i += 3, k += 3) { const x = gp[i], y = gp[i + 1], q = gp[i + 2]; P[k] = z[0] * x + z[4] * y + z[8] * q + z[12]; P[k + 1] = z[1] * x + z[5] * y + z[9] * q + z[13]; P[k + 2] = z[2] * x + z[6] * y + z[10] * q + z[14]; }
        if (N) { nm.getNormalMatrix(M); const e = nm.elements; for (let i = 0, k = a * 3; i < n * 3; i += 3, k += 3) { const x = gn[i], y = gn[i + 1], q = gn[i + 2], p = e[0] * x + e[3] * y + e[6] * q, r = e[1] * x + e[4] * y + e[7] * q, s = e[2] * x + e[5] * y + e[8] * q, h = 1 / (Math.sqrt(p * p + r * r + s * s) || 1); N[k] = p * h; N[k + 1] = r * h; N[k + 2] = s * h; } }
        if (U && gu) { const rx = w ? w.r.x : 1, ry = w ? w.r.y : 1; for (let i = 0, k = a * 2; i < n * 2; i += 2, k += 2) { U[k] = gu[i] * rx; U[k + 1] = gu[i + 1] * ry; } }
        if (v) for (let i = 0, k = a * 3, j = a * 4; i < n; i++, k += 3, j += 4) { Cc[k] = w.c[0]; Cc[k + 1] = w.c[1]; Cc[k + 2] = w.c[2]; X[k] = w.x[0]; X[k + 1] = w.x[1]; X[k + 2] = w.x[2]; E[k] = w.e[0]; E[k + 1] = w.e[1]; E[k + 2] = w.e[2]; Y[j] = w.l[0]; Y[j + 1] = w.l[1]; Y[j + 2] = w.l[2]; Y[j + 3] = w.l[3]; }
        if (sk) for (let i = 0, j = a * 4; i < n; i++, j += 4) { B[j] = bi; Wt[j] = 255; }
        if (ix) for (let i = 0; i < ix.length; i++) I[b++] = ix[i] + a; else for (let i = 0; i < n; i++) I[b++] = i + a; a += n;
      }
    }
    const G = new T.BufferGeometry(), A = (n, x, s, z) => G.setAttribute(n, new T.BufferAttribute(x, s, z)); A('position', P, 3); if (!cast) { A('normal', N, 3); A('uv', U, 2); } if (v) { A('color', Cc, 3); A('pbr', X, 3); A('glow', E, 3); A('lay', Y, 4); } G.setIndex(new T.BufferAttribute(I, 1));
    const mat = cast ? sk && shadow === T.DoubleSide ? VD : sk ? VB : VS : v ? (sk ? VB : VS) : m; let h; if (sk) { A('skinIndex', B, 4); A('skinWeight', Wt, 4, true); h = new T.SkinnedMesh(G, mat); h.bindMode = T.DetachedBindMode; h.boundingSphere = new T.Sphere(); h.customDepthMaterial = SD; skins.push(h); } else { h = new T.Mesh(G, mat); h.customDepthMaterial = SS; }
    h.frustumCulled = false; h.receiveShadow = true; h.castShadow = false; h.matrixAutoUpdate = false; h.userData.skinned = sk; if (cast) caster(h); out.push(h);
  } for (const e of list) if (e.bone === e.o) e.o.material = VS; // a bone is never drawn: no shader of its own
  if (skins.length) { const S = new T.Skeleton(bones, bones.map(() => new T.Matrix4())); for (const h of skins) h.bind(S, new T.Matrix4()); } return out;
}
