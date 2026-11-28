import * as THREE from "three";

/* Izgara koridor: duvarlarda projelerin CRT ekranları, sonda açılan kapı.
   Eski solucan deliğinin yerine geçer; ilerleme o bölümün scroll'una bağlı. */
export const PROJECTS = [
  ["Orion", "Turkish voice assistant"],
  ["OrionDuck", "Walking robot duck"],
  ["OrionGlasses", "Smart glasses"],
  ["UMAY", "Earthquake search and rescue"],
  ["Casper AI", "Desktop AI assistant"],
  ["Casper Software", "Web and software projects"],
];

export function createCorridor() {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x000000, 6, 34);
  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.05, 80);
  const fade = { value: 1 };
  const W = 6, H = 4, LEN = 60, GAP = 7, FIRST = -6;

  /* ---- ızgara: düzlemlere çizilen, her mesafede pürüzsüz çizgiler ---- */
  const gridMat = new THREE.ShaderMaterial({
    uniforms: { uFade: fade }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vG; varying float vD;
      void main(){ vG = position.xy; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uFade; varying vec2 vG; varying float vD;
      void main(){
        vec2 w = fwidth(vG);
        vec2 d = abs(fract(vG - 0.5) - 0.5);
        vec2 l = (1.0 - smoothstep(w * 0.4, w * 1.3, d)) * (1.0 - smoothstep(0.25, 0.7, w));
        float a = max(l.x, l.y) * 0.18 * (1.0 - smoothstep(6.0, 34.0, vD)) * uFade;
        if (a < 0.004) discard;
        gl_FragColor = vec4(vec3(1.0), a);
      }`,
  });
  const wall = (w, rx, ry, x, y) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, LEN), gridMat);
    const g = new THREE.Group();
    m.rotation.x = -Math.PI / 2; g.add(m);
    g.rotation.z = ry; g.position.set(x, y, -LEN / 2 + rx); scene.add(g);
  };
  wall(W, 0, 0, 0, 0); wall(W, 0, 0, 0, H);
  wall(H, 0, Math.PI / 2, -W / 2, H / 2); wall(H, 0, Math.PI / 2, W / 2, H / 2);

  /* ---- CRT ekranları ---- */
  const screenMat = (title, sub) => {
    const c = document.createElement("canvas"); c.width = 640; c.height = 440;
    const x = c.getContext("2d");
    x.fillStyle = "#050505"; x.fillRect(0, 0, 640, 440);
    x.strokeStyle = "rgba(255,255,255,.5)"; x.lineWidth = 2; x.strokeRect(14, 14, 612, 412);
    x.fillStyle = "#ededed"; x.textBaseline = "middle";
    let fs = 92; x.font = `800 ${fs}px "Anybody"`;
    while (x.measureText(title).width > 560 && fs > 40) { fs -= 4; x.font = `800 ${fs}px "Anybody"`; }
    x.fillText(title, 40, 190);
    x.fillStyle = "#8a8a8a"; x.font = '24px "Geist Mono", monospace'; x.fillText(sub, 42, 280);
    x.fillStyle = "#ededed"; x.font = '18px "Geist Mono", monospace'; x.fillText("● REC", 40, 56);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.ShaderMaterial({
      uniforms: { uTex: { value: tex }, uTime: { value: 0 }, uFade: fade },
      transparent: true,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform sampler2D uTex; uniform float uTime, uFade; varying vec2 vUv;
        void main(){
          vec2 uv = vUv - 0.5; uv *= 1.0 + dot(uv, uv) * 0.12; uv += 0.5;
          if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, uFade); return; }
          float off = 0.002 + 0.002 * sin(uTime * 3.0);
          vec3 c = vec3(texture2D(uTex, uv + vec2(off, 0)).r, texture2D(uTex, uv).g, texture2D(uTex, uv - vec2(off, 0)).b);
          c *= 0.82 + 0.18 * sin(uv.y * 900.0);
          c += step(0.995, fract(uv.y * 3.0 - uTime * 0.4)) * 0.15;
          c *= 1.0 - dot(vUv - 0.5, vUv - 0.5) * 1.4;
          gl_FragColor = vec4(c * uFade, uFade);
        }`,
    });
  };
  // çerçeve kenarları ince çubuk: tek piksellik çizgi gibi kesik görünmez
  const frameMat = new THREE.MeshBasicMaterial({ color: 0x9a9a9a, transparent: true });
  const bars = (w, h, d, t) => {
    const g = new THREE.Group();
    const bar = (x, y, z, sx, sy, sz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), frameMat); m.position.set(x, y, z); g.add(m); };
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      bar(0, a * h / 2, b * d / 2, w + t, t, t);
      bar(a * w / 2, 0, b * d / 2, t, h + t, t);
      bar(a * w / 2, b * h / 2, 0, t, t, d);
    }
    return g;
  };
  const screens = PROJECTS.map(([t, s], i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.5), screenMat(t, s));
    const side = i % 2 ? 1 : -1;
    m.position.set(side * (W / 2 - 0.02), 2.0, FIRST - i * GAP);
    m.rotation.y = -side * Math.PI / 2;
    scene.add(m);
    const fr = bars(2.4, 1.7, 0.2, 0.018);
    fr.position.copy(m.position); fr.rotation.copy(m.rotation); scene.add(fr);
    return m;
  });

  /* ---- sonda kapı ---- */
  const DOOR_Z = -50;
  const doorMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true });
  const edgeMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true });
  const leaf = (sx) => {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W / 2, H), doorMat); m.position.x = sx * W / 4; g.add(m);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(W / 2, H)), edgeMat); e.position.x = sx * W / 4; g.add(e);
    g.position.set(sx * -W / 2, H / 2, DOOR_Z);
    scene.add(g);
    return g;
  };
  const left = leaf(1), right = leaf(-1);
  // kapının ardındaki ışık: açılınca beyaz bir yarık parlar
  // yumuşak ışık: ortası parlak, kenarlara doğru sönen bir huzme (düz gri kart gibi durmasın)
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.ShaderMaterial({
    uniforms: { opacity: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float opacity; varying vec2 vUv;
      void main(){
        float x = exp(-pow((vUv.x - 0.5) * 3.2, 2.0));
        float y = 1.0 - pow(abs(vUv.y - 0.5) * 2.0, 3.0);
        gl_FragColor = vec4(vec3(1.0), x * y * opacity);
      }`,
  }));
  Object.defineProperty(glow.material, "opacity", { get: () => glow.material.uniforms.opacity.value, set: (v) => (glow.material.uniforms.opacity.value = v) });
  glow.position.set(0, H / 2, DOOR_Z - 0.4);
  scene.add(glow);

  const smooth = THREE.MathUtils.smoothstep;
  return {
    scene, camera,
    // p: bölüm içindeki ilerleme (0-1), f: görünürlük (0-1)
    update(p, f, t, mx, my) {
      fade.value = f;
      const walk = Math.min(p / 0.82, 1);
      const z = 2 - walk * 48;
      camera.position.set(mx * 0.6, 1.7 + Math.sin(z * 1.4) * 0.03 + my * 0.3, z);
      let look = 0;
      screens.forEach((s) => {
        const d = s.position.z - (z - 3);
        look += Math.exp(-d * d * 0.08) * Math.sign(s.position.x) * 0.55;
        s.material.uniforms.uTime.value = t;
      });
      camera.lookAt(camera.position.x + look * 2 + mx, 1.8 + my * 0.5, z - 4);
      const open = smooth(p, 0.72, 0.9);
      left.rotation.y = -open * 1.5;
      right.rotation.y = open * 1.5;
      // kapı aralanırken ince bir ışık yarığı genişler ve hafifçe yanık kalır
      glow.scale.x = 0.015 + open * 0.985;
      glow.material.opacity = (Math.sin(open * Math.PI) * 0.22 + open * 0.07) * f;
      frameMat.opacity = edgeMat.opacity = doorMat.opacity = f;
      return Math.min(PROJECTS.length, 1 + Math.floor(walk * PROJECTS.length));
    },
    resize() {
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
    },
  };
}
