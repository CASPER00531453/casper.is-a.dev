import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { SIMPLEX, QUAD_VERT } from "./glsl.js";

/* Laboratuvar: her kart kendi 3D sahnesine sahip.
   Hepsi tek WebGL bağlamında, scissor ile kartın olduğu yere çiziliyor. */

const persp = (fov = 35, z = 5) => {
  const c = new THREE.PerspectiveCamera(fov, 0.8, 0.1, 100);
  c.position.set(0, 0, z);
  return c;
};

/* ---------- 01 Sıvı krom ---------- */
function chrome() {
  const scene = new THREE.Scene();
  const camera = persp(35, 5.2);
  const u = { uTime: { value: 0 }, uHover: { value: 0 }, uPointer: { value: new THREE.Vector2() } };
  // köşeler birleştirildi: 250 binden yaklaşık 20 bine
  const ico = new THREE.IcosahedronGeometry(1, 44);
  ico.deleteAttribute("uv"); ico.deleteAttribute("normal");
  const ball = mergeVertices(ico, 1e-4);
  ball.setAttribute("normal", ball.attributes.position);
  const mesh = new THREE.Mesh(ball, new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: /* glsl */ `
      uniform float uTime, uHover; uniform vec2 uPointer;
      varying vec3 vPos; varying vec3 vView;
      ${SIMPLEX}
      void main() {
        vec3 p = position;
        float n = snoise(normal * 1.05 + vec3(uTime * 0.22, uTime * 0.16, 0.0));
        float n2 = snoise(normal * 2.2 - uTime * 0.25) * 0.18;
        vec3 pw = vec3(uPointer * 1.2, 0.8);
        float poke = smoothstep(1.1, 0.0, distance(normal, normalize(pw))) * uHover;
        p += normal * ((n + n2) * (0.2 + uHover * 0.1) + poke * 0.3);
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vPos = wp.xyz;
        vView = wp.xyz - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vPos; varying vec3 vView;
      // stüdyo ortamı: üstte softbox, ortada ufuk çizgisi, altta karanlık
      vec3 env(vec3 r) {
        float top = smoothstep(0.55, 0.95, r.y) * 1.4;
        float strip = smoothstep(0.08, 0.0, abs(r.y - 0.12)) * 0.9;
        float side = smoothstep(0.7, 1.0, abs(r.x)) * smoothstep(-0.2, 0.4, r.y) * 0.8;
        float floorGlow = smoothstep(-0.2, -0.9, r.y) * 0.12;
        float base = 0.03 + 0.05 * (r.y * 0.5 + 0.5);
        return vec3(base + top + strip + side + floorGlow);
      }
      void main() {
        vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
        vec3 v = normalize(vView);
        if (dot(n, v) > 0.0) n = -n;
        vec3 r = reflect(v, n);
        float fres = pow(1.0 - max(dot(-v, n), 0.0), 3.0);
        vec3 col = env(r) * (0.75 + fres * 0.6);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  }));
  scene.add(mesh);
  return {
    scene, camera,
    update(t, s) {
      u.uTime.value = t; u.uHover.value = s.hover; u.uPointer.value.set(s.px, s.py);
      mesh.rotation.y = t * 0.15 + s.px * 0.6;
      mesh.rotation.x = -s.py * 0.4;
    },
  };
}

/* ---------- 02 Işın yürüyüşü: SDF hayalet ---------- */
function raymarch() {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const u = { uTime: { value: 0 }, uAspect: { value: 0.8 }, uPointer: { value: new THREE.Vector2() }, uHover: { value: 0 } };
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: QUAD_VERT,
    fragmentShader: /* glsl */ `
      uniform float uTime, uAspect, uHover; uniform vec2 uPointer;
      varying vec2 vUv;
      mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
      float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
      float ghost(vec3 p) {
        p.y -= 0.08 * sin(uTime * 1.3);
        float ang = atan(p.z, p.x);
        float hem = -0.75 + 0.1 * sin(ang * 6.0 + uTime * 2.6) + 0.04 * sin(ang * 11.0 - uTime * 3.1);
        float head = length(p - vec3(0.0, 0.25, 0.0)) - 0.62;
        float cyl = length(p.xz) - 0.62 - 0.05 * smoothstep(0.25, -0.7, p.y);
        float body = max(cyl, max(p.y - 0.25, hem - p.y));
        float d = smin(head, body, 0.08);
        // içi boş çarşaf
        float inner = max(length(p.xz) - 0.56, max(p.y - 0.2, hem - 0.2 - p.y));
        inner = min(inner, length(p - vec3(0.0, 0.25, 0.0)) - 0.56);
        d = max(d, -inner);
        // gözler
        vec3 e = p - vec3(0.0, 0.33, 0.58); e.x = abs(e.x) - 0.2;
        d = max(d, -(length(e * vec3(1.0, 0.62, 1.0)) - 0.085));
        return d;
      }
      float map(vec3 p) {
        float fl0 = p.y + 1.1;
        float far = length(p - vec3(0.0, -0.1, 0.0)) - 1.25; // hayaletten uzaktayken ucuz sınır
        if (far > 0.25) return min(far, fl0);
        p.xz *= rot(uTime * 0.35 + uPointer.x * 1.2);
        p.yz *= rot(-uPointer.y * 0.4);
        float g = ghost(p);
        return min(g, fl0);
      }
      vec3 calcN(vec3 p) {
        vec2 e = vec2(0.002, 0.0);
        return normalize(vec3(map(p + e.xyy) - map(p - e.xyy), map(p + e.yxy) - map(p - e.yxy), map(p + e.yyx) - map(p - e.yyx)));
      }
      float shadow(vec3 ro, vec3 rd) {
        float res = 1.0, t = 0.02;
        for (int i = 0; i < 14; i++) {
          float h = map(ro + rd * t);
          res = min(res, 10.0 * h / t);
          t += clamp(h, 0.05, 0.3);
          if (res < 0.01 || t > 4.0) break;
        }
        return clamp(res, 0.0, 1.0);
      }
      void main() {
        vec2 uv = (vUv - 0.5) * vec2(uAspect, 1.0) * 2.0;
        vec3 ro = vec3(0.0, 0.15, 3.3);
        vec3 rd = normalize(vec3(uv, -2.1));
        float t = 0.0; bool hit = false;
        for (int i = 0; i < 60; i++) {
          float d = map(ro + rd * t);
          if (d < 0.002 * (1.0 + t * 0.3)) { hit = true; break; }
          t += d * 0.9;
          if (t > 8.0) break;
        }
        vec3 col = vec3(0.0);
        if (hit) {
          vec3 p = ro + rd * t;
          vec3 n = calcN(p);
          vec3 l = normalize(vec3(-0.6, 0.9, 0.7));
          float dif = max(dot(n, l), 0.0) * shadow(p + n * 0.01, l);
          float rim = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);
          float floorHit = step(p.y, -1.09);
          vec3 ghostCol = vec3(0.06) + vec3(0.95) * dif + vec3(0.5) * rim;
          vec3 floorCol = vec3(0.05) + vec3(0.55) * dif * exp(-length(p.xz) * 0.8);
          col = mix(ghostCol, floorCol, floorHit);
          col *= exp(-t * 0.12);
        }
        col += vec3(0.04) * (1.0 - length(uv) * 0.5);
        col = pow(col, vec3(0.9));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  }));
  quad.frustumCulled = false;
  scene.add(quad);
  return {
    scene, camera, fixedCamera: true,
    update(t, s, aspect) {
      u.uTime.value = t; u.uAspect.value = aspect; u.uHover.value = s.hover;
      u.uPointer.value.lerp(new THREE.Vector2(s.px, s.py), 0.1);
    },
  };
}

/* ---------- 03 Çarşaf ---------- */
function cloth() {
  const scene = new THREE.Scene();
  const camera = persp(35, 5.4);
  camera.position.set(0.6, 0.2, 5.2);
  camera.lookAt(0, 0, 0);
  const u = { uTime: { value: 0 }, uPointer: { value: new THREE.Vector2() }, uHover: { value: 0 } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 3, 60, 80), new THREE.ShaderMaterial({
    uniforms: u,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime, uHover; uniform vec2 uPointer;
      varying vec3 vPos; varying vec2 vUv;
      ${SIMPLEX}
      void main() {
        vUv = uv;
        vec3 p = position;
        float hang = 1.0 - uv.y; // üst kenar sabit
        float w = sin(p.x * 2.6 + uTime * 1.9) * 0.16 + sin(p.y * 3.4 - uTime * 1.4) * 0.12;
        w += snoise(vec3(p.xy * 0.9, uTime * 0.35)) * 0.25;
        float bulge = exp(-pow(distance(p.xy, uPointer * vec2(1.15, 1.5)), 2.0) * 3.0) * uHover * 0.6;
        p.z += (w * hang + bulge) ;
        p.x += sin(p.y * 2.0 + uTime) * 0.08 * hang;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vPos; varying vec2 vUv;
      void main() {
        vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
        vec3 v = normalize(cameraPosition - vPos);
        if (dot(n, v) < 0.0) n = -n;
        vec3 l = normalize(vec3(-0.5, 0.8, 0.9));
        float dif = max(dot(n, l), 0.0);
        float spec = pow(max(dot(reflect(-l, n), v), 0.0), 24.0) * 0.4;
        float sheen = pow(1.0 - max(dot(n, v), 0.0), 2.0) * 0.25;
        float fold = 0.25 + 0.75 * dif;
        // ince kumaş dokusu
        float weave = 0.96 + 0.04 * sin(vUv.x * 900.0) * sin(vUv.y * 900.0);
        vec3 col = vec3(fold * weave + spec + sheen) * 0.92;
        float edge = smoothstep(0.0, 0.03, vUv.x) * smoothstep(1.0, 0.97, vUv.x) * smoothstep(0.0, 0.03, vUv.y);
        gl_FragColor = vec4(col * edge, 1.0);
      }
    `,
  }));
  scene.add(mesh);
  return {
    scene, camera,
    update(t, s) { u.uTime.value = t; u.uHover.value = s.hover; u.uPointer.value.lerp(new THREE.Vector2(s.px, s.py), 0.15); mesh.rotation.y = -0.25 + s.px * 0.2; },
  };
}

/* ---------- 04 Hayalet cam ---------- */
function glass() {
  const scene = new THREE.Scene();
  const camera = persp(35, 5);
  const u = { uTime: { value: 0 }, uHover: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        vP = position;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uHover;
      varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main() {
        float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        float rim = pow(f, 2.6);
        float scan = smoothstep(0.92, 1.0, sin(vP.y * 40.0 - uTime * 3.0)) * 0.25 * (0.4 + uHover);
        float c = rim * (0.9 + uHover * 0.6) + scan * f;
        gl_FragColor = vec4(vec3(c), c);
      }
    `,
  });
  const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.72, 0.26, 200, 24, 2, 5), mat);
  scene.add(knot);
  const inner = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 3), mat);
  scene.add(inner);
  return {
    scene, camera,
    update(t, s) {
      u.uTime.value = t; u.uHover.value = s.hover;
      knot.rotation.set(t * 0.21 + s.py * 0.5, t * 0.3 + s.px * 0.8, 0);
      inner.rotation.set(-t * 0.5, t * 0.4, 0);
      inner.scale.setScalar(1 + Math.sin(t * 2) * 0.08);
    },
  };
}

/* ---------- 05 Girdap ---------- */
function vortex() {
  const scene = new THREE.Scene();
  const camera = persp(40, 5);
  camera.position.set(0, 3.6, 2.4);
  camera.lookAt(0, -0.2, 0);
  const N = 12000;
  const pos = new Float32Array(N * 3), rnd = new Float32Array(N);
  for (let i = 0; i < N; i++) { rnd[i] = Math.random(); pos[i * 3] = Math.random(); pos[i * 3 + 1] = Math.random(); pos[i * 3 + 2] = Math.random(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aRand", new THREE.BufferAttribute(rnd, 1));
  const u = { uTime: { value: 0 }, uHover: { value: 0 }, uPR: { value: 1 } };
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aRand;
      uniform float uTime, uHover, uPR;
      varying float vA;
      void main() {
        float speed = 0.06 + aRand * 0.05;
        float life = fract(position.x + uTime * speed * (1.0 + uHover * 1.5));
        float r = mix(2.4, 0.05, pow(life, 0.7));
        float ang = position.y * 6.2831 + uTime * (0.25 + 1.2 / (r + 0.25)) * (1.0 + uHover);
        float y = (position.z - 0.5) * 0.25 * r - pow(1.0 - r / 2.4, 4.0) * 1.6;
        vec3 p = vec3(cos(ang) * r, y, sin(ang) * r);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (1.0 + aRand * 1.6) * uPR * (4.0 / -mv.z);
        vA = smoothstep(0.0, 0.15, life) * smoothstep(1.0, 0.85, life) * (0.35 + aRand * 0.65);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = dot(c, c);
        if (d > 0.25) discard;
        gl_FragColor = vec4(vec3(1.0), exp(-d * 14.0) * vA);
      }
    `,
  }));
  pts.frustumCulled = false;
  scene.add(pts);
  return {
    scene, camera,
    update(t, s, aspect, pr) { u.uTime.value = t; u.uHover.value += (s.hover - u.uHover.value) * 0.05; u.uPR.value = pr; pts.rotation.z = s.px * 0.2; },
  };
}

/* ---------- Orion ailesi: ortak holografik malzeme ---------- */
// rol 0: açık gövde · 1: koyu parça · 2: parlayan yazı/lens
function holoMat(u, role) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: u.uTime, uHover: u.uHover, uRole: { value: role } },
    vertexShader: /* glsl */ `
      varying vec3 vPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uHover, uRole;
      varying vec3 vPos;
      void main() {
        vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
        vec3 v = normalize(cameraPosition - vPos);
        if (dot(n, v) < 0.0) n = -n;
        float dif = max(dot(n, normalize(vec3(-0.5, 0.8, 0.7))), 0.0);
        float rim = pow(1.0 - max(dot(n, v), 0.0), 2.2);
        float y = vPos.y;
        // yukarıdan aşağı geçen tarama çizgisi
        float scanY = 1.15 - fract(uTime * (0.22 + uHover * 0.25)) * 2.6;
        float band = smoothstep(0.05, 0.0, abs(y - scanY));
        float trail = smoothstep(0.0, 0.45, y - scanY) * smoothstep(0.6, 0.0, y - scanY) * 0.12;
        float lines = smoothstep(0.92, 1.0, sin(y * 140.0)) * 0.05;
        float c;
        if (uRole < 0.5)      c = 0.06 + dif * 0.6 + rim * 0.75 + lines;
        else if (uRole < 1.5) c = 0.015 + dif * 0.1 + rim * 0.3;
        else                  c = 1.4;
        c += band * (0.9 + uHover) + trail;
        gl_FragColor = vec4(vec3(c), 1.0);
      }
    `,
  });
}

/* ---------- OrionDuck: gerçek CAD modeli ---------- */
function duck() {
  const scene = new THREE.Scene();
  const camera = persp(30, 4.6);
  camera.position.set(0.4, 0.25, 4.6);
  camera.lookAt(0, -0.05, 0);
  const u = { uTime: { value: 0 }, uHover: { value: 0 } };
  const root = new THREE.Group();
  scene.add(root);
  new GLTFLoader().load("assets/orionduck.glb", (gltf) => {
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const name = (o.name || o.parent?.name || "").toLowerCase();
      o.material = holoMat(u, name.includes("text") ? 2 : name.includes("dark") ? 1 : 0);
    });
    root.add(gltf.scene);
  });
  return {
    scene, camera,
    update(t, s) {
      u.uTime.value = t; u.uHover.value = s.hover;
      root.rotation.y = -0.6 + t * 0.35 + s.px * 1.2;
      root.rotation.x = -s.py * 0.25;
      root.position.y = Math.sin(t * 1.3) * 0.04;
    },
  };
}

/* ---------- OrionGlasses: baskı setine göre kodla modellenmiş gözlük ---------- */
function glasses() {
  const scene = new THREE.Scene();
  const camera = persp(30, 5);
  camera.position.set(2.9, 1.5, 4.4);
  camera.lookAt(0, -0.05, -0.55);
  const u = { uTime: { value: 0 }, uHover: { value: 0 } };
  const shellM = holoMat(u, 0), darkM = holoMat(u, 1), glowM = holoMat(u, 2);

  const rr = (path, x, y, w, h, r) => { // yuvarlak köşeli dikdörtgen
    path.moveTo(x + r, y);
    path.lineTo(x + w - r, y); path.quadraticCurveTo(x + w, y, x + w, y + r);
    path.lineTo(x + w, y + h - r); path.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    path.lineTo(x + r, y + h); path.quadraticCurveTo(x, y + h, x, y + h - r);
    path.lineTo(x, y + r); path.quadraticCurveTo(x, y, x + r, y);
    return path;
  };
  // çerçeve: dış hat + burun köprüsü, iki lens boşluğu
  const W = 1.04, H = 0.56;
  const outer = new THREE.Shape();
  outer.moveTo(-W, H * 0.5);
  outer.lineTo(W, H * 0.5);
  outer.quadraticCurveTo(W + 0.04, H * 0.5, W + 0.04, H * 0.3);
  outer.lineTo(W + 0.02, -H * 0.15);
  outer.quadraticCurveTo(W - 0.02, -H * 0.55, W - 0.3, -H * 0.55);
  outer.lineTo(0.3, -H * 0.55);
  outer.quadraticCurveTo(0.14, -H * 0.55, 0.1, -H * 0.12);
  outer.quadraticCurveTo(0, H * 0.02, -0.1, -H * 0.12);
  outer.quadraticCurveTo(-0.14, -H * 0.55, -0.3, -H * 0.55);
  outer.lineTo(-W + 0.3, -H * 0.55);
  outer.quadraticCurveTo(-W + 0.02, -H * 0.55, -W - 0.02, -H * 0.15);
  outer.lineTo(-W - 0.04, H * 0.3);
  outer.quadraticCurveTo(-W - 0.04, H * 0.5, -W, H * 0.5);
  outer.holes.push(rr(new THREE.Path(), 0.17, -0.2, 0.8, 0.4, 0.14));
  outer.holes.push(rr(new THREE.Path(), -0.97, -0.2, 0.8, 0.4, 0.14));
  const frameGeo = new THREE.ExtrudeGeometry(outer, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 18 });
  const frame = new THREE.Mesh(frameGeo, shellM);
  frame.position.z = -0.035;

  const root = new THREE.Group();
  root.add(frame);
  const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);

  [-1, 1].forEach((side) => {
    const x = side * (W + 0.03);
    const hinge = box(0.08, 0.16, 0.1, darkM); hinge.position.set(x, 0.12, -0.07); root.add(hinge);
    const arm = box(0.05, 0.09, 1.7, shellM); arm.position.set(x, 0.12, -0.95); root.add(arm);
    const tip = box(0.045, 0.07, 0.42, shellM); tip.position.set(x, -0.02, -1.92); tip.rotation.x = -0.6; root.add(tip);
    // bir kolda kamera kutusu, diğerinde pil kutusu
    const pod = box(0.17, 0.2, 0.5, side > 0 ? darkM : shellM);
    pod.position.set(x + side * 0.1, 0.11, -0.38); root.add(pod);
    if (side > 0) {
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 24), glowM);
      lens.rotation.x = Math.PI / 2; lens.position.set(x + 0.1, 0.13, -0.12); root.add(lens);
    } else {
      for (let k = 0; k < 3; k++) { const g = box(0.005, 0.12, 0.012, glowM); g.position.set(x - 0.185, 0.11, -0.5 + k * 0.08); root.add(g); }
    }
  });
  root.position.z = 0.45;
  root.scale.setScalar(0.85);
  scene.add(root);

  return {
    scene, camera,
    update(t, s) {
      u.uTime.value = t; u.uHover.value = s.hover;
      root.rotation.y = Math.sin(t * 0.4) * 0.6 + s.px * 1.1;
      root.rotation.x = -0.05 - s.py * 0.3;
      root.position.y = Math.sin(t * 1.2) * 0.03;
    },
  };
}

const FACTORY = { chrome, raymarch, cloth, glass, vortex, duck, glasses };

export function createLab(renderer) {
  const exps = [...document.querySelectorAll("[data-exp]")].map((el) => {
    const type = el.dataset.exp;
    const inst = FACTORY[type]();
    const view = el.querySelector("[data-view]");
    const s = { hover: 0, hoverT: 0, px: 0, py: 0, tx: 0, ty: 0 };
    view.addEventListener("pointerenter", () => (s.hoverT = 1));
    view.addEventListener("pointerleave", () => { s.hoverT = 0; s.tx = 0; s.ty = 0; });
    view.addEventListener("pointermove", (e) => {
      const r = view.getBoundingClientRect();
      s.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
      s.ty = -(((e.clientY - r.top) / r.height) * 2 - 1);
    });
    return { el, view, inst, s };
  });

  let anyVisible = false;
  let low = null;
  const copyMat = new THREE.ShaderMaterial({
    uniforms: { uTex: { value: null } }, depthTest: false, depthWrite: false, vertexShader: QUAD_VERT,
    fragmentShader: `uniform sampler2D uTex; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(uTex, vUv).rgb, 1.0); }`,
  });
  const copyScene = new THREE.Scene(), copyCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const copyQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copyMat);
  copyQuad.frustumCulled = false;
  copyScene.add(copyQuad);
  return {
    render(t, dt) {
      anyVisible = false;
      const H = innerHeight;
      const pr = renderer.getPixelRatio();
      renderer.setScissorTest(true);
      renderer.autoClear = false;
      for (const e of exps) {
        const r = e.view.getBoundingClientRect();
        if (r.bottom < 0 || r.top > H || r.right < 0 || r.left > innerWidth) continue;
        anyVisible = true;
        const s = e.s;
        s.hover += (s.hoverT - s.hover) * Math.min(1, dt * 5);
        s.px += (s.tx - s.px) * Math.min(1, dt * 6);
        s.py += (s.ty - s.py) * Math.min(1, dt * 6);
        const aspect = r.width / r.height;
        if (!e.inst.fixedCamera) { e.inst.camera.aspect = aspect; e.inst.camera.updateProjectionMatrix(); }
        e.inst.update(t, s, aspect, pr);
        const y = H - r.bottom;
        let drawScene = e.inst.scene, drawCam = e.inst.camera;
        if (e.inst.fixedCamera) {
          const w = Math.max(2, Math.round(r.width * 0.6)), h = Math.max(2, Math.round(r.height * 0.6));
          if (!low) low = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
          if (low.width !== w || low.height !== h) low.setSize(w, h);
          renderer.setScissorTest(false);
          renderer.setRenderTarget(low);
          renderer.render(drawScene, drawCam);
          renderer.setRenderTarget(null);
          renderer.setScissorTest(true);
          copyMat.uniforms.uTex.value = low.texture;
          drawScene = copyScene; drawCam = copyCam;
        }
        renderer.setViewport(r.left, y, r.width, r.height);
        renderer.setScissor(r.left, y, r.width, r.height);
        renderer.setClearColor(0x000000, 1);
        renderer.clear();
        renderer.render(drawScene, drawCam);
      }
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, innerWidth, innerHeight);
      renderer.autoClear = true;
    },
    visible: () => anyVisible,
  };
}
