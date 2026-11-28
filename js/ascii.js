import * as THREE from "three";

/* ASCII hayalet: 3D çarşaf hayalet küçük bir hedefe çiziliyor,
   her piksel parlaklığına göre bir karaktere dönüşüyor. */
export function createAscii(renderer, pre) {
  const RAMP = " .`:-=+*cox%#&@";
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(0, 0.1, 8.2);

  // Lathe profili: kubbe kafa + aşağı doğru hafif açılan gövde
  const prof = [];
  for (let i = 0; i <= 16; i++) { const a = (i / 16) * (Math.PI / 2); prof.push(new THREE.Vector2(Math.sin(a) * 1.0 + 0.0001, 0.6 + Math.cos(a) * 1.0)); }
  for (let i = 1; i <= 24; i++) { const y = 0.6 - (i / 24) * 2.2; prof.push(new THREE.Vector2(1.0 + (i / 24) ** 2 * 0.22, y)); }
  const geo = new THREE.LatheGeometry(prof, 96);

  const u = { uTime: { value: 0 }, uLight: { value: new THREE.Vector3(-0.5, 0.7, 0.8) } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vObj; varying vec3 vPos;
      void main() {
        vec3 p = position;
        float ang = atan(p.z, p.x);
        float low = 1.0 - smoothstep(-1.7, 0.4, p.y);
        float wave = sin(ang * 6.0 + uTime * 2.4) * 0.12 + sin(ang * 3.0 - uTime * 1.6 + p.y * 2.0) * 0.08;
        p.xz += normalize(p.xz + 1e-4) * wave * low;
        p.y += sin(ang * 7.0 + uTime * 3.0) * 0.08 * low * low;
        vObj = p;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uLight;
      varying vec3 vObj; varying vec3 vPos;
      void main() {
        vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
        vec3 v = normalize(cameraPosition - vPos);
        bool inside = dot(n, v) < 0.0;
        if (inside) n = -n;
        float dif = max(dot(n, normalize(uLight)), 0.0);
        float rim = pow(1.0 - max(dot(n, v), 0.0), 2.0);
        float c = 0.08 + dif * 0.85 + rim * 0.35;
        if (inside) c *= 0.25;
        // gözler: ön yüzde iki oval boşluk
        vec2 e = vec2(abs(vObj.x) - 0.33, vObj.y - 0.85);
        if (vObj.z > 0.3 && (e.x * e.x) / 0.022 + (e.y * e.y) / 0.05 < 1.0) c = 0.0;
        gl_FragColor = vec4(vec3(c), 1.0);
      }
    `,
  });
  const ghost = new THREE.Mesh(geo, mat);
  scene.add(ghost);

  let cols = 0, rows = 0, rt = null, buf = null;
  const resize = () => {
    const mobile = innerWidth < 700;
    cols = mobile ? 72 : Math.min(150, Math.floor(innerWidth / 9.5));
    const fontPx = innerWidth / (cols * 0.6);
    rows = Math.floor(innerHeight / fontPx);
    pre.style.setProperty("--ascii-size", fontPx.toFixed(2) + "px");
    camera.aspect = (cols * 0.6) / rows;
    // dikey ekranda hayalet sığsın diye kamerayı geri çek
    camera.position.z = camera.aspect < 0.9 ? 8.2 * (0.9 / camera.aspect) * 0.85 : 8.2;
    camera.updateProjectionMatrix();
    rt?.dispose();
    rt = new THREE.WebGLRenderTarget(cols, rows, { depthBuffer: true });
    buf = new Uint8Array(cols * rows * 4);
  };
  resize();

  let px = 0, py = 0, lastDraw = 0;
  return {
    resize,
    render(t, mx, my) {
      if (t - lastDraw < 1 / 31) return; // yazıya saniyede 30 kare yetiyor
      lastDraw = t;
      px += (mx - px) * 0.12;
      py += (my - py) * 0.12;
      u.uTime.value = t;
      u.uLight.value.set(-0.6 + px * 1.4, 0.6 + py * 0.8, 0.8);
      ghost.rotation.y = t * 0.35 + px * 1.2;
      ghost.rotation.x = -py * 0.3;
      ghost.position.y = Math.sin(t * 1.1) * 0.12 - 0.15;

      renderer.setRenderTarget(rt);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(rt, 0, 0, cols, rows, buf);
      renderer.setRenderTarget(null);

      const L = RAMP.length - 1;
      let out = "";
      for (let y = rows - 1; y >= 0; y--) {
        let line = "";
        for (let x = 0; x < cols; x++) {
          const v = buf[(y * cols + x) * 4] / 255;
          line += RAMP[Math.min(L, Math.floor(Math.pow(v, 0.85) * L + 0.001))];
        }
        out += line + "\n";
      }
      pre.textContent = out;
    },
  };
}
