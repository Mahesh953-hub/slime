// Adaptive quality system for low-end device survival
export class PerformanceMonitor {
  constructor() {
    this.fps = 60;
    this.frameTime = 16;
    this.samples = [];
    this.maxSamples = 30;
    this.last = performance.now();
    this.tier = this._detectTier();
    this.quality = this.tier === 'low' ? 0.4 : this.tier === 'mid' ? 0.7 : 1.0;
    this.segmentsMap = { low: 32, mid: 64, high: 96 };
    this.segments = this.segmentsMap[this.tier];
    this.pixelRatio = this._safePixelRatio();
  }

  _detectTier() {
    const gl = document.createElement('canvas').getContext('webgl');
    if (!gl) return 'low';
    const renderer = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = renderer ? gl.getParameter(renderer.UNMASKED_RENDERER_WEBGL).toLowerCase() : '';
    // Detect low-end GPU strings
    if (/intel hd|mesa|llvmpipe|swiftshader|mali-4|mali-t|adreno 3|adreno 4/.test(gpu)) return 'low';
    if (/adreno 5|adreno 6|mali-g5|mali-g7|apple a1[0-3]/.test(gpu)) return 'mid';
    // Also check device memory if available
    if (navigator.deviceMemory && navigator.deviceMemory < 2) return 'low';
    if (navigator.deviceMemory && navigator.deviceMemory < 4) return 'mid';
    return 'high';
  }

  _safePixelRatio() {
    const base = Math.min(window.devicePixelRatio || 1, 2);
    if (this.tier === 'low') return Math.min(base, 1.0);
    if (this.tier === 'mid') return Math.min(base, 1.5);
    return base;
  }

  tick() {
    const now = performance.now();
    const dt = now - this.last;
    this.last = now;
    this.samples.push(dt);
    if (this.samples.length > this.maxSamples) this.samples.shift();
    const avg = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
    this.fps = Math.round(1000 / avg);
    this.frameTime = avg;

    // Adaptive quality degradation
    if (this.fps < 25 && this.quality > 0.3) {
      this.quality = Math.max(0.3, this.quality - 0.05);
    } else if (this.fps > 50 && this.quality < 1.0) {
      this.quality = Math.min(1.0, this.quality + 0.01);
    }
    return this.fps;
  }
}

// Smooth lerp utility
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const smoothstep = (t) => t * t * (3 - 2 * t);
