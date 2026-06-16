// Input handler — mouse, touch, pinch, all gestures
import { lerp, clamp, smoothstep } from './performance.js';

export class InteractionHandler {
  constructor(canvas) {
    this.canvas = canvas;
    
    // Pointer state
    this.pointer = { x: 0, y: 0, nx: 0, ny: 0 }; // nx/ny = normalized -1 to 1
    this.prevPointer = { x: 0, y: 0 };
    this.isDown = false;
    this.downTime = 0;
    this.downStart = 0;
    
    // Interaction metrics
    this.clickCount = 0;
    this.dragAmount = 0;
    this.longPressCount = 0;
    
    // Smooth state values (lerped in update)
    this.clickPulse = 0;
    this.clickPoint = { x: 0, y: 0, z: 0 };
    this.dragStretch = 0;
    this.dragDir = { x: 0, y: 0, z: 0 };
    this.longPress = 0;
    this.zoomLevel = 0;
    this.velocity = { x: 0, y: 0 };
    
    // Zoom pinch
    this.pinchDist = 0;
    this.touches = [];
    
    // Raw targets for smooth interpolation
    this._targetClickPulse = 0;
    this._targetDragStretch = 0;
    this._targetLongPress = 0;
    this._targetZoom = 0;
    this._targetDragDir = { x: 0, y: 0, z: 0 };
    
    // Elastic drag — resistance + overshoot
    this._dragResistance = 0;
    this._dragSnapTimer = 0;
    this._snapActive = false;
    
    this._bind();
  }

  _bind() {
    const c = this.canvas;
    c.addEventListener('mousemove', this._onMove.bind(this), { passive: true });
    c.addEventListener('mousedown', this._onDown.bind(this), { passive: true });
    c.addEventListener('mouseup', this._onUp.bind(this), { passive: true });
    c.addEventListener('mouseleave', this._onUp.bind(this), { passive: true });
    c.addEventListener('touchstart', this._onTouchStart.bind(this), { passive: true });
    c.addEventListener('touchmove', this._onTouchMove.bind(this), { passive: true });
    c.addEventListener('touchend', this._onTouchEnd.bind(this), { passive: true });
    c.addEventListener('wheel', this._onWheel.bind(this), { passive: true });
    c.addEventListener('contextmenu', e => e.preventDefault());
  }

  _normalizeCoords(x, y) {
    return {
      nx: (x / this.canvas.clientWidth) * 2 - 1,
      ny: -((y / this.canvas.clientHeight) * 2 - 1)
    };
  }

  _onMove(e) {
    const dx = e.clientX - this.pointer.x;
    const dy = e.clientY - this.pointer.y;
    this.velocity.x = dx;
    this.velocity.y = dy;
    this.prevPointer.x = this.pointer.x;
    this.prevPointer.y = this.pointer.y;
    this.pointer.x = e.clientX;
    this.pointer.y = e.clientY;
    const { nx, ny } = this._normalizeCoords(e.clientX, e.clientY);
    this.pointer.nx = nx;
    this.pointer.ny = ny;
    
    if (this.isDown) {
      const speed = Math.sqrt(dx * dx + dy * dy);
      this.dragAmount += speed * 0.01;
      const len = speed + 0.001;
      this._targetDragDir.x = dx / len;
      this._targetDragDir.y = dy / len;
      this._targetDragDir.z = 0;
      // Drag stretch proportional to speed
      this._targetDragStretch = clamp(speed * 0.04, 0, 1.5);
      // Resistance — random chance to refuse following
      if (Math.random() < 0.02) {
        this._dragResistance = 0.5 + Math.random() * 0.5;
      }
    }
  }

  _onDown(e) {
    this.isDown = true;
    this.downStart = performance.now();
    const { nx, ny } = this._normalizeCoords(e.clientX, e.clientY);
    // Map 2D click to approximate 3D point on sphere
    this.clickPoint.x = nx * 1.2;
    this.clickPoint.y = ny * 1.2;
    this.clickPoint.z = Math.sqrt(Math.max(0, 1 - nx*nx - ny*ny));
    
    // Random behavior: violent splash vs gentle absorption
    if (Math.random() < 0.4) {
      this._targetClickPulse = 1.5 + Math.random() * 0.5; // violent
    } else {
      this._targetClickPulse = 0.4 + Math.random() * 0.4; // gentle
    }
    this.clickCount++;
  }

  _onUp(e) {
    if (!this.isDown) return;
    this.isDown = false;
    const held = (performance.now() - this.downStart) / 1000;
    
    if (held > 0.5) {
      this.longPressCount++;
    }
    
    // Snap-back elastic
    if (this._targetDragStretch > 0.3) {
      this._snapActive = true;
      this._dragSnapTimer = 0.4;
    }
    
    this._targetDragStretch = 0;
    this._targetLongPress = 0;
  }

  _onTouchStart(e) {
    this.touches = Array.from(e.touches);
    if (this.touches.length === 1) {
      const t = this.touches[0];
      this._onDown({ clientX: t.clientX, clientY: t.clientY });
    } else if (this.touches.length === 2) {
      this.pinchDist = this._getPinchDist(e.touches);
    }
  }

  _onTouchMove(e) {
    this.touches = Array.from(e.touches);
    if (this.touches.length === 1) {
      this._onMove({ clientX: this.touches[0].clientX, clientY: this.touches[0].clientY });
    } else if (this.touches.length === 2) {
      const d = this._getPinchDist(e.touches);
      const delta = (d - this.pinchDist) / window.innerWidth;
      this._targetZoom = clamp(this._targetZoom + delta * 2.0, 0, 1);
      this.pinchDist = d;
    }
  }

  _onTouchEnd(e) {
    this.touches = Array.from(e.touches);
    if (this.touches.length === 0) {
      this._onUp({});
    }
  }

  _getPinchDist(touches) {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }

  _onWheel(e) {
    const delta = e.deltaY * -0.001;
    this._targetZoom = clamp(this._targetZoom + delta, 0, 1);
  }

  update(dt, personality) {
    // Long press grows over time
    if (this.isDown) {
      this.downTime += dt;
      if (this.downTime > 0.5) {
        this._targetLongPress = clamp((this.downTime - 0.5) / 2.0, 0, 1);
      }
    } else {
      this.downTime = 0;
    }

    // Personality: mirror mode inverts drag direction
    const mirrorFactor = personality.mirrorMode ? -1 : 1;
    
    // Fake lag — delays response
    const lagMult = personality.fakeLagActive ? (1 - personality.fakeLagIntensity * 0.7) : 1;
    
    // Personality: ignore input
    const ignoreMult = personality.ignoreInput ? 0 : 1;

    // Snap elastic overshoot
    if (this._snapActive) {
      this._dragSnapTimer -= dt;
      const snapT = 1 - clamp(this._dragSnapTimer / 0.4, 0, 1);
      this._targetDragStretch = Math.sin(snapT * Math.PI * 2) * 0.3 * (1 - snapT);
      if (this._dragSnapTimer <= 0) {
        this._snapActive = false;
        this._targetDragStretch = 0;
      }
    }

    // Smooth lerp toward targets
    const lerpSpeed = 0.12 * lagMult;
    this.clickPulse = lerp(this.clickPulse, this._targetClickPulse, 0.15);
    this._targetClickPulse = lerp(this._targetClickPulse, 0, dt * 2.5);
    
    this.dragStretch = lerp(this.dragStretch, this._targetDragStretch * ignoreMult * lagMult, 0.1);
    this.dragDir.x = lerp(this.dragDir.x, this._targetDragDir.x * mirrorFactor, lerpSpeed);
    this.dragDir.y = lerp(this.dragDir.y, this._targetDragDir.y * mirrorFactor, lerpSpeed);
    this.dragDir.z = lerp(this.dragDir.z, this._targetDragDir.z, lerpSpeed);
    
    this.longPress = lerp(this.longPress, this._targetLongPress * ignoreMult, 0.08);
    this.zoomLevel = lerp(this.zoomLevel, this._targetZoom, 0.06);
    this._targetZoom = lerp(this._targetZoom, 0, dt * 0.3); // zoom decays
    
    // Drag resistance randomly spikes
    this._dragResistance = lerp(this._dragResistance, 0, dt * 2);
  }

  getState() {
    return {
      clickCount: this.clickCount,
      dragAmount: this.dragAmount,
      longPressCount: this.longPressCount
    };
  }
}
