import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { SIMPLEX, CURL, QUAD_VERT } from "./glsl.js";

/* Duman hayalet + solucan deliği. Ana tuvalin arka planı. */
export function createSmoke(renderer, { mobile }) {
  const COUNT = mobile ? 12000 : 28000;
  const rnd = Math.random;
  const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) / 2;

  /* ---------- Şekiller ---------- */
  const ghost = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT;) {
    let x, y, z;
    if (rnd() < 0.4) {
      const t = rnd() * Math.PI * 2;
      y = rnd();
      const r = Math.sqrt(1 - y * y);
      x = r * Math.cos(t); z = r * Math.sin(t);
    } else {
      const t = rnd() * Math.PI * 2;
      const bottom = -1.55 + 0.18 * Math.sin(t * 5);
      y = bottom * Math.pow(rnd(), 0.8);
      x = Math.cos(t); z = Math.sin(t);
    }
    if (z > 0.5) {
      const ex = Math.abs(x) - 0.34, ey = y - 0.14;
      if ((ex * ex) / 0.03 + (ey * ey) / 0.06 < 1) continue;
    }
    const j = 1 + gauss() * 0.05;
    ghost[i * 3] = x * j; ghost[i * 3 + 1] = y + 0.28; ghost[i * 3 + 2] = z * j;
    i++;
  }
  const orb = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    const u = rnd() * 2 - 1, t = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u), r = 1.15 + gauss() * 0.05;
    orb[i * 3] = s * Math.cos(t) * r; orb[i * 3 + 1] = u * r; orb[i * 3 + 2] = s * Math.sin(t) * r;
  }
  const ring = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    const t = rnd() * Math.PI * 2, p = rnd() * Math.PI * 2, tr = Math.abs(gauss()) * 0.07, R = 1.65;
    ring[i * 3] = Math.cos(t) * (R + Math.cos(p) * tr);
    ring[i * 3 + 1] = Math.sin(t) * (R + Math.cos(p) * tr);
    ring[i * 3 + 2] = Math.sin(p) * tr;
  }

  // DNA sarmalı: iki iplik ve aralarındaki basamaklar
  const helix = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    let x, y, z;
    if (rnd() < 0.8) {
      const t = rnd(), strand = rnd() < 0.5 ? 0 : Math.PI;
      const ang = t * Math.PI * 5 + strand, r = 0.8 + gauss() * 0.04;
      x = Math.cos(ang) * r; z = Math.sin(ang) * r; y = (t - 0.5) * 4.0 + gauss() * 0.03;
    } else {
      const step = Math.floor(rnd() * 24) / 23, ang = step * Math.PI * 5, u = rnd() * 2 - 1;
      x = Math.cos(ang) * 0.8 * u; z = Math.sin(ang) * 0.8 * u; y = (step - 0.5) * 4.0 + gauss() * 0.015;
    }
    helix[i * 3] = x; helix[i * 3 + 1] = y; helix[i * 3 + 2] = z;
  }

  // "Atatürk" yazısı: font yüklenince doldurulur, o zamana kadar halkanın kopyası
  const sign = ring.slice();
  // Atatürk'ün imzası: görseldeki mürekkep pikselleri parçacıkların hedefi olur
  const buildSign = () => {
    const img = new Image();
    img.onload = () => {
      const S = 5; // küçük görseli büyütüp örnekle: ince çizgiler de dolsun
      const W = img.width * S, H = img.height * S;
      const c = document.createElement("canvas");
      c.width = W; c.height = H;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, W, H);
      const data = ctx.getImageData(0, 0, W, H).data;
      const pts = [];
      let x0 = W, x1 = 0, y0 = H, y1 = 0;
      for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
        const o = (y * W + x) * 4;
        const lum = (data[o] + data[o + 1] + data[o + 2]) / 3;
        if (data[o + 3] > 120 && lum < 110) { // koyu mürekkep
          pts.push(x, y);
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
      if (!pts.length) return;
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, sc = 4.0 / (x1 - x0);
      const n = pts.length / 2;
      for (let i = 0; i < COUNT; i++) {
        const k = ((rnd() * n) | 0) * 2;
        sign[i * 3] = (pts[k] - cx + rnd() * 2) * sc;
        sign[i * 3 + 1] = -(pts[k + 1] - cy + rnd() * 2) * sc;
        sign[i * 3 + 2] = gauss() * 0.04;
      }
      geo.attributes.sE.needsUpdate = true;
    };
    img.src = "assets/ataturk-imza.png";
  };

  // şekil sırası: 0 hayalet, 1 DNA, 2 küre, 3 halka, 4 Atatürk
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(ghost.slice(), 3));
  geo.setAttribute("sA", new THREE.BufferAttribute(ghost, 3));
  geo.setAttribute("sB", new THREE.BufferAttribute(helix, 3));
  geo.setAttribute("sC", new THREE.BufferAttribute(orb, 3));
  geo.setAttribute("sD", new THREE.BufferAttribute(ring, 3));
  geo.setAttribute("sE", new THREE.BufferAttribute(sign, 3));
  const r1 = new Float32Array(COUNT), r2 = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) { r1[i] = rnd(); r2[i] = rnd(); }
  geo.setAttribute("aRand", new THREE.BufferAttribute(r1, 1));
  geo.setAttribute("aRand2", new THREE.BufferAttribute(r2, 1));

  const PR = renderer.getPixelRatio();
  const uniforms = {
    uTime: { value: 0 },
    uMorph: { value: 0 },
    uDissolve: { value: 1.3 },
    uOpacity: { value: 1 },
    uMouse: { value: new THREE.Vector2(99, 99) },
    uMouseStr: { value: 0 },
    uSize: { value: mobile ? 2.2 : 1.8 },
    uPR: { value: PR },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 sA; attribute vec3 sB; attribute vec3 sC; attribute vec3 sD; attribute vec3 sE;
      attribute float aRand; attribute float aRand2;
      uniform float uTime, uMorph, uDissolve, uMouseStr, uSize, uPR, uOpacity;
      uniform vec2 uMouse;
      varying float vAlpha; varying float vSoft;
      ${SIMPLEX}
      ${CURL}
      vec3 shapeAt(float k) { if (k < 0.5) return sA; if (k < 1.5) return sB; if (k < 2.5) return sC; if (k < 3.5) return sD; return sE; }
      void main() {
        float m = clamp(uMorph, 0.0, 4.0);
        float i = floor(m);
        float f = clamp(fract(m) * 1.6 - aRand * 0.6, 0.0, 1.0);
        f = f * f * (3.0 - 2.0 * f);
        if (m >= 4.0) { i = 4.0; f = 0.0; }
        vec3 home = mix(shapeAt(i), shapeAt(min(i + 1.0, 4.0)), f);

        float t = uTime, D = uDissolve;
        vec3 flow = vec3(0.0, -t * 0.11, t * 0.04);
        vec3 p;
        float isWisp = step(0.76, aRand);
        if (isWisp < 0.5) {
          vec3 c = curl(home * 1.1 + flow);
          p = home + c * (0.012 + D * (0.35 + aRand2 * 1.1));
          p.y += D * aRand2 * 0.6;
          vec3 nrm = normalize(vec3(home.x, home.y * 0.15, home.z) + 1e-4);
          float facing = (modelMatrix * vec4(nrm, 0.0)).z;
          float lit = mix(0.12, 1.0, smoothstep(-0.5, 0.7, facing));
          lit = mix(lit, 1.0, clamp(uMorph - 3.0, 0.0, 1.0));
          vAlpha = 1.15 * mix(lit, 0.6, min(D, 1.0)) * (1.0 - min(D, 1.0) * 0.65);
        } else {
          float life = fract(t * (0.045 + aRand2 * 0.08) + aRand2 * 13.7);
          float travel = life * (0.32 + D * 2.6);
          vec3 q = home;
          q += curl(q * 0.85 + flow) * travel * 0.5;
          q += curl(q * 0.85 + flow + 3.1) * travel * 0.5;
          q.y += travel * 0.5;
          p = q;
          vAlpha = sin(life * 3.14159) * (0.16 + D * 0.12);
        }
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vec2 d = wp.xy - uMouse;
        float push = (1.0 - smoothstep(0.0, 0.8, length(d))) * uMouseStr * 0.6;
        vec2 n = normalize(d + 0.0001);
        wp.xy += (n * 0.55 + vec2(-n.y, n.x) * 0.45) * push * (0.4 + aRand * 0.6);
        vec4 mv = viewMatrix * wp;
        gl_Position = projectionMatrix * mv;
        // noktalar dağılınca da küçük ve keskin kalır: bulanık leke değil, net toz
        float size = mix(0.55 + aRand2 * 0.6, 0.9 + aRand2 * 1.3, isWisp) * (1.0 + min(D, 1.0) * 0.25);
        vSoft = mix(20.0, 14.0, isWisp);
        vAlpha = vAlpha / (1.0 + D * 0.6) * uOpacity;
        gl_PointSize = uSize * uPR * size * (8.0 / -mv.z);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha; varying float vSoft;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d2 = dot(c, c);
        if (d2 > 0.25) discard;
        float a = exp(-d2 * vSoft) * (1.0 - d2 * 4.0) * vAlpha;
        gl_FragColor = vec4(vec3(1.0), a);
      }
    `,
  });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 100);
  camera.position.set(0, 0, 8);

  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  points.renderOrder = 1;
  const group = new THREE.Group();
  group.add(points);
  scene.add(group);

  /* ---------- Solucan deliği (tam ekran) ---------- */
  const tunnelU = { uTime: { value: 0 }, uTravel: { value: 0 }, uAmount: { value: 0 }, uAspect: { value: innerWidth / innerHeight } };
  const tunnel = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: tunnelU,
    depthTest: false,
    depthWrite: false,
    vertexShader: QUAD_VERT,
    fragmentShader: /* glsl */ `
      uniform float uTime, uTravel, uAmount, uAspect;
      varying vec2 vUv;
      ${SIMPLEX}
      void main() {
        vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
        float r = length(p);
        float a = atan(p.y, p.x);
        float z = 0.42 / (r + 0.002) + uTravel;
        // halkalar: ekranda her zaman ~1 piksel kalınlığında (fwidth ile), yakında da uzakta da keskin
        float zr = z * 0.5;
        float dz = min(fract(zr), 1.0 - fract(zr));
        float wz = fwidth(zr);
        float rings = (1.0 - smoothstep(0.0, wz * 1.4, dz)) * smoothstep(0.6, 0.08, wz);
        // boyuna ince çizgiler: tünelin duvarı
        float au = a / 6.2831853 * 28.0 + z * 0.015;
        float da = min(fract(au), 1.0 - fract(au));
        float wa = fwidth(au);
        float lines = (1.0 - smoothstep(0.0, wa * 1.2, da)) * smoothstep(0.5, 0.05, wa);
        float n = snoise(vec3(a * 2.0, z * 0.5, uTime * 0.2)) * 0.5 + 0.5;
        float near = smoothstep(0.03, 0.3, r);
        float fade = 1.0 - smoothstep(0.75, 1.35, r);
        float wall = (rings * 0.95 + lines * 0.35 * (0.4 + n * 0.6)) * near * fade;
        float core = exp(-r * 40.0) * 0.5;
        gl_FragColor = vec4(vec3(wall + core) * uAmount, 1.0);
      }
    `,
  }));
  tunnel.frustumCulled = false;
  tunnel.renderOrder = 0;
  scene.add(tunnel);

  /* ---------- Bloom ---------- */
  const composer = new EffectComposer(renderer);
  const smokePass = new RenderPass(scene, camera);
  composer.addPass(smokePass);
  let corridorPass = null, corridorAmt = 0;
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.42, 0.45, 0.04);
  // parıltı zaten bulanık: çeyrek çözünürlükte hesaplamak gözle ayırt edilmiyor
  const bloomSize = bloom.setSize.bind(bloom);
  bloom.setSize = (w, h) => bloomSize(Math.max(2, Math.round(w / 2)), Math.max(2, Math.round(h / 2)));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  // tam siyah zemin: parıltının gri sisi siyaha çekilir, parlak noktalar ve çizgiler kalır
  composer.addPass(new ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: QUAD_VERT,
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        gl_FragColor = vec4(clamp((c - 0.2) * 1.6, 0.0, 1.0), 1.0);
      }`,
  }));

  const view = { hw: 1, hh: 1 };
  const measure = () => {
    view.hh = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    view.hw = view.hh * camera.aspect;
  };
  measure();

  const state = { m: 0, d: 0, x: 0, y: 0.26, s: 0.95, op: 1, tun: 0 };
  let pulse = 0, spin = 0;

  return {
    state,
    bloom,
    // terminaldeki "çağır" komutu: hayaleti bir anlığına dağıtır
    pulse() { pulse = 1; },
    buildSign,
    update(t, dt, target, input) {
      const k = Math.min(1, dt * (target.m > 3.5 ? 3.6 : 2.2));
      for (const key in state) state[key] += (target[key] - state[key]) * k;
      pulse = Math.max(0, pulse - dt * 0.7);

      uniforms.uTime.value = t;
      uniforms.uMorph.value = state.m;
      uniforms.uDissolve.value = Math.min(1.3, Math.max(state.d, input.intro) + input.scrollVel * 0.25 + Math.sin(pulse * Math.PI) * 0.9);
      uniforms.uOpacity.value = state.op;
      // tünelde ve dağılmış tozda parıltıyı kıs: hale değil, net çizgi
      const own = 0.55 * (1 - state.tun * 0.75) * (1 - Math.min(state.d, 1) * 0.5);
      bloom.strength = own + (0.5 - own) * corridorAmt;
      bloom.threshold = 0.04 + 0.16 * corridorAmt;
      uniforms.uMouse.value.set(input.mx * view.hw, input.my * view.hh);
      uniforms.uMouseStr.value = input.mouseStr;

      // DNA kendi ekseninde döner; başka şekle geçerken dönüş tam tura yuvarlanıp söner
      const helixAmt = Math.max(0, 1 - Math.abs(state.m - 1) * 1.5);
      if (helixAmt > 0.05) spin += dt * 0.7 * helixAmt;
      else spin += (Math.round(spin / (Math.PI * 2)) * Math.PI * 2 - spin) * Math.min(1, dt * 2);
      // yazıyken neredeyse düz dursun, okunabilsin
      const signAmt = Math.min(1, Math.max(0, state.m - 3));
      points.rotation.y = (Math.sin(t * 0.18) * 0.3 * (1 - helixAmt) + input.mx * 0.25) * (1 - signAmt * 0.75) + spin;
      points.rotation.z = helixAmt * 0.18;
      group.rotation.x = -input.my * 0.12;
      const sc = mobile ? 0.72 : 1;
      group.position.set(state.x * view.hw, state.y * view.hh + Math.sin(t * 0.7) * 0.06, 0);
      group.scale.setScalar(state.s * sc);

      camera.position.x += (input.mx * 0.35 - camera.position.x) * 0.03;
      camera.position.y += (input.my * 0.2 - camera.position.y) * 0.03;
      camera.lookAt(0, 0, 0);

      tunnelU.uTime.value = t;
      tunnelU.uTravel.value = input.tunnelTravel;
      tunnelU.uAmount.value = state.tun;
      tunnel.visible = state.tun > 0.005;
      points.visible = state.op > 0.005;
    },
    active() { return points.visible || tunnel.visible || corridorAmt > 0.01; },
    // koridor ve toz aynı parıltı hattından geçer: aralarında ışık sıçraması olmaz
    setCorridor(corridor, amt) {
      corridorAmt = amt;
      if (!corridorPass && corridor) {
        corridorPass = new RenderPass(corridor.scene, corridor.camera);
        composer.insertPass(corridorPass, 0);
      }
      if (!corridorPass) return;
      corridorPass.enabled = amt > 0.01;
      smokePass.clear = !corridorPass.enabled;
      smokePass.clearDepth = corridorPass.enabled;
    },
    render() { composer.render(); },
    // kalite: q 1 = tam; düştükçe daha az nokta ve daha düşük çözünürlük
    setQuality(q) {
      geo.setDrawRange(0, Math.round(COUNT * (0.45 + 0.55 * q)));
      uniforms.uPR.value = renderer.getPixelRatio();
      composer.setPixelRatio(renderer.getPixelRatio());
    },
    resize() {
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
      composer.setSize(innerWidth, innerHeight);
      tunnelU.uAspect.value = camera.aspect;
      measure();
    },
  };
}
