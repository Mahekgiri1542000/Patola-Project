"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/*
  A sheet of silk Double Ikat, drawn in a shader.
  - The lattice of diamonds is generated, not an image. Each warp and weft
    thread nudges the pattern slightly, which gives ikat its feathered edge.
  - On load the cloth is "woven" bottom-up behind a glowing shuttle line.
  - The cloth ripples under the pointer and tilts away as you scroll.
*/

const vertex = /* glsl */ `
  uniform float uTime;
  uniform vec2  uMouse;
  uniform float uHover;
  varying vec2  vUv;
  varying vec3  vNormal;
  varying vec3  vView;
  varying float vFold;

  float drape(vec2 p) {
    float t = uTime * 0.55;
    float z = sin(p.x * 2.1 + t) * 0.07
            + sin(p.y * 1.5 - t * 0.8 + p.x * 0.7) * 0.11
            + sin((p.x + p.y) * 3.3 + t * 1.25) * 0.025;
    z *= 0.55 + (1.0 - (p.y / 4.2 + 0.5)) * 0.9;      // hangs looser toward the hem
    float d = distance(p, uMouse);
    z += uHover * 0.16 * exp(-d * d * 2.6) * sin(d * 9.0 - uTime * 3.6);
    return z;
  }

  void main() {
    vUv = uv;
    vec3 pos = position;
    float e = 0.01;
    float z  = drape(pos.xy);
    float zx = drape(pos.xy + vec2(e, 0.0));
    float zy = drape(pos.xy + vec2(0.0, e));
    vec3 n = normalize(vec3(-(zx - z) / e, -(zy - z) / e, 1.0));
    pos.z += z;
    vFold = z;
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    vView = -mv.xyz;
    vNormal = normalize(normalMatrix * n);
    gl_Position = projectionMatrix * mv;
  }
`;

const fragment = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uReveal;
  uniform vec3 cBase;
  uniform vec3 cGold;
  uniform vec3 cIvory;
  uniform vec3 cTeal;
  uniform vec3 cRose;
  uniform vec3 cInk;
  varying vec2  vUv;
  varying vec3  vNormal;
  varying vec3  vView;
  varying float vFold;

  const float WARP = 240.0;
  const float WEFT = 320.0;

  float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }

  vec3 lattice(vec2 q) {
    vec2 p = q * vec2(5.0, 6.6);
    vec2 id = floor(p);
    vec2 c = fract(p) - 0.5;
    float r = abs(c.x) + abs(c.y);          // 0 at diamond centre, 1 at the corners
    bool alt = mod(id.x + id.y, 2.0) > 0.5;
    vec3 accent = alt ? cRose : cTeal;

    if (r < 0.5) {
      if (r < 0.07) return cIvory;
      if (r < 0.15) return cGold;
      if (r < 0.27) {
        // small dots around the core
        vec2 g = fract(c * 10.0) - 0.5;
        return (abs(g.x) + abs(g.y) < 0.22) ? cGold : accent;
      }
      if (r < 0.34) return cBase;
      if (r < 0.40) return cGold;
      if (r < 0.43) return cIvory;
      return cBase;
    }
    float s = 1.0 - r;                       // diamonds at the cell corners
    if (s < 0.06) return cIvory;
    if (s < 0.14) return alt ? cTeal : cRose;
    if (s < 0.17) return cIvory;
    return cBase;
  }

  vec3 border(vec2 q, float y) {
    // y: 0..1 across the border band
    if (y < 0.08 || y > 0.92) return cIvory;
    if (y < 0.20 || y > 0.80) return cBase;
    float saw = abs(fract(q.x * 28.0) - 0.5) * 2.0;     // chevrons
    float yy = (y - 0.2) / 0.6;
    if (abs(yy - 0.5) < saw * 0.42 + 0.06) return cGold;
    return (fract(q.x * 28.0 + 0.5) < 0.12) ? cIvory : cInk;
  }

  void main() {
    // Thread-level jitter: every warp/weft thread shifts the dye a little.
    float tx = floor(vUv.x * WARP);
    float ty = floor(vUv.y * WEFT);
    vec2 q = vUv + vec2((hash(ty) - 0.5) * 0.0065, (hash(tx + 17.0) - 0.5) * 0.0085);

    vec3 col;
    float b = 0.12;
    if (q.y < b)            col = border(q, q.y / b);
    else if (q.y > 1.0 - b) col = border(q, (1.0 - q.y) / b);
    else                    col = lattice(q);

    // Fine weave texture, faded out where it would alias
    float fy = vUv.y * WEFT, fx = vUv.x * WARP;
    float aa = 1.0 - smoothstep(0.25, 0.7, max(fwidth(fy), fwidth(fx)));
    col *= 1.0 - aa * 0.07 * (0.5 + 0.5 * sin(fy * 6.2832)) - aa * 0.04 * (0.5 + 0.5 * sin(fx * 6.2832));

    // Loom reveal: above the shuttle only bare warp threads, faintly pre-dyed
    float line = uReveal * 1.16 - 0.08;
    float wobble = (hash(tx) - 0.5) * 0.012;
    if (vUv.y > line + wobble) {
      float thread = smoothstep(0.5, 0.2, abs(fract(fx) - 0.5));
      col = mix(cInk * 0.6, mix(cIvory * 0.55, col * 0.7, 0.45), thread * 0.85);
    }
    float glow = exp(-abs(vUv.y - line) * 140.0) * step(uReveal, 0.999);
    col += cGold * glow * 1.4;

    // Silk lighting
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vView);
    vec3 L = normalize(vec3(-0.45, 0.65, 0.8));
    vec3 H = normalize(L + V);
    float diff = 0.5 + 0.55 * max(dot(N, L), 0.0);
    float spec = pow(max(dot(N, H), 0.0), 36.0) * 0.32;
    float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.35;
    col = col * diff + spec * vec3(1.0, 0.92, 0.78) + rim * cGold * 0.5;
    col *= 0.86 + clamp(vFold * 1.6, -0.25, 0.25);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const hex = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] as const;
};

export function LoomCanvas({ className = "", fallback }: { className?: string; fallback?: React.ReactNode }) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = host.current!;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      const THREE = await import("three");
      if (disposed) return;

      let renderer: import("three").WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
      } catch {
        setFailed(true);
        return;
      }
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
      renderer.setClearColor(0x000000, 0);
      el.appendChild(renderer.domElement);
      renderer.domElement.style.cssText = "width:100%;height:100%;display:block";

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
      camera.position.set(0, 0, 6);

      const v3 = (h: string) => new THREE.Vector3(...hex(h));
      const uniforms = {
        uTime: { value: 0 },
        uReveal: { value: reduced ? 1 : 0 },
        uMouse: { value: new THREE.Vector2(9, 9) },
        uHover: { value: 0 },
        cBase: { value: v3("#5e0f1c") },
        cGold: { value: v3("#dc9c2c") },
        cIvory: { value: v3("#f1e8d8") },
        cTeal: { value: v3("#0f5a5c") },
        cRose: { value: v3("#c0646e") },
        cInk: { value: v3("#1a1310") },
      };
      const geometry = new THREE.PlaneGeometry(3.2, 4.2, 160, 220);
      const material = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms, side: THREE.DoubleSide });
      const cloth = new THREE.Mesh(geometry, material);
      const rig = new THREE.Group();
      rig.add(cloth);
      scene.add(rig);
      cloth.rotation.set(-0.32, -0.38, 0.16);

      let wide = true;
      const resize = () => {
        const { clientWidth: w, clientHeight: h } = el;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        wide = w / h > 1.05;
        const visibleW = 2 * 6 * Math.tan((35 * Math.PI) / 360) * camera.aspect;
        rig.position.x = wide ? visibleW * 0.2 : 0;
        rig.position.y = wide ? 0 : 0.35;
        const s = wide ? 1 : Math.min(1, visibleW / 2.6);
        rig.scale.setScalar(s);
      };
      const ro = new ResizeObserver(resize);
      ro.observe(el);
      resize();

      // Pointer ripple: find where the pointer meets the (undisplaced) cloth
      const ray = new THREE.Raycaster();
      const ndc = new THREE.Vector2();
      let hoverTarget = 0;
      const onMove = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        const hit = ray.intersectObject(cloth)[0];
        if (hit) {
          const local = cloth.worldToLocal(hit.point.clone());
          uniforms.uMouse.value.lerp(new THREE.Vector2(local.x, local.y), 0.35);
          hoverTarget = 1;
        } else hoverTarget = 0;
      };
      const onLeave = () => (hoverTarget = 0);
      const section = el.closest("section") ?? el;
      section.addEventListener("pointermove", onMove as EventListener);
      section.addEventListener("pointerleave", onLeave);

      // Gentle tilt toward the pointer
      const tilt = { x: 0, y: 0 };
      const onTilt = (e: PointerEvent) => {
        tilt.x = (e.clientY / innerHeight - 0.5) * 0.12;
        tilt.y = (e.clientX / innerWidth - 0.5) * 0.18;
      };
      window.addEventListener("pointermove", onTilt);

      // Weave in, then drift away on scroll
      const intro = reduced
        ? null
        : gsap.to(uniforms.uReveal, { value: 1, duration: 3.2, ease: "power2.inOut", delay: 0.35 });
      const st = ScrollTrigger.create({
        trigger: section,
        start: "top top",
        end: "bottom top",
        scrub: true,
        onUpdate: (self) => {
          cloth.rotation.x = -0.32 - self.progress * 0.5;
          rig.position.z = -self.progress * 1.5;
        },
      });

      let visible = true;
      const io = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting));
      io.observe(el);

      const clock = new THREE.Clock();
      let raf = 0;
      const loop = () => {
        raf = requestAnimationFrame(loop);
        if (!visible || document.hidden) return;
        const dt = Math.min(clock.getDelta(), 0.05);
        if (!reduced) uniforms.uTime.value += dt;
        uniforms.uHover.value += (hoverTarget - uniforms.uHover.value) * 0.06;
        rig.rotation.x += (tilt.x - rig.rotation.x) * 0.05;
        rig.rotation.y += (tilt.y - rig.rotation.y) * 0.05;
        renderer.render(scene, camera);
      };
      loop();
      el.dataset.ready = "true";

      cleanup = () => {
        cancelAnimationFrame(raf);
        intro?.kill();
        st.kill();
        io.disconnect();
        ro.disconnect();
        section.removeEventListener("pointermove", onMove as EventListener);
        section.removeEventListener("pointerleave", onLeave);
        window.removeEventListener("pointermove", onTilt);
        geometry.dispose();
        material.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    })().catch(() => setFailed(true));

    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  return (
    <div ref={host} className={`group/loom ${className}`} aria-hidden>
      {failed && fallback}
    </div>
  );
}
