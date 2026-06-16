import * as THREE from 'three';
import { vertexShader, fragmentShader } from './slime.glsl.js';
import { PerformanceMonitor, lerp, clamp } from './performance.js';
import { SlimePersonality } from './personality.js';
import { InteractionHandler } from './interactions.js';

// ─── INIT ────────────────────────────────────────────────────────────────────
const canvas = document.getElementById('c');
const moodEl = document.getElementById('mood');
const fpsEl = document.getElementById('fps');
const cursorEl = document.getElementById('cursor');

const perf = new PerformanceMonitor();
const personality = new SlimePersonality();

// Renderer — power preference auto for max compatibility
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: perf.tier !== 'low',
  alpha: false,
  powerPreference: perf.tier === 'low' ? 'low-power' : 'high-performance',
  precision: perf.tier === 'low' ? 'lowp' : 'mediump',
  logarithmicDepthBuffer: false,
  stencil: false,
  depth: true,
});
renderer.setPixelRatio(perf.pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x000000, 1);
renderer.shadowMap.enabled = false;

// Scene
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 50);
camera.position.set(0, 0, 4.5);

// ─── SLIME GEOMETRY ──────────────────────────────────────────────────────────
const seg = perf.segments;
const geo = new THREE.SphereGeometry(1.35, seg, seg);

// Color palette — shifting neon life
const colorA = new THREE.Color(0.05, 0.85, 0.45); // neon green
const colorB = new THREE.Color(0.3, 0.9, 1.0);    // cyan glow
const colorC = new THREE.Color(0.7, 0.2, 1.0);    // violet deep

const uniforms = {
  uTime:        { value: 0 },
  uMorphFactor: { value: 0.15 },
  uClickPulse:  { value: 0 },
  uClickPoint:  { value: new THREE.Vector3(0, 0, 1) },
  uDragStretch: { value: 0 },
  uDragDir:     { value: new THREE.Vector3(0, 0, 0) },
  uLongPress:   { value: 0 },
  uZoomLevel:   { value: 0 },
  uPersonality: { value: 0 },
  uGlitch:      { value: 0 },
  uPointer:     { value: new THREE.Vector2() },
  uColorA:      { value: colorA },
  uColorB:      { value: colorB },
  uColorC:      { value: colorC },
  uOpacity:     { value: 0 }, // fades in on load
};

const mat = new THREE.ShaderMaterial({
  vertexShader,
  fragmentShader,
  uniforms,
  transparent: true,
  side: THREE.DoubleSide,
  depthWrite: false,
});

const slime = new THREE.Mesh(geo, mat);
scene.add(slime);

// Environment ambient glow — cheap bloom substitute
const ambientLight = new THREE.AmbientLight(0x112233, 2.0);
scene.add(ambientLight);

// ─── BACKGROUND PARTICLES ────────────────────────────────────────────────────
// Only on mid/high — skip for low-end
let particles = null;
if (perf.tier !== 'low') {
  const count = perf.tier === 'mid' ? 120 : 250;
  const pGeo = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const r = 2.5 + Math.random() * 4;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3]     = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = r * Math.cos(phi);
    sizes[i] = 0.02 + Math.random() * 0.05;
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  pGeo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
  
  const pMat = new THREE.PointsMaterial({
    color: 0x44ffaa,
    size: 0.04,
    transparent: true,
    opacity: 0.3,
    sizeAttenuation: true,
    depthWrite: false,
  });
  particles = new THREE.Points(pGeo, pMat);
  scene.add(particles);
}

// ─── CURSOR BLOOM TRAIL ──────────────────────────────────────────────────────
let cursorX = 0, cursorY = 0;
let targetCursorX = 0, targetCursorY = 0;

// ─── INTERACTION ─────────────────────────────────────────────────────────────
const input = new InteractionHandler(canvas);

// ─── COLOR MOOD PALETTE ──────────────────────────────────────────────────────
const moodColors = {
  CURIOUS:      [new THREE.Color(0.05, 0.85, 0.45), new THREE.Color(0.3, 0.9, 1.0), new THREE.Color(0.7, 0.2, 1.0)],
  HUNGRY:       [new THREE.Color(1.0, 0.3, 0.1),   new THREE.Color(1.0, 0.6, 0.0), new THREE.Color(0.5, 0.0, 0.1)],
  DREAMING:     [new THREE.Color(0.2, 0.4, 1.0),   new THREE.Color(0.6, 0.3, 1.0), new THREE.Color(0.1, 0.1, 0.5)],
  HOSTILE:      [new THREE.Color(1.0, 0.0, 0.1),   new THREE.Color(0.8, 0.0, 0.3), new THREE.Color(0.2, 0.0, 0.0)],
  AFFECTIONATE: [new THREE.Color(1.0, 0.4, 0.7),   new THREE.Color(0.8, 0.2, 1.0), new THREE.Color(0.4, 0.0, 0.4)],
  PARANOID:     [new THREE.Color(0.0, 1.0, 0.5),   new THREE.Color(0.5, 1.0, 0.0), new THREE.Color(0.0, 0.3, 0.0)],
  EUPHORIC:     [new THREE.Color(1.0, 0.9, 0.0),   new THREE.Color(0.0, 1.0, 0.8), new THREE.Color(1.0, 0.0, 0.5)],
  DORMANT:      [new THREE.Color(0.1, 0.1, 0.15),  new THREE.Color(0.2, 0.2, 0.3), new THREE.Color(0.05, 0.05, 0.1)],
  MANIC:        [new THREE.Color(0.0, 1.0, 1.0),   new THREE.Color(1.0, 0.0, 1.0), new THREE.Color(1.0, 1.0, 0.0)],
  MELANCHOLIC:  [new THREE.Color(0.1, 0.2, 0.5),   new THREE.Color(0.3, 0.1, 0.4), new THREE.Color(0.0, 0.1, 0.2)],
  AWAKENING:    [new THREE.Color(0.05, 0.85, 0.45), new THREE.Color(0.3, 0.9, 1.0), new THREE.Color(0.7, 0.2, 1.0)],
};

// ─── CLOCK & STATE ───────────────────────────────────────────────────────────
const clock = new THREE.Clock();
let time = 0;
let frameCount = 0;
let moodUpdateTimer = 0;
let cameraOrbitAngle = 0;

// Intro fade-in
let introTimer = 0;
const INTRO_DURATION = 2.5;

// Camera auto-orbit
let camOrbit = { x: 0, y: 0 };
let camTarget = { x: 0, y: 0 };

// Pre-response illusion — slime occasionally moves BEFORE pointer arrives
let anticipationTimer = 0;
let anticipationPhase = 0;

// ─── RESIZE ──────────────────────────────────────────────────────────────────
function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', onResize, { passive: true });

// Visibility API — pause when hidden to save battery
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clock.stop(); else clock.start();
});

// ─── MAIN LOOP ───────────────────────────────────────────────────────────────
function animate() {
  requestAnimationFrame(animate);
  
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, 0.05); // cap at 50ms (20fps floor)
  time += dt;
  frameCount++;
  
  const fps = perf.tick();
  
  // Update systems
  input.update(dt, personality);
  personality.update(dt, input.getState());
  
  // Intro fade-in
  introTimer = Math.min(introTimer + dt, INTRO_DURATION);
  uniforms.uOpacity.value = lerp(0, 1, Math.pow(introTimer / INTRO_DURATION, 0.5));
  
  // Anticipation — slime pre-responds to cursor movement
  anticipationTimer += dt;
  if (anticipationTimer > 3 + Math.random() * 5) {
    anticipationTimer = 0;
    anticipationPhase = Math.random() * Math.PI * 2;
  }
  
  // ── Uniform updates ──
  uniforms.uTime.value = time;
  uniforms.uMorphFactor.value = lerp(uniforms.uMorphFactor.value, personality.getMorphFactor(), 0.05);
  uniforms.uClickPulse.value = input.clickPulse;
  uniforms.uClickPoint.value.set(input.clickPoint.x, input.clickPoint.y, input.clickPoint.z);
  uniforms.uDragStretch.value = input.dragStretch;
  uniforms.uDragDir.value.set(input.dragDir.x, input.dragDir.y, input.dragDir.z);
  uniforms.uLongPress.value = input.longPress;
  uniforms.uZoomLevel.value = input.zoomLevel;
  uniforms.uPersonality.value = personality.priorKnowledge;
  uniforms.uGlitch.value = lerp(uniforms.uGlitch.value, personality.getGlitchFactor(), 0.1);
  uniforms.uPointer.value.set(input.pointer.nx, input.pointer.ny);
  
  // ── Color mood transition ──
  const targetColors = moodColors[personality.mood] || moodColors['AWAKENING'];
  uniforms.uColorA.value.lerp(targetColors[0], dt * 0.4);
  uniforms.uColorB.value.lerp(targetColors[1], dt * 0.4);
  uniforms.uColorC.value.lerp(targetColors[2], dt * 0.4);
  
  // ── Slime rotation — gentle auto-spin + pointer influence ──
  const targetRotY = input.pointer.nx * 0.3 + Math.sin(time * 0.1) * 0.15;
  const targetRotX = -input.pointer.ny * 0.2 + Math.cos(time * 0.13) * 0.1;
  slime.rotation.y = lerp(slime.rotation.y, targetRotY, 0.025);
  slime.rotation.x = lerp(slime.rotation.x, targetRotX, 0.025);
  // Long press makes it rotate faster (intelligent agitation)
  slime.rotation.z += dt * (0.08 + input.longPress * 0.3);
  
  // ── Camera breathing orbit ──
  const camTargetY = Math.sin(time * 0.07) * 0.15 + input.pointer.ny * -0.1;
  const camTargetX = Math.cos(time * 0.09) * 0.1 + input.pointer.nx * 0.1;
  camera.position.x = lerp(camera.position.x, camTargetX, 0.02);
  camera.position.y = lerp(camera.position.y, camTargetY, 0.02);
  // Zoom effect from pinch/scroll
  camera.position.z = lerp(camera.position.z, 4.5 - input.zoomLevel * 2.8, 0.05);
  camera.lookAt(0, 0, 0);
  
  // ── Particles drift ──
  if (particles) {
    particles.rotation.y += dt * 0.04;
    particles.rotation.x += dt * 0.02;
    // Opacity reacts to mood
    particles.material.opacity = lerp(
      particles.material.opacity,
      personality.moodIndex === 7 ? 0.05 : 0.3, // dormant = barely visible
      0.05
    );
  }
  
  // ── Custom cursor ──
  targetCursorX = lerp(targetCursorX, input.pointer.x, 0.18);
  targetCursorY = lerp(targetCursorY, input.pointer.y, 0.18);
  cursorEl.style.left = targetCursorX + 'px';
  cursorEl.style.top = targetCursorY + 'px';
  // Cursor reacts to click
  const cursorScale = 1 + input.clickPulse * 2.5;
  const cursorGlow = input.longPress * 30;
  cursorEl.style.transform = `translate(-50%, -50%) scale(${cursorScale})`;
  cursorEl.style.boxShadow = `0 0 ${20 + cursorGlow}px rgba(120,255,180,0.8), 0 0 ${40 + cursorGlow*2}px rgba(120,255,180,0.4)`;
  
  // ── Mood text ──
  moodUpdateTimer += dt;
  if (moodUpdateTimer > 1.5) {
    moodUpdateTimer = 0;
    moodEl.textContent = personality.getMoodText();
    moodEl.style.opacity = personality.ignoreInput ? '0.8' : '0.4';
    // Color reacts to mood
    const mc = targetColors[1];
    moodEl.style.color = `rgba(${Math.floor(mc.r*255)},${Math.floor(mc.g*255)},${Math.floor(mc.b*255)},0.6)`;
  }
  
  // ── FPS counter ──
  if (frameCount % 30 === 0) {
    fpsEl.textContent = perf.tier === 'low' ? `${fps}fps · LOW` : `${fps}fps`;
  }
  
  renderer.render(scene, camera);
}

// Boot
animate();

// First interaction hint
setTimeout(() => {
  if (moodEl) moodEl.textContent = 'TOUCH ME';
}, 3000);
