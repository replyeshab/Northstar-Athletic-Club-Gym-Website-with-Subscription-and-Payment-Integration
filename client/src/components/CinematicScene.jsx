import { useEffect, useRef } from 'react';

// Three.js is loaded only on the home hero so the rest of the member app stays light.
// The scene has a CSS/photo fallback if WebGL or the CDN is unavailable.
const THREE_MODULE = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

export default function CinematicScene() {
  const hostRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    let renderer;
    let frame = 0;
    let observer;
    let cleanup = () => {};

    async function mountScene() {
      try {
        const THREE = await import(/* @vite-ignore */ THREE_MODULE);
        if (cancelled || !hostRef.current) return;

        const host = hostRef.current;
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80);
        camera.position.set(0, 0, 10);

        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
        renderer.setClearColor(0x000000, 0);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.domElement.className = 'cinematic-canvas';
        renderer.domElement.setAttribute('aria-hidden', 'true');
        host.appendChild(renderer.domElement);

        const rig = new THREE.Group();
        rig.position.set(2.25, 0.05, 0);
        scene.add(rig);

        const red = new THREE.MeshBasicMaterial({ color: 0xed1c2e, wireframe: true, transparent: true, opacity: 0.72 });
        const pale = new THREE.MeshBasicMaterial({ color: 0xf5f5f5, wireframe: true, transparent: true, opacity: 0.2 });
        const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.18, 2), red);
        rig.add(core);

        const orbitA = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.009, 8, 180), pale);
        orbitA.rotation.set(0.85, 0.3, 0.25);
        rig.add(orbitA);
        const orbitB = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.012, 8, 180), red);
        orbitB.rotation.set(1.15, -0.55, -0.4);
        rig.add(orbitB);
        const orbitC = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.006, 6, 150), pale);
        orbitC.rotation.set(0.25, 1.1, 0.8);
        rig.add(orbitC);

        const particleCount = 420;
        const positions = new Float32Array(particleCount * 3);
        for (let i = 0; i < particleCount; i += 1) {
          const radius = 2.4 + Math.random() * 4.2;
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
          positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
          positions[i * 3 + 2] = (Math.random() - 0.5) * 4;
        }
        const dustGeometry = new THREE.BufferGeometry();
        dustGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const dust = new THREE.Points(dustGeometry, new THREE.PointsMaterial({
          color: 0xffffff, size: 0.018, transparent: true, opacity: 0.55, sizeAttenuation: true,
        }));
        scene.add(dust);

        const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        let visible = true;

        const resize = () => {
          if (!host.clientWidth || !host.clientHeight) return;
          camera.aspect = host.clientWidth / host.clientHeight;
          camera.position.z = host.clientWidth < 600 ? 11.5 : 10;
          camera.updateProjectionMatrix();
          renderer.setSize(host.clientWidth, host.clientHeight, false);
        };
        const onPointer = (event) => {
          const rect = host.getBoundingClientRect();
          pointer.tx = ((event.clientX - rect.left) / rect.width - 0.5) * 0.5;
          pointer.ty = ((event.clientY - rect.top) / rect.height - 0.5) * 0.35;
        };
        const onLeave = () => { pointer.tx = 0; pointer.ty = 0; };
        const resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(host);
        window.addEventListener('pointermove', onPointer, { passive: true });
        host.addEventListener('pointerleave', onLeave);
        resize();

        observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
        observer.observe(host);

        const draw = () => {
          frame = 0;
          if (!visible || document.hidden) return;
          pointer.x += (pointer.tx - pointer.x) * 0.035;
          pointer.y += (pointer.ty - pointer.y) * 0.035;
          if (!reducedMotion) {
            rig.rotation.y += 0.0024;
            rig.rotation.x = Math.sin(performance.now() * 0.00022) * 0.12 + pointer.y;
            rig.rotation.z = Math.cos(performance.now() * 0.00018) * 0.08;
            orbitA.rotation.z += 0.0012;
            orbitB.rotation.x -= 0.0008;
            dust.rotation.y += 0.00012;
          }
          rig.position.x = (host.clientWidth < 600 ? 1.25 : 2.25) + pointer.x;
          rig.position.y = -pointer.y;
          renderer.render(scene, camera);
          if (!reducedMotion) frame = window.requestAnimationFrame(draw);
        };
        const start = () => { if (!frame && visible && !document.hidden) draw(); };
        const onVisibility = () => { if (document.hidden && frame) { cancelAnimationFrame(frame); frame = 0; } else start(); };
        document.addEventListener('visibilitychange', onVisibility);
        start();

        cleanup = () => {
          if (frame) cancelAnimationFrame(frame);
          resizeObserver.disconnect();
          observer?.disconnect();
          window.removeEventListener('pointermove', onPointer);
          host.removeEventListener('pointerleave', onLeave);
          document.removeEventListener('visibilitychange', onVisibility);
          scene.traverse((object) => {
            object.geometry?.dispose();
            if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose());
            else object.material?.dispose();
          });
          renderer.dispose();
          renderer.domElement.remove();
        };
      } catch {
        // Keep the designed photo treatment when WebGL/CDN is unavailable.
      }
    }

    mountScene();
    return () => { cancelled = true; cleanup(); observer?.disconnect(); };
  }, []);

  return <div ref={hostRef} className="cinematic-scene" aria-hidden="true" />;
}
