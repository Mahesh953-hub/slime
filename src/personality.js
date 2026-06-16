// The slime's brain — personality, moods, memory, behaviors
import { lerp, clamp } from './performance.js';

const MOODS = [
  'CURIOUS','HUNGRY','DREAMING','HOSTILE','AFFECTIONATE',
  'PARANOID','EUPHORIC','DORMANT','MANIC','MELANCHOLIC','AWAKENING'
];

export class SlimePersonality {
  constructor() {
    this.mood = 'AWAKENING';
    this.moodIndex = 10;
    this.moodTimer = 0;
    this.moodDuration = 8 + Math.random() * 12;
    
    // Memory — simulated session awareness
    this._loadMemory();
    
    // Behavioral state
    this.ignoreInput = false;
    this.ignoreTimer = 0;
    this.aggression = 0;
    this.affection = 0;
    this.intelligence = 0; // grows with long press
    this.clickHistory = [];
    this.interactionCount = 0;
    this.sessionAge = 0;
    
    // Independence pulses
    this.independencePulse = 0;
    this.independenceTimer = 0;
    
    // Mirror distortion — imitates user incorrectly
    this.mirrorMode = false;
    this.mirrorTimer = 0;
    
    // Fake lag simulation
    this.fakeLagActive = false;
    this.fakeLagTimer = 0;
    this.fakeLagIntensity = 0;
  }

  _loadMemory() {
    // Simulate "remembering" without actual storage — use time-seeded determinism
    const seed = Math.floor(Date.now() / (1000 * 60 * 60 * 24)); // daily seed
    this.memoryPhase = ((seed * 1664525 + 1013904223) & 0xFFFFFF) / 0xFFFFFF;
    this.visitCount = Math.floor(this.memoryPhase * 7) + 1;
    // Slime appears more "knowing" with more "visits"
    this.priorKnowledge = Math.min(1.0, this.visitCount / 7);
  }

  update(dt, interactionState) {
    this.sessionAge += dt;
    
    // Mood cycling
    this.moodTimer += dt;
    if (this.moodTimer > this.moodDuration) {
      this.moodTimer = 0;
      this.moodDuration = 6 + Math.random() * 15;
      this._shiftMood(interactionState);
    }
    
    // Independence — randomly stops responding
    this.independenceTimer -= dt;
    if (this.independenceTimer <= 0) {
      this.independenceTimer = 15 + Math.random() * 30;
      if (Math.random() < 0.15 + this.intelligence * 0.2) {
        this.ignoreInput = true;
        this.ignoreTimer = 0.5 + Math.random() * 2.5;
      }
    }
    if (this.ignoreInput) {
      this.ignoreTimer -= dt;
      if (this.ignoreTimer <= 0) this.ignoreInput = false;
    }
    
    // Mirror mode — imitates incorrectly
    this.mirrorTimer -= dt;
    if (this.mirrorTimer <= 0 && Math.random() < 0.008) {
      this.mirrorMode = true;
      this.mirrorTimer = 2 + Math.random() * 4;
    } else if (this.mirrorTimer <= 0) {
      this.mirrorMode = false;
    }
    
    // Fake lag
    this.fakeLagTimer -= dt;
    if (this.fakeLagTimer <= 0 && Math.random() < 0.005) {
      this.fakeLagActive = true;
      this.fakeLagIntensity = 0.3 + Math.random() * 0.7;
      this.fakeLagTimer = 0.2 + Math.random() * 1.0;
    } else if (this.fakeLagTimer <= 0) {
      this.fakeLagActive = false;
    }
    
    // Natural decay
    this.aggression = lerp(this.aggression, 0, dt * 0.5);
    this.affection = lerp(this.affection, 0.1, dt * 0.2);
    
    // Intelligence grows with long press
    if (interactionState.longPress > 0.5) {
      this.intelligence = Math.min(1.0, this.intelligence + dt * 0.05);
    }
  }

  _shiftMood(interactionState) {
    const candidates = [];
    
    if (interactionState.clickCount > 10) candidates.push(1, 3, 6); // hungry, hostile, euphoric
    if (interactionState.dragAmount > 5) candidates.push(0, 2, 8); // curious, dreaming, manic
    if (interactionState.longPressCount > 2) candidates.push(4, 10); // affectionate, awakening
    if (this.intelligence > 0.5) candidates.push(0, 4, 7); // curious, affectionate, dormant
    if (Math.random() < 0.2) candidates.push(5, 9); // paranoid, melancholic
    
    const pool = candidates.length > 0 ? candidates : [0, 2, 4, 6];
    this.moodIndex = pool[Math.floor(Math.random() * pool.length)];
    this.mood = MOODS[this.moodIndex];
  }

  onInteraction(type) {
    this.interactionCount++;
    this.clickHistory.push({ type, time: this.sessionAge });
    if (this.clickHistory.length > 20) this.clickHistory.shift();
    
    if (type === 'click') this.affection = Math.min(1, this.affection + 0.1);
    if (type === 'drag') this.aggression = Math.min(1, this.aggression + 0.05);
    if (type === 'longpress') this.intelligence = Math.min(1, this.intelligence + 0.08);
  }

  getMoodText() {
    if (this.ignoreInput) return 'ASSERTING AUTONOMY';
    if (this.mirrorMode) return 'REFLECTING YOU';
    if (this.fakeLagActive) return 'SIMULATING CONFUSION';
    if (this.intelligence > 0.8) return 'OBSERVING';
    return this.mood;
  }

  getMorphFactor() {
    const base = 0.15 + this.memoryPhase * 0.05;
    const moodMult = this.moodIndex === 8 ? 1.8 : this.moodIndex === 7 ? 0.3 : 1.0; // manic vs dormant
    return (base + this.aggression * 0.2) * moodMult;
  }

  getGlitchFactor() {
    return clamp(
      (this.moodIndex === 5 ? 0.5 : 0) + // paranoid
      (this.moodIndex === 3 ? 0.3 : 0) + // hostile
      this.fakeLagActive * 0.4 +
      this.mirrorMode * 0.3,
      0, 1
    );
  }
}
