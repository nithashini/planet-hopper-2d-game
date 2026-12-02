/**
 * Planet Hopper — Space G0185 Core
 * 2D HTML5 Canvas Gravity Platformer Engine
 */

'use strict';

// ============================================================================
// 1. CANVAS & CORE CONFIGURATION
// ============================================================================
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

const WORLD_WIDTH = 1200;
const WORLD_HEIGHT = 720;

const GAME_STATES = Object.freeze({
  MENU: 'MENU',
  LEVEL_SELECT: 'LEVEL_SELECT',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  LEVEL_COMPLETE: 'LEVEL_COMPLETE',
  GAME_OVER: 'GAME_OVER',
  VICTORY: 'VICTORY'
});

const game = {
  state: GAME_STATES.MENU,
  currentLevelIndex: 0,
  score: 0,
  levelScore: 0,
  lives: 3,
  maxLives: 3,
  timeLeft: 90,
  elapsed: 0,
  soundEnabled: true,
  shakeTime: 0,
  shakeMagnitude: 0
};

// ============================================================================
// 2. WEB AUDIO SYNTHESIZER
// ============================================================================
class SoundController {
  constructor() {
    this.ctx = null;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  playTone({ type = 'sine', startFreq = 440, endFreq = 440, duration = 0.2, volume = 0.2, delay = 0 }) {
    if (!game.soundEnabled || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), now);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playJump(chargeRatio = 0.5) {
    this.playTone({
      type: 'triangle',
      startFreq: 210 + chargeRatio * 240,
      endFreq: 660 + chargeRatio * 380,
      duration: 0.22,
      volume: 0.24
    });
  }

  playLand() {
    this.playTone({
      type: 'sine',
      startFreq: 170,
      endFreq: 65,
      duration: 0.14,
      volume: 0.22
    });
  }

  playStar() {
    this.playTone({ type: 'sine', startFreq: 587.33, endFreq: 587.33, duration: 0.1, volume: 0.18, delay: 0 });
    this.playTone({ type: 'sine', startFreq: 880, endFreq: 880, duration: 0.16, volume: 0.2, delay: 0.07 });
  }

  playHit() {
    this.playTone({
      type: 'sawtooth',
      startFreq: 220,
      endFreq: 48,
      duration: 0.35,
      volume: 0.28
    });
  }

  playVictory() {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, idx) => {
      this.playTone({
        type: 'triangle',
        startFreq: freq,
        endFreq: freq,
        duration: 0.25,
        volume: 0.2,
        delay: idx * 0.11
      });
    });
  }
}

const sounds = new SoundController();

// ============================================================================
// 3. SPACE BACKGROUND, NEBULA, STARFIELD & PARTICLES
// ============================================================================
const STAR_COLORS = ['#ffffff', '#bae6fd', '#fde68a', '#c7d2fe', '#fbcfe8'];

const bgStars = Array.from({ length: 190 }, () => ({
  x: Math.random() * WORLD_WIDTH,
  y: Math.random() * WORLD_HEIGHT,
  radius: Math.random() * 1.9 + 0.35,
  alpha: Math.random() * 0.65 + 0.25,
  phase: Math.random() * Math.PI * 2,
  twinkleRate: Math.random() * 2.2 + 0.8,
  depth: Math.random() * 0.7 + 0.3,
  color: STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)]
}));

const shootingStars = [];
let shootingStarTimer = 2.5;

const particles = [];
const MAX_PARTICLES = 240;
const shockwaves = [];

function spawnShockwave(x, y, maxRadius = 60, color = '#38bdf8') {
  shockwaves.push({
    x,
    y,
    radius: 8,
    maxRadius,
    color,
    life: 1
  });
}

function createBackdropLayer() {
  const offscreen = document.createElement('canvas');
  offscreen.width = WORLD_WIDTH;
  offscreen.height = WORLD_HEIGHT;
  const octx = offscreen.getContext('2d');

  // Deep space gradient
  const baseGrad = octx.createRadialGradient(
    WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.45, 90,
    WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.5, WORLD_WIDTH * 0.85
  );
  baseGrad.addColorStop(0, '#0f1942');
  baseGrad.addColorStop(0.55, '#070b22');
  baseGrad.addColorStop(1, '#03050f');
  octx.fillStyle = baseGrad;
  octx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  // Soft nebula clouds
  const nebulae = [
    { x: 240, y: 180, r: 280, c1: 'rgba(56, 189, 248, 0.12)', c2: 'rgba(56, 189, 248, 0)' },
    { x: 930, y: 220, r: 320, c1: 'rgba(139, 92, 246, 0.14)', c2: 'rgba(139, 92, 246, 0)' },
    { x: 620, y: 560, r: 300, c1: 'rgba(244, 114, 182, 0.09)', c2: 'rgba(244, 114, 182, 0)' }
  ];

  nebulae.forEach((n) => {
    const grad = octx.createRadialGradient(n.x, n.y, 10, n.x, n.y, n.r);
    grad.addColorStop(0, n.c1);
    grad.addColorStop(1, n.c2);
    octx.fillStyle = grad;
    octx.beginPath();
    octx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
    octx.fill();
  });

  return offscreen;
}

const backdropCanvas = createBackdropLayer();

function spawnBurst(x, y, color, count = 16, speedMin = 40, speedMax = 180) {
  for (let i = 0; i < count; i++) {
    if (particles.length >= MAX_PARTICLES) particles.shift();
    const angle = Math.random() * Math.PI * 2;
    const speed = speedMin + Math.random() * (speedMax - speedMin);
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      color,
      radius: Math.random() * 2.8 + 1.2,
      life: 1,
      decay: Math.random() * 1.4 + 1.1
    });
  }
}

function spawnDirectionalSpark(x, y, angle, color = '#38bdf8') {
  if (particles.length >= MAX_PARTICLES) particles.shift();
  const spread = (Math.random() - 0.5) * 0.55;
  const speed = 35 + Math.random() * 75;
  particles.push({
    x,
    y,
    vx: -Math.cos(angle + spread) * speed,
    vy: -Math.sin(angle + spread) * speed,
    color,
    radius: Math.random() * 2.1 + 1,
    life: 0.55,
    decay: 2.1
  });
}

function updateBackground(dt) {
  shootingStarTimer -= dt;
  if (shootingStarTimer <= 0) {
    shootingStarTimer = 3.5 + Math.random() * 4.5;
    shootingStars.push({
      x: Math.random() * WORLD_WIDTH * 0.8 + WORLD_WIDTH * 0.1,
      y: Math.random() * WORLD_HEIGHT * 0.35,
      vx: -380 - Math.random() * 220,
      vy: 140 + Math.random() * 120,
      life: 1,
      length: 55 + Math.random() * 45
    });
  }

  for (let i = shootingStars.length - 1; i >= 0; i--) {
    const s = shootingStars[i];
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt * 1.4;
    if (s.life <= 0) shootingStars.splice(i, 1);
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= p.decay * dt;
    if (p.life <= 0) particles.splice(i, 1);
  }

  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const sw = shockwaves[i];
    sw.life -= dt * 2.2;
    sw.radius += (sw.maxRadius - sw.radius) * Math.min(1, dt * 8);
    if (sw.life <= 0) shockwaves.splice(i, 1);
  }
}

function drawBackground(renderCtx) {
  renderCtx.drawImage(backdropCanvas, 0, 0);

  for (let i = 0; i < bgStars.length; i++) {
    const st = bgStars[i];
    const twinkle = 0.55 + 0.45 * Math.sin(game.elapsed * st.twinkleRate + st.phase);
    renderCtx.globalAlpha = st.alpha * twinkle;
    renderCtx.fillStyle = st.color;
    renderCtx.beginPath();
    renderCtx.arc(st.x, st.y, st.radius, 0, Math.PI * 2);
    renderCtx.fill();
  }
  renderCtx.globalAlpha = 1;

  for (let i = 0; i < shootingStars.length; i++) {
    const s = shootingStars[i];
    const mag = Math.hypot(s.vx, s.vy);
    const tx = s.x - (s.vx / mag) * s.length;
    const ty = s.y - (s.vy / mag) * s.length;

    const grad = renderCtx.createLinearGradient(s.x, s.y, tx, ty);
    grad.addColorStop(0, `rgba(224, 242, 254, ${s.life})`);
    grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    renderCtx.strokeStyle = grad;
    renderCtx.lineWidth = 2;
    renderCtx.beginPath();
    renderCtx.moveTo(s.x, s.y);
    renderCtx.lineTo(tx, ty);
    renderCtx.stroke();
  }
}

function drawParticles(renderCtx) {
  for (let i = 0; i < shockwaves.length; i++) {
    const sw = shockwaves[i];
    renderCtx.save();
    renderCtx.globalAlpha = Math.max(0, sw.life * 0.7);
    renderCtx.strokeStyle = sw.color;
    renderCtx.lineWidth = 2.5;
    renderCtx.beginPath();
    renderCtx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
    renderCtx.stroke();
    renderCtx.restore();
  }

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    renderCtx.globalAlpha = Math.max(0, p.life);
    renderCtx.fillStyle = p.color;
    renderCtx.beginPath();
    renderCtx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    renderCtx.fill();
  }
  renderCtx.globalAlpha = 1;
}

// ============================================================================
// 4. ASTRONAUT PLAYER CHARACTER
// ============================================================================
const PHYSICS = Object.freeze({
  GRAVITY_G: 2100,
  MAX_CHARGE_TIME: 1.35,
  MIN_JUMP_SPEED: 300,
  MAX_JUMP_SPEED: 680,
  WALK_SPEED: 2.35,
  RCS_THRUST: 260,
  RCS_DRAIN_RATE: 34,
  RCS_RECHARGE_RATE: 55
});

class Astronaut {
  constructor() {
    this.radius = 13;
    this.reset();
  }

  reset() {
    this.x = WORLD_WIDTH * 0.2;
    this.y = WORLD_HEIGHT * 0.5;
    this.vx = 0;
    this.vy = 0;
    this.state = 'GROUNDED';
    this.onPlanet = null;
    this.lastSafePlanet = null;
    this.lastSafeAngle = -Math.PI / 2;
    this.angleOnPlanet = -Math.PI / 2;
    this.aimAngle = -Math.PI / 2;
    this.facing = 1;
    this.isCharging = false;
    this.chargeTimer = 0;
    this.rcsFuel = 100;
    this.rcsActive = false;
    this.invulnTimer = 0;
    this.launchGraceTimer = 0;
    this.walkPhase = 0;
    this.trail = [];
  }

  launch() {
    if (this.state !== 'GROUNDED') return;
    const chargeRatio = Math.max(0.18, Math.min(1, this.chargeTimer / PHYSICS.MAX_CHARGE_TIME));
    const speed = PHYSICS.MIN_JUMP_SPEED + (PHYSICS.MAX_JUMP_SPEED - PHYSICS.MIN_JUMP_SPEED) * chargeRatio;

    // Preserve moving planet momentum slightly so orbiting jumps feel natural
    const planetVx = this.onPlanet ? (this.onPlanet.x - this.onPlanet.prevX) * 20 : 0;
    const planetVy = this.onPlanet ? (this.onPlanet.y - this.onPlanet.prevY) * 20 : 0;

    this.vx = Math.cos(this.aimAngle) * speed + planetVx * 0.25;
    this.vy = Math.sin(this.aimAngle) * speed + planetVy * 0.25;
    this.state = 'FLYING';
    this.onPlanet = null;
    this.isCharging = false;
    this.chargeTimer = 0;
    this.launchGraceTimer = 0.08;

    sounds.playJump(chargeRatio);
    spawnBurst(this.x, this.y, '#38bdf8', 14, 30, 140);
    triggerScreenShake(3.5, 0.12);
  }

  update(dt) {
    if (this.state === 'DEAD') return;

    this.updateControls(dt);

    if (this.state === 'FLYING') {
      if (this.launchGraceTimer > 0) {
        this.launchGraceTimer = Math.max(0, this.launchGraceTimer - dt);
      }

      const nextVel = applyAllPlanetGravity(this.x, this.y, this.vx, this.vy, dt);
      this.vx = nextVel.vx;
      this.vy = nextVel.vy;

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      this.trail.push({ x: this.x, y: this.y });
      if (this.trail.length > 28) this.trail.shift();

      if (Math.hypot(this.vx, this.vy) > 10) {
        this.aimAngle = Math.atan2(this.vy, this.vx);
      }

      if (this.launchGraceTimer <= 0 && this.checkPlanetCollisions()) {
        return;
      }

      this.checkVoidBoundary();
    }
  }

  drawAimTrajectory(renderCtx) {
    if (this.state !== 'GROUNDED') return;

    const chargeRatio = this.isCharging
      ? Math.max(0.18, Math.min(1, this.chargeTimer / PHYSICS.MAX_CHARGE_TIME))
      : 0.45;
    const simSpeed = PHYSICS.MIN_JUMP_SPEED + (PHYSICS.MAX_JUMP_SPEED - PHYSICS.MIN_JUMP_SPEED) * chargeRatio;

    let sx = this.x;
    let sy = this.y;
    const planetVx = this.onPlanet ? (this.onPlanet.x - this.onPlanet.prevX) * 20 : 0;
    const planetVy = this.onPlanet ? (this.onPlanet.y - this.onPlanet.prevY) * 20 : 0;
    let svx = Math.cos(this.aimAngle) * simSpeed + planetVx * 0.25;
    let svy = Math.sin(this.aimAngle) * simSpeed + planetVy * 0.25;

    renderCtx.save();
    const steps = this.isCharging ? 20 : 12;
    const stepDt = 0.045;

    for (let i = 1; i <= steps; i++) {
      const next = applyAllPlanetGravity(sx, sy, svx, svy, stepDt);
      svx = next.vx;
      svy = next.vy;
      sx += svx * stepDt;
      sy += svy * stepDt;

      const alpha = (1 - i / (steps + 2)) * (this.isCharging ? 0.9 : 0.48);
      renderCtx.fillStyle = this.isCharging
        ? `rgba(251, 113, 133, ${alpha})`
        : `rgba(56, 189, 248, ${alpha})`;
      renderCtx.beginPath();
      renderCtx.arc(sx, sy, this.isCharging ? 3.2 : 2.3, 0, Math.PI * 2);
      renderCtx.fill();
    }
    renderCtx.restore();
  }

  attachToPlanet(planet, angle = -Math.PI / 2) {
    this.onPlanet = planet;
    this.lastSafePlanet = planet;
    this.lastSafeAngle = angle;
    this.state = 'GROUNDED';
    this.vx = 0;
    this.vy = 0;
    this.angleOnPlanet = angle;
    this.aimAngle = angle;
    this.isCharging = false;
    this.chargeTimer = 0;
    this.rcsActive = false;
    this.trail = [];
    this.syncPositionToPlanet();
  }

  syncPositionToPlanet() {
    if (!this.onPlanet) return;
    const dist = this.onPlanet.radius + this.radius;
    this.x = this.onPlanet.x + Math.cos(this.angleOnPlanet) * dist;
    this.y = this.onPlanet.y + Math.sin(this.angleOnPlanet) * dist;
  }

  landOn(planet, landingAngle) {
    sounds.playLand();
    const burstColor = planet.isDestination ? '#fbbf24' : planet.color;
    spawnBurst(this.x, this.y, burstColor, 16, 40, 160);
    spawnShockwave(this.x, this.y, 44, burstColor);

    if (!planet.visited && !planet.isDestination) {
      planet.visited = true;
      if (typeof awardPlanetDiscovery === 'function') {
        awardPlanetDiscovery(planet);
      }
    }

    this.attachToPlanet(planet, landingAngle);

    if (planet.isDestination && typeof handleLevelComplete === 'function') {
      handleLevelComplete();
    }
  }

  checkPlanetCollisions() {
    for (let i = 0; i < planets.length; i++) {
      const planet = planets[i];
      const dx = this.x - planet.x;
      const dy = this.y - planet.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= planet.radius + this.radius) {
        const landingAngle = Math.atan2(dy, dx);
        this.landOn(planet, landingAngle);
        return true;
      }
    }
    return false;
  }

  checkVoidBoundary() {
    const margin = 95;
    if (
      this.x < -margin ||
      this.x > WORLD_WIDTH + margin ||
      this.y < -margin ||
      this.y > WORLD_HEIGHT + margin
    ) {
      if (typeof handlePlayerDamage === 'function') {
        handlePlayerDamage('Drifted beyond sector navigation bounds!');
      }
      return true;
    }
    return false;
  }

  updateControls(dt) {
    if (this.state === 'DEAD') return;

    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    }

    if (this.state === 'GROUNDED' && this.onPlanet) {
      this.rcsActive = false;
      this.rcsFuel = Math.min(100, this.rcsFuel + PHYSICS.RCS_RECHARGE_RATE * dt);

      const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (moveDir !== 0 && !input.dragActive) {
        const angularSpeed = (PHYSICS.WALK_SPEED * 54) / Math.max(24, this.onPlanet.radius);
        this.angleOnPlanet += moveDir * angularSpeed * dt;
        this.aimAngle = this.angleOnPlanet;
        this.facing = moveDir;
        this.walkPhase += dt * 14;
      }

      this.syncPositionToPlanet();

      if (input.jump && !input.dragActive) {
        this.isCharging = true;
        this.chargeTimer = Math.min(PHYSICS.MAX_CHARGE_TIME, this.chargeTimer + dt);
        spawnDirectionalSpark(this.x, this.y, this.aimAngle, '#38bdf8');
      } else if (!input.jump && !input.dragActive && this.isCharging) {
        this.launch();
      }
    } else if (this.state === 'FLYING') {
      this.rcsActive = false;
      const steerDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const boostUp = input.jump ? 1 : 0;

      if ((steerDir !== 0 || boostUp !== 0) && this.rcsFuel > 0) {
        this.rcsActive = true;
        if (steerDir !== 0) {
          this.vx += steerDir * PHYSICS.RCS_THRUST * dt;
          this.facing = steerDir;
        }
        if (boostUp !== 0) {
          this.vy -= PHYSICS.RCS_THRUST * 0.85 * dt;
        }
        this.rcsFuel = Math.max(0, this.rcsFuel - PHYSICS.RCS_DRAIN_RATE * dt);
        const exhaustAngle = Math.atan2(this.vy, this.vx);
        spawnDirectionalSpark(this.x, this.y, exhaustAngle, '#34d399');
      }
    }
  }

  draw(renderCtx) {
    if (this.state === 'DEAD') return;

    // Blink during post-hit invulnerability
    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 16) % 2 === 0) {
      return;
    }

    this.drawAimTrajectory(renderCtx);

    // Flight trail
    if (this.trail.length > 1) {
      renderCtx.save();
      for (let i = 1; i < this.trail.length; i++) {
        const prev = this.trail[i - 1];
        const curr = this.trail[i];
        const ratio = i / this.trail.length;
        renderCtx.strokeStyle = `rgba(56, 189, 248, ${ratio * 0.55})`;
        renderCtx.lineWidth = 1.5 + ratio * 3;
        renderCtx.lineCap = 'round';
        renderCtx.beginPath();
        renderCtx.moveTo(prev.x, prev.y);
        renderCtx.lineTo(curr.x, curr.y);
        renderCtx.stroke();
      }
      renderCtx.restore();
    }

    renderCtx.save();
    renderCtx.translate(this.x, this.y);

    const orientationAngle = this.state === 'GROUNDED'
      ? this.angleOnPlanet + Math.PI / 2
      : this.aimAngle + Math.PI / 2;
    renderCtx.rotate(orientationAngle);

    // Thruster flame when charging jump or firing RCS
    if (this.isCharging || this.rcsActive) {
      const flicker = 6 + Math.random() * 6;
      renderCtx.fillStyle = this.isCharging ? '#fb7185' : '#38bdf8';
      renderCtx.beginPath();
      renderCtx.moveTo(-4, 11);
      renderCtx.lineTo(0, 13 + flicker);
      renderCtx.lineTo(4, 11);
      renderCtx.closePath();
      renderCtx.fill();
    }

    // Oxygen backpack
    renderCtx.fillStyle = '#64748b';
    renderCtx.beginPath();
    renderCtx.roundRect(-9, -1, 18, 12, 4);
    renderCtx.fill();

    // Antenna
    renderCtx.strokeStyle = '#94a3b8';
    renderCtx.lineWidth = 2;
    renderCtx.beginPath();
    renderCtx.moveTo(5, -8);
    renderCtx.lineTo(7, -14);
    renderCtx.stroke();
    renderCtx.fillStyle = '#38bdf8';
    renderCtx.beginPath();
    renderCtx.arc(7, -15, 2.2, 0, Math.PI * 2);
    renderCtx.fill();

    // Walking legs subtle animation
    const stride = this.state === 'GROUNDED' ? Math.sin(this.walkPhase) * 2.5 : 1.5;
    renderCtx.fillStyle = '#cbd5e1';
    renderCtx.beginPath();
    renderCtx.arc(-4.5, 10 + stride * 0.5, 3, 0, Math.PI * 2);
    renderCtx.arc(4.5, 10 - stride * 0.5, 3, 0, Math.PI * 2);
    renderCtx.fill();

    // Spacesuit torso & helmet
    renderCtx.fillStyle = '#f8fafc';
    renderCtx.beginPath();
    renderCtx.arc(0, 0, 11, 0, Math.PI * 2);
    renderCtx.fill();

    // Cyan suit collar trim
    renderCtx.strokeStyle = '#38bdf8';
    renderCtx.lineWidth = 2;
    renderCtx.beginPath();
    renderCtx.arc(0, 2, 8.5, 0.25, Math.PI - 0.25);
    renderCtx.stroke();

    // Golden helmet visor
    renderCtx.fillStyle = '#fbbf24';
    renderCtx.beginPath();
    renderCtx.ellipse(this.facing * 1.2, -3, 6.8, 4.6, 0, 0, Math.PI * 2);
    renderCtx.fill();

    // Visor highlight
    renderCtx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    renderCtx.beginPath();
    renderCtx.arc(this.facing * 1.2 + 2, -4.4, 1.7, 0, Math.PI * 2);
    renderCtx.fill();

    // Cyan space gloves
    renderCtx.fillStyle = '#38bdf8';
    renderCtx.beginPath();
    renderCtx.arc(-10, 1.5, 2.6, 0, Math.PI * 2);
    renderCtx.arc(10, 1.5, 2.6, 0, Math.PI * 2);
    renderCtx.fill();

    renderCtx.restore();
  }
}

const player = new Astronaut();

// ============================================================================
// 5. PLAYER MOVEMENT & INPUT CONTROLS
// ============================================================================
const input = {
  left: false,
  right: false,
  jump: false,
  dragActive: false,
  dragStartX: 0,
  dragStartY: 0,
  dragCurrX: 0,
  dragCurrY: 0,
  dragPower: 0,
  dragAngle: -Math.PI / 2
};

function bindInputControls() {
  window.addEventListener('keydown', (e) => {
    sounds.init();
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') input.left = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') input.right = true;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      if (game.state === GAME_STATES.PLAYING) {
        e.preventDefault();
      }
      input.jump = true;
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') input.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') input.right = false;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      input.jump = false;
    }
  });

  window.addEventListener('blur', () => {
    input.left = false;
    input.right = false;
    input.jump = false;
    input.dragActive = false;
  });

  // Canvas pointer drag-to-aim & launch
  canvas.addEventListener('pointerdown', (e) => {
    if (game.state !== GAME_STATES.PLAYING) return;
    sounds.init();
    const pos = canvasToWorld(e.clientX, e.clientY);
    if (player.state === 'GROUNDED') {
      input.dragActive = true;
      input.dragStartX = pos.x;
      input.dragStartY = pos.y;
      input.dragCurrX = pos.x;
      input.dragCurrY = pos.y;
      input.dragPower = 0.25;
      input.dragAngle = Math.atan2(pos.y - player.y, pos.x - player.x);
      player.aimAngle = input.dragAngle;
      player.isCharging = true;
      player.chargeTimer = PHYSICS.MAX_CHARGE_TIME * 0.25;
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (!input.dragActive) return;
    const pos = canvasToWorld(e.clientX, e.clientY);
    input.dragCurrX = pos.x;
    input.dragCurrY = pos.y;

    const dx = pos.x - input.dragStartX;
    const dy = pos.y - input.dragStartY;
    const dist = Math.hypot(dx, dy);

    if (dist > 10) {
      // Slingshot / pull-or-point feel: point toward cursor from player
      input.dragAngle = Math.atan2(pos.y - player.y, pos.x - player.x);
      input.dragPower = Math.min(1, Math.max(0.2, dist / 170));
    } else {
      input.dragAngle = Math.atan2(pos.y - player.y, pos.x - player.x);
      input.dragPower = 0.3;
    }
    player.aimAngle = input.dragAngle;
    player.chargeTimer = input.dragPower * PHYSICS.MAX_CHARGE_TIME;
  });

  window.addEventListener('pointerup', () => {
    if (!input.dragActive) return;
    input.dragActive = false;
    if (game.state === GAME_STATES.PLAYING && player.state === 'GROUNDED' && player.isCharging) {
      player.launch();
    } else {
      player.isCharging = false;
      player.chargeTimer = 0;
    }
  });

  // On-screen touch buttons
  const bindHoldButton = (id, keyName) => {
    const el = document.getElementById(id);
    if (!el) return;
    const press = (e) => {
      e.preventDefault();
      sounds.init();
      input[keyName] = true;
      el.classList.add('pressed');
    };
    const release = (e) => {
      if (e) e.preventDefault();
      input[keyName] = false;
      el.classList.remove('pressed');
    };
    el.addEventListener('pointerdown', press);
    el.addEventListener('pointerup', release);
    el.addEventListener('pointerleave', release);
    el.addEventListener('pointercancel', release);
  };

  bindHoldButton('touch-left', 'left');
  bindHoldButton('touch-right', 'right');
  bindHoldButton('touch-jump', 'jump');
}

bindInputControls();

// ============================================================================
// 6. PLANET & GRAVITY MECHANICS
// ============================================================================
let planets = [];

class Planet {
  constructor(opts) {
    this.baseX = opts.x;
    this.baseY = opts.y;
    this.x = opts.x;
    this.y = opts.y;
    this.prevX = opts.x;
    this.prevY = opts.y;
    this.radius = opts.radius || 46;
    this.color = opts.color || '#38bdf8';
    this.name = opts.name || 'Sector Planet';
    this.isDestination = Boolean(opts.isDestination);
    this.gravityScale = opts.gravityScale !== undefined ? opts.gravityScale : 1;
    this.gravityRadius = opts.gravityRadius || this.radius * 3.3;
    this.mass = opts.mass || this.radius * 1.15 * this.gravityScale;
    this.hasRing = Boolean(opts.hasRing);
    this.ringAngle = opts.ringAngle !== undefined ? opts.ringAngle : -0.35;
    this.orbit = opts.orbit || null; // { type: 'CIRCULAR'|'LINEAR', ... }
    this.visited = false;
    this.pulse = Math.random() * Math.PI * 2;
    this.orbitTime = opts.orbitOffset || 0;

    // Deterministic surface craters
    this.craters = [
      { angle: 0.6, dist: 0.42, r: 0.16 },
      { angle: 2.3, dist: 0.55, r: 0.12 },
      { angle: 4.1, dist: 0.35, r: 0.19 }
    ];
  }

  update(dt) {
    this.pulse += dt * 2.6;
    this.prevX = this.x;
    this.prevY = this.y;

    if (this.orbit) {
      this.orbitTime += dt * (this.orbit.speed || 1);
      if (this.orbit.type === 'CIRCULAR') {
        this.x = this.orbit.centerX + Math.cos(this.orbitTime) * this.orbit.radius;
        this.y = this.orbit.centerY + Math.sin(this.orbitTime) * this.orbit.radius;
      } else if (this.orbit.type === 'VERTICAL') {
        this.y = this.baseY + Math.sin(this.orbitTime) * this.orbit.range;
      } else if (this.orbit.type === 'HORIZONTAL') {
        this.x = this.baseX + Math.sin(this.orbitTime) * this.orbit.range;
      }
    }
  }

  getGravityForceAt(px, py) {
    if (this.gravityScale <= 0) return { fx: 0, fy: 0 };
    const dx = this.x - px;
    const dy = this.y - py;
    const distSq = dx * dx + dy * dy;
    const dist = Math.sqrt(distSq);

    if (dist === 0 || dist > this.gravityRadius) {
      return { fx: 0, fy: 0 };
    }

    const falloff = 1 - Math.pow(dist / this.gravityRadius, 2);
    const accel = ((PHYSICS.GRAVITY_G * this.mass) / Math.max(distSq, 1400)) * (0.45 + 0.55 * falloff);
    return {
      fx: (dx / dist) * accel,
      fy: (dy / dist) * accel
    };
  }

  draw(renderCtx) {
    renderCtx.save();

    // Gravity well aura
    if (this.gravityScale > 0) {
      const wellGrad = renderCtx.createRadialGradient(
        this.x, this.y, this.radius * 0.85,
        this.x, this.y, this.gravityRadius
      );
      if (this.isDestination) {
        wellGrad.addColorStop(0, 'rgba(251, 191, 36, 0.34)');
        wellGrad.addColorStop(0.55, 'rgba(251, 191, 36, 0.12)');
        wellGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
      } else {
        wellGrad.addColorStop(0, `${this.color}40`);
        wellGrad.addColorStop(0.6, `${this.color}14`);
        wellGrad.addColorStop(1, `${this.color}00`);
      }
      renderCtx.fillStyle = wellGrad;
      renderCtx.beginPath();
      renderCtx.arc(this.x, this.y, this.gravityRadius, 0, Math.PI * 2);
      renderCtx.fill();

      // Dashed gravity boundary
      renderCtx.strokeStyle = this.isDestination ? 'rgba(251, 191, 36, 0.38)' : `${this.color}33`;
      renderCtx.lineWidth = 1.2;
      renderCtx.setLineDash([5, 6]);
      renderCtx.beginPath();
      renderCtx.arc(this.x, this.y, this.gravityRadius, 0, Math.PI * 2);
      renderCtx.stroke();
      renderCtx.setLineDash([]);
    } else {
      // Zero-G indicator ring
      renderCtx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      renderCtx.lineWidth = 1;
      renderCtx.setLineDash([2, 6]);
      renderCtx.beginPath();
      renderCtx.arc(this.x, this.y, this.radius + 14, 0, Math.PI * 2);
      renderCtx.stroke();
      renderCtx.setLineDash([]);
    }

    // Planet sphere shading
    const sphereGrad = renderCtx.createRadialGradient(
      this.x - this.radius * 0.35,
      this.y - this.radius * 0.35,
      this.radius * 0.1,
      this.x,
      this.y,
      this.radius
    );

    if (this.isDestination) {
      sphereGrad.addColorStop(0, '#fef3c7');
      sphereGrad.addColorStop(0.38, '#fbbf24');
      sphereGrad.addColorStop(0.85, '#d97706');
      sphereGrad.addColorStop(1, '#78350f');
    } else {
      sphereGrad.addColorStop(0, '#ffffff');
      sphereGrad.addColorStop(0.24, this.color);
      sphereGrad.addColorStop(0.85, this.color);
      sphereGrad.addColorStop(1, '#050816');
    }

    renderCtx.fillStyle = sphereGrad;
    renderCtx.beginPath();
    renderCtx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    renderCtx.fill();

    // Surface craters
    renderCtx.fillStyle = 'rgba(15, 23, 42, 0.22)';
    for (let i = 0; i < this.craters.length; i++) {
      const c = this.craters[i];
      const cx = this.x + Math.cos(c.angle) * this.radius * c.dist;
      const cy = this.y + Math.sin(c.angle) * this.radius * c.dist;
      renderCtx.beginPath();
      renderCtx.arc(cx, cy, this.radius * c.r, 0, Math.PI * 2);
      renderCtx.fill();
    }

    // Optional ring
    if (this.hasRing) {
      renderCtx.save();
      renderCtx.translate(this.x, this.y);
      renderCtx.rotate(this.ringAngle);
      renderCtx.strokeStyle = 'rgba(224, 242, 254, 0.45)';
      renderCtx.lineWidth = 4;
      renderCtx.beginPath();
      renderCtx.ellipse(0, 0, this.radius * 1.55, this.radius * 0.38, 0, 0, Math.PI * 2);
      renderCtx.stroke();
      renderCtx.restore();
    }

    // Destination beacon
    if (this.isDestination) {
      const halo = 7 + Math.sin(this.pulse) * 4;
      renderCtx.strokeStyle = '#fbbf24';
      renderCtx.lineWidth = 2.6;
      renderCtx.beginPath();
      renderCtx.arc(this.x, this.y, this.radius + halo, 0, Math.PI * 2);
      renderCtx.stroke();

      renderCtx.font = 'bold 11px system-ui, sans-serif';
      renderCtx.fillStyle = '#fde68a';
      renderCtx.textAlign = 'center';
      renderCtx.fillText('TARGET CORE', this.x, this.y - this.radius - 16);
    } else if (!this.visited) {
      renderCtx.fillStyle = 'rgba(248, 250, 252, 0.8)';
      renderCtx.beginPath();
      renderCtx.arc(this.x, this.y - this.radius - 7, 2.8, 0, Math.PI * 2);
      renderCtx.fill();
    }

    renderCtx.restore();
  }
}

function applyAllPlanetGravity(px, py, vx, vy, dt) {
  let ax = 0;
  let ay = 0;
  for (let i = 0; i < planets.length; i++) {
    const f = planets[i].getGravityForceAt(px, py);
    ax += f.fx;
    ay += f.fy;
  }
  return {
    vx: vx + ax * dt,
    vy: vy + ay * dt
  };
}

// ============================================================================
// 7. ASTEROID HAZARDS & COLLISION
// ============================================================================
class Asteroid {
  constructor(opts) {
    this.startX = opts.x;
    this.startY = opts.y;
    this.x = opts.x;
    this.y = opts.y;
    this.radius = opts.radius || 20;
    this.pathType = opts.pathType || 'VERTICAL';
    this.speed = opts.speed || 1.8;
    this.range = opts.range || 100;
    this.orbitRadius = opts.orbitRadius || 85;
    this.phase = opts.phase !== undefined ? opts.phase : Math.random() * Math.PI * 2;
    this.rotAngle = Math.random() * Math.PI * 2;
    this.rotSpeed = (Math.random() < 0.5 ? -1 : 1) * (0.9 + Math.random() * 1.1);

    // Jagged rocky silhouette
    const points = 9;
    this.shape = [];
    for (let i = 0; i < points; i++) {
      const ang = (i / points) * Math.PI * 2;
      const rad = this.radius * (0.76 + Math.random() * 0.34);
      this.shape.push({ x: Math.cos(ang) * rad, y: Math.sin(ang) * rad });
    }
  }

  update(dt) {
    this.phase += dt * this.speed;
    this.rotAngle += dt * this.rotSpeed;

    if (this.pathType === 'VERTICAL') {
      this.y = this.startY + Math.sin(this.phase) * this.range;
    } else if (this.pathType === 'HORIZONTAL') {
      this.x = this.startX + Math.sin(this.phase) * this.range;
    } else if (this.pathType === 'ORBIT') {
      this.x = this.startX + Math.cos(this.phase) * this.orbitRadius;
      this.y = this.startY + Math.sin(this.phase) * this.orbitRadius;
    }
  }

  draw(renderCtx) {
    renderCtx.save();
    renderCtx.translate(this.x, this.y);

    // Subtle danger aura
    const aura = renderCtx.createRadialGradient(0, 0, this.radius * 0.4, 0, 0, this.radius * 1.7);
    aura.addColorStop(0, 'rgba(251, 113, 133, 0.36)');
    aura.addColorStop(1, 'rgba(251, 113, 133, 0)');
    renderCtx.fillStyle = aura;
    renderCtx.beginPath();
    renderCtx.arc(0, 0, this.radius * 1.7, 0, Math.PI * 2);
    renderCtx.fill();

    renderCtx.rotate(this.rotAngle);

    // Rocky body
    renderCtx.fillStyle = '#475569';
    renderCtx.strokeStyle = '#fb7185';
    renderCtx.lineWidth = 1.8;
    renderCtx.beginPath();
    this.shape.forEach((pt, idx) => {
      if (idx === 0) renderCtx.moveTo(pt.x, pt.y);
      else renderCtx.lineTo(pt.x, pt.y);
    });
    renderCtx.closePath();
    renderCtx.fill();
    renderCtx.stroke();

    // Asteroid surface craters
    renderCtx.fillStyle = '#334155';
    renderCtx.beginPath();
    renderCtx.arc(-this.radius * 0.25, -this.radius * 0.15, this.radius * 0.22, 0, Math.PI * 2);
    renderCtx.arc(this.radius * 0.28, this.radius * 0.22, this.radius * 0.15, 0, Math.PI * 2);
    renderCtx.fill();

    renderCtx.restore();
  }
}

function buildAsteroids(defs = []) {
  return defs.map((def) => new Asteroid(def));
}

function updateAsteroids(dt) {
  for (let i = 0; i < activeAsteroids.length; i++) {
    activeAsteroids[i].update(dt);
  }
}

function checkAsteroidCollisions() {
  if (player.state === 'DEAD' || player.invulnTimer > 0) return false;
  for (let i = 0; i < activeAsteroids.length; i++) {
    const a = activeAsteroids[i];
    const dist = Math.hypot(player.x - a.x, player.y - a.y);
    if (dist < player.radius + a.radius * 0.85) {
      spawnBurst(player.x, player.y, '#fb7185', 22, 60, 220);
      triggerScreenShake(9, 0.28);
      if (typeof handlePlayerDamage === 'function') {
        handlePlayerDamage('Collided with an asteroid hazard!');
      }
      return true;
    }
  }
  return false;
}

// ============================================================================
// 8. COLLECTIBLE STARS & SCORING SYSTEM
// ============================================================================
const STORAGE_KEY = 'planet_hopper_progress_v1';
const floatingPopups = [];

const progressData = loadSavedProgress();

function loadSavedProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        starsByLevel: parsed.starsByLevel || {},
        bestScores: parsed.bestScores || {}
      };
    }
  } catch (_) {
    // Ignore storage unavailability
  }
  return { starsByLevel: {}, bestScores: {} };
}

function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progressData));
  } catch (_) {
    // Ignore storage unavailability
  }
}

class CollectibleStar {
  constructor(opts) {
    this.baseX = opts.x;
    this.baseY = opts.y;
    this.x = opts.x;
    this.y = opts.y;
    this.radius = 14;
    this.collected = false;
    this.phase = Math.random() * Math.PI * 2;
  }

  update(dt) {
    if (this.collected) return;
    this.phase += dt * 3.1;
    this.y = this.baseY + Math.sin(this.phase) * 5;
  }

  draw(renderCtx) {
    if (this.collected) return;
    renderCtx.save();
    renderCtx.translate(this.x, this.y);

    // Outer glow
    const glow = renderCtx.createRadialGradient(0, 0, 2, 0, 0, 24);
    glow.addColorStop(0, 'rgba(251, 191, 36, 0.55)');
    glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
    renderCtx.fillStyle = glow;
    renderCtx.beginPath();
    renderCtx.arc(0, 0, 24, 0, Math.PI * 2);
    renderCtx.fill();

    renderCtx.rotate(Math.sin(this.phase * 0.6) * 0.25);

    // 5-pointed star polygon
    const spikes = 5;
    const outerR = this.radius;
    const innerR = this.radius * 0.48;
    renderCtx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / spikes - Math.PI / 2;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (i === 0) renderCtx.moveTo(px, py);
      else renderCtx.lineTo(px, py);
    }
    renderCtx.closePath();

    renderCtx.fillStyle = '#fbbf24';
    renderCtx.strokeStyle = '#fef3c7';
    renderCtx.lineWidth = 1.6;
    renderCtx.fill();
    renderCtx.stroke();

    renderCtx.restore();
  }
}

function buildCollectibleStars(defs = []) {
  return defs.map((def) => new CollectibleStar(def));
}

function spawnFloatingPopup(x, y, text, color = '#fbbf24') {
  floatingPopups.push({
    x,
    y,
    text,
    color,
    life: 1.0
  });
}

function addScore(points) {
  game.score += points;
  game.levelScore += points;
  if (typeof syncHud === 'function') syncHud();
}

function awardPlanetDiscovery(planet) {
  addScore(200);
  spawnFloatingPopup(planet.x, planet.y - planet.radius - 18, '+200 PLANET', '#38bdf8');
}

function updateStarsAndPopups(dt) {
  for (let i = 0; i < activeStars.length; i++) {
    const st = activeStars[i];
    st.update(dt);
    if (!st.collected && player.state !== 'DEAD') {
      const dist = Math.hypot(player.x - st.x, player.y - st.y);
      if (dist <= player.radius + st.radius + 4) {
        st.collected = true;
        sounds.playStar();
        spawnBurst(st.x, st.y, '#fbbf24', 18, 45, 175);
        addScore(150);
        spawnFloatingPopup(st.x, st.y - 12, '+150 ★', '#fde68a');
      }
    }
  }

  for (let i = floatingPopups.length - 1; i >= 0; i--) {
    const p = floatingPopups[i];
    p.y -= 36 * dt;
    p.life -= dt * 1.15;
    if (p.life <= 0) floatingPopups.splice(i, 1);
  }
}

function drawStarsAndPopups(renderCtx) {
  for (let i = 0; i < activeStars.length; i++) {
    activeStars[i].draw(renderCtx);
  }

  renderCtx.save();
  renderCtx.font = '800 14px system-ui, sans-serif';
  renderCtx.textAlign = 'center';
  for (let i = 0; i < floatingPopups.length; i++) {
    const p = floatingPopups[i];
    renderCtx.globalAlpha = Math.max(0, p.life);
    renderCtx.fillStyle = p.color;
    renderCtx.fillText(p.text, p.x, p.y);
  }
  renderCtx.restore();
}

function getTotalStarsEarned() {
  return Object.values(progressData.starsByLevel).reduce((sum, n) => sum + n, 0);
}

function getTotalPossibleStars() {
  return LEVELS.reduce((sum, lvl) => sum + lvl.stars.length, 0);
}

// ============================================================================
// 9. TIMER, LIVES & HUD CONTROLLER
// ============================================================================
const dom = {
  hud: document.getElementById('hud'),
  hudLevel: document.getElementById('hud-level'),
  hudLives: document.getElementById('hud-lives'),
  hudStars: document.getElementById('hud-stars'),
  timerPill: document.getElementById('timer-pill'),
  hudTimer: document.getElementById('hud-timer'),
  hudScore: document.getElementById('hud-score'),
  flightHud: document.getElementById('flight-hud'),
  powerFill: document.getElementById('power-fill'),
  fuelFill: document.getElementById('fuel-fill'),
  levelBanner: document.getElementById('level-banner'),
  bannerSub: document.getElementById('banner-sub'),
  bannerTitle: document.getElementById('banner-title'),
  bannerObjective: document.getElementById('banner-objective'),
  touchControls: document.getElementById('touch-controls'),
  btnSound: document.getElementById('btn-sound'),
  btnRestartHud: document.getElementById('btn-restart-hud'),
  btnPause: document.getElementById('btn-pause')
};

function formatClock(seconds) {
  const safe = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function showLevelBanner(levelDef) {
  if (!dom.levelBanner) return;
  dom.bannerSub.textContent = levelDef.sector;
  dom.bannerTitle.textContent = levelDef.name;
  dom.bannerObjective.textContent = levelDef.objective;
  dom.levelBanner.classList.remove('hidden');
  levelBannerTimer = 3.2;
}

const hudCache = {
  level: '',
  lives: '',
  stars: '',
  score: '',
  timer: '',
  power: -1,
  fuel: -1
};

function syncHud(force = false) {
  const def = LEVELS[game.currentLevelIndex];
  const collected = activeStars.filter((s) => s.collected).length;
  const totalStars = def ? def.stars.length : 3;

  const levelStr = `${game.currentLevelIndex + 1} / ${LEVELS.length}`;
  if (dom.hudLevel && (force || hudCache.level !== levelStr)) {
    dom.hudLevel.textContent = levelStr;
    hudCache.level = levelStr;
  }

  const alive = '♥'.repeat(Math.max(0, game.lives));
  const lost = '♡'.repeat(Math.max(0, game.maxLives - game.lives));
  const livesStr = alive + lost;
  if (dom.hudLives && (force || hudCache.lives !== livesStr)) {
    dom.hudLives.textContent = livesStr;
    hudCache.lives = livesStr;
  }

  const starsStr = `★ ${collected} / ${totalStars}`;
  if (dom.hudStars && (force || hudCache.stars !== starsStr)) {
    dom.hudStars.textContent = starsStr;
    hudCache.stars = starsStr;
  }

  const scoreStr = String(game.score);
  if (dom.hudScore && (force || hudCache.score !== scoreStr)) {
    dom.hudScore.textContent = scoreStr;
    hudCache.score = scoreStr;
  }

  const timerStr = formatClock(game.timeLeft);
  if (dom.hudTimer && (force || hudCache.timer !== timerStr)) {
    dom.hudTimer.textContent = timerStr;
    hudCache.timer = timerStr;
  }
  if (dom.timerPill) {
    dom.timerPill.classList.toggle('warning', game.timeLeft <= 20 && game.timeLeft > 10);
    dom.timerPill.classList.toggle('danger', game.timeLeft <= 10);
  }

  const powerPct = player.isCharging
    ? Math.round(Math.min(1, player.chargeTimer / PHYSICS.MAX_CHARGE_TIME) * 100)
    : 0;
  if (dom.powerFill && (force || hudCache.power !== powerPct)) {
    dom.powerFill.style.width = `${powerPct}%`;
    hudCache.power = powerPct;
  }

  const fuelPct = Math.round(player.rcsFuel);
  if (dom.fuelFill && (force || hudCache.fuel !== fuelPct)) {
    dom.fuelFill.style.width = `${fuelPct}%`;
    hudCache.fuel = fuelPct;
  }
}

function setHudVisibility(visible) {
  if (dom.hud) dom.hud.classList.toggle('hidden', !visible);
  if (dom.flightHud) dom.flightHud.classList.toggle('hidden', !visible);
  if (dom.touchControls) {
    const needsTouch = window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 900;
    dom.touchControls.classList.toggle('hidden', !(visible && needsTouch));
  }
}

function handlePlayerDamage(reason) {
  if (player.state === 'DEAD') return;
  sounds.playHit();
  game.lives = Math.max(0, game.lives - 1);
  syncHud();

  if (game.lives <= 0) {
    player.state = 'DEAD';
    if (typeof triggerGameOver === 'function') {
      triggerGameOver(reason || 'Your astronaut ran out of lives.');
    }
    return;
  }

  // Respawn safely on last landed planet
  const safePlanet = player.lastSafePlanet || planets[0];
  if (safePlanet) {
    player.attachToPlanet(safePlanet, player.lastSafeAngle);
    player.invulnTimer = 1.8;
    player.rcsFuel = 100;
    spawnBurst(player.x, player.y, '#38bdf8', 16, 40, 150);
    spawnFloatingPopup(player.x, player.y - 26, '-1 LIFE', '#fb7185');
  }
}

if (dom.btnSound) {
  dom.btnSound.addEventListener('click', () => {
    sounds.init();
    game.soundEnabled = !game.soundEnabled;
    dom.btnSound.textContent = game.soundEnabled ? '🔊' : '🔇';
    dom.btnSound.blur();
  });
}

// ============================================================================
// 10. UI SCREENS, GAME OVER & VICTORY HANDLERS
// ============================================================================
const screens = {
  menu: document.getElementById('screen-menu'),
  levels: document.getElementById('screen-levels'),
  pause: document.getElementById('screen-pause'),
  complete: document.getElementById('screen-complete'),
  gameover: document.getElementById('screen-gameover'),
  victory: document.getElementById('screen-victory')
};

const screenRefs = {
  levelsGrid: document.getElementById('levels-grid'),
  pauseLevelName: document.getElementById('pause-level-name'),
  pauseObjective: document.getElementById('pause-objective'),
  completeTitle: document.getElementById('complete-title'),
  completeStars: document.getElementById('complete-stars'),
  completeScore: document.getElementById('complete-score'),
  completeTimeBonus: document.getElementById('complete-time-bonus'),
  completeStarCount: document.getElementById('complete-star-count'),
  completeTotalScore: document.getElementById('complete-total-score'),
  gameoverReason: document.getElementById('gameover-reason'),
  gameoverLevel: document.getElementById('gameover-level'),
  gameoverScore: document.getElementById('gameover-score'),
  victoryScore: document.getElementById('victory-score'),
  victoryStars: document.getElementById('victory-stars')
};

function showScreen(screenKey) {
  Object.values(screens).forEach((el) => {
    if (el) el.classList.remove('active');
  });
  if (screenKey && screens[screenKey]) {
    screens[screenKey].classList.add('active');
  }
}

function renderLevelSelectGrid() {
  if (!screenRefs.levelsGrid) return;
  screenRefs.levelsGrid.innerHTML = '';

  LEVELS.forEach((lvl, idx) => {
    const earned = progressData.starsByLevel[lvl.id] || 0;
    const total = lvl.stars.length;
    const best = progressData.bestScores[lvl.id] || 0;

    const card = document.createElement('div');
    card.className = 'level-card';
    card.innerHTML = `
      <div>
        <div class="level-card-top">
          <span>${lvl.sector}</span>
          <span>${lvl.difficulty}</span>
        </div>
        <div class="level-card-title">${lvl.name}</div>
        <p class="level-card-desc">${lvl.objective}</p>
      </div>
      <div>
        <div class="level-card-meta">
          <span>★ ${earned} / ${total}</span>
          <span>Best: ${best}</span>
        </div>
        <button class="btn btn-primary" type="button" style="width:100%;margin-top:10px;">Launch Sector</button>
      </div>
    `;
    const btn = card.querySelector('button');
    btn.addEventListener('click', () => {
      if (typeof startSector === 'function') {
        startSector(idx, idx === 0);
      }
    });
    screenRefs.levelsGrid.appendChild(card);
  });
}

function computePerformanceRating(collected, total) {
  if (total <= 0) return 3;
  const ratio = collected / total;
  if (ratio >= 0.85) return 3;
  if (ratio >= 0.5) return 2;
  return 1;
}

function clearInputState() {
  input.left = false;
  input.right = false;
  input.jump = false;
  input.dragActive = false;
}

function handleLevelComplete() {
  if (game.state !== GAME_STATES.PLAYING) return;
  sounds.playVictory();
  clearInputState();

  const def = LEVELS[game.currentLevelIndex];
  const collected = activeStars.filter((s) => s.collected).length;
  const totalStars = def.stars.length;
  const timeBonus = Math.round(game.timeLeft) * 15;
  const sectorBonus = 500;

  game.levelScore += sectorBonus + timeBonus;
  game.score += sectorBonus + timeBonus;

  // Persist best progress
  const prevStars = progressData.starsByLevel[def.id] || 0;
  progressData.starsByLevel[def.id] = Math.max(prevStars, collected);
  const prevBest = progressData.bestScores[def.id] || 0;
  progressData.bestScores[def.id] = Math.max(prevBest, game.levelScore);
  saveProgress();
  syncHud();

  if (dom.levelBanner) dom.levelBanner.classList.add('hidden');
  input.dragActive = false;

  if (game.currentLevelIndex >= LEVELS.length - 1) {
    game.state = GAME_STATES.VICTORY;
    setHudVisibility(false);
    if (screenRefs.victoryScore) screenRefs.victoryScore.textContent = String(game.score);
    if (screenRefs.victoryStars) {
      screenRefs.victoryStars.textContent = `${getTotalStarsEarned()} / ${getTotalPossibleStars()}`;
    }
    showScreen('victory');
    spawnBurst(WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.4, '#fbbf24', 36, 80, 280);
    return;
  }

  game.state = GAME_STATES.LEVEL_COMPLETE;
  const rating = computePerformanceRating(collected, totalStars);
  if (screenRefs.completeTitle) screenRefs.completeTitle.textContent = `${def.name} Complete!`;
  if (screenRefs.completeStars) {
    screenRefs.completeStars.textContent = `${'★ '.repeat(rating)}${'☆ '.repeat(3 - rating)}`.trim();
  }
  if (screenRefs.completeScore) screenRefs.completeScore.textContent = String(game.levelScore);
  if (screenRefs.completeTimeBonus) screenRefs.completeTimeBonus.textContent = `+${timeBonus}`;
  if (screenRefs.completeStarCount) screenRefs.completeStarCount.textContent = `${collected} / ${totalStars}`;
  if (screenRefs.completeTotalScore) screenRefs.completeTotalScore.textContent = String(game.score);
  showScreen('complete');
}

function triggerGameOver(reason = 'Your astronaut ran out of lives.') {
  if (game.state === GAME_STATES.GAME_OVER) return;
  game.state = GAME_STATES.GAME_OVER;
  clearInputState();
  if (dom.levelBanner) dom.levelBanner.classList.add('hidden');

  const def = LEVELS[game.currentLevelIndex];
  if (screenRefs.gameoverReason) screenRefs.gameoverReason.textContent = reason;
  if (screenRefs.gameoverLevel) screenRefs.gameoverLevel.textContent = `Level ${def.id}`;
  if (screenRefs.gameoverScore) screenRefs.gameoverScore.textContent = String(game.score);
  showScreen('gameover');
}

function pauseGame() {
  if (game.state !== GAME_STATES.PLAYING) return;
  game.state = GAME_STATES.PAUSED;
  clearInputState();
  const def = LEVELS[game.currentLevelIndex];
  if (screenRefs.pauseLevelName) screenRefs.pauseLevelName.textContent = `Level ${def.id} — ${def.name}`;
  if (screenRefs.pauseObjective) screenRefs.pauseObjective.textContent = `Objective: ${def.objective}`;
  showScreen('pause');
}

function resumeGame() {
  if (game.state !== GAME_STATES.PAUSED) return;
  showScreen(null);
  game.state = GAME_STATES.PLAYING;
}

// ============================================================================
// 11. NAVIGATION, RESTART & NEXT-LEVEL CONTROLS
// ============================================================================
function startSector(levelIndex, resetScore = false) {
  sounds.init();
  if (resetScore) {
    game.score = 0;
  }
  showScreen(null);
  setHudVisibility(true);
  game.state = GAME_STATES.PLAYING;
  loadLevel(levelIndex);
}

function restartCurrentLevel() {
  sounds.init();
  // Subtract only points earned during this attempt so retries remain fair
  game.score = Math.max(0, game.score - game.levelScore);
  showScreen(null);
  setHudVisibility(true);
  game.state = GAME_STATES.PLAYING;
  loadLevel(game.currentLevelIndex);
}

function goToNextLevel() {
  const nextIdx = game.currentLevelIndex + 1;
  if (nextIdx < LEVELS.length) {
    startSector(nextIdx, false);
  } else {
    startSector(0, true);
  }
}

function openLevelSelect() {
  renderLevelSelectGrid();
  setHudVisibility(false);
  if (dom.levelBanner) dom.levelBanner.classList.add('hidden');
  game.state = GAME_STATES.LEVEL_SELECT;
  showScreen('levels');
}

function openMainMenu() {
  setHudVisibility(false);
  if (dom.levelBanner) dom.levelBanner.classList.add('hidden');
  game.state = GAME_STATES.MENU;
  showScreen('menu');
}

function bindMenuButtons() {
  const onClick = (id, handler) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('click', () => {
      el.blur();
      handler();
    });
  };

  onClick('btn-start', () => startSector(0, true));
  onClick('btn-level-select', openLevelSelect);
  onClick('btn-levels-back', openMainMenu);

  onClick('btn-pause', () => {
    if (game.state === GAME_STATES.PLAYING) pauseGame();
    else if (game.state === GAME_STATES.PAUSED) resumeGame();
  });
  onClick('btn-restart-hud', restartCurrentLevel);

  onClick('btn-resume', resumeGame);
  onClick('btn-pause-restart', restartCurrentLevel);
  onClick('btn-pause-levels', openLevelSelect);
  onClick('btn-pause-menu', openMainMenu);

  onClick('btn-next-level', goToNextLevel);
  onClick('btn-complete-restart', restartCurrentLevel);
  onClick('btn-complete-levels', openLevelSelect);

  onClick('btn-gameover-restart', restartCurrentLevel);
  onClick('btn-gameover-levels', openLevelSelect);
  onClick('btn-gameover-menu', openMainMenu);

  onClick('btn-victory-replay', () => startSector(0, true));
  onClick('btn-victory-levels', openLevelSelect);
  onClick('btn-victory-menu', openMainMenu);

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (game.state === GAME_STATES.PLAYING) {
        pauseGame();
      } else if (game.state === GAME_STATES.PAUSED) {
        resumeGame();
      }
    } else if (e.code === 'KeyR') {
      if (game.state === GAME_STATES.PLAYING || game.state === GAME_STATES.GAME_OVER) {
        restartCurrentLevel();
      }
    } else if (e.code === 'Enter') {
      if (game.state === GAME_STATES.LEVEL_COMPLETE) {
        goToNextLevel();
      }
    }
  });
}

// ============================================================================
// 12. MISSION SECTORS & LEVEL DEFINITIONS
// ============================================================================
let activeAsteroids = [];
let activeStars = [];
let levelBannerTimer = 0;

const LEVELS = [
  {
    id: 1,
    sector: 'SECTOR 01',
    name: 'Gravity Training',
    objective: 'Harness planet gravity wells and reach Sanctuary Alpha.',
    difficulty: 'Cadet',
    timeLimit: 90,
    startAngle: -Math.PI / 4,
    planets: [
      { x: 165, y: 525, radius: 54, color: '#38bdf8', name: 'Alpha Origin' },
      { x: 445, y: 355, radius: 46, color: '#818cf8', name: 'Nebula Beta' },
      { x: 745, y: 470, radius: 48, color: '#34d399', name: 'Gamma Station', hasRing: true },
      { x: 1025, y: 215, radius: 56, color: '#fbbf24', name: 'Sanctuary Alpha', isDestination: true }
    ],
    asteroids: [],
    stars: [
      { x: 305, y: 410 },
      { x: 595, y: 395 },
      { x: 890, y: 335 }
    ]
  },
  {
    id: 2,
    sector: 'SECTOR 02',
    name: 'Asteroid Challenge',
    objective: 'Weave past drifting asteroids and land on Helios Core.',
    difficulty: 'Pilot',
    timeLimit: 85,
    startAngle: -Math.PI / 3,
    planets: [
      { x: 145, y: 555, radius: 48, color: '#38bdf8', name: 'Outpost Prime' },
      { x: 350, y: 265, radius: 44, color: '#a855f7', name: 'Vortex Base' },
      { x: 615, y: 515, radius: 48, color: '#3b82f6', name: 'Centauri Ring', hasRing: true },
      { x: 855, y: 300, radius: 44, color: '#ec4899', name: 'Helios Relay' },
      { x: 1055, y: 155, radius: 54, color: '#fbbf24', name: 'Helios Core', isDestination: true }
    ],
    asteroids: [
      { x: 250, y: 410, radius: 19, pathType: 'VERTICAL', speed: 1.9, range: 115 },
      { x: 485, y: 385, radius: 22, pathType: 'HORIZONTAL', speed: 1.8, range: 95 },
      { x: 855, y: 300, radius: 17, pathType: 'ORBIT', speed: 1.6, orbitRadius: 94 }
    ],
    stars: [
      { x: 245, y: 395 },
      { x: 480, y: 340 },
      { x: 740, y: 410 },
      { x: 960, y: 215 }
    ]
  },
  {
    id: 3,
    sector: 'SECTOR 03',
    name: 'Space Adventure',
    objective: 'Chain slingshot arcs across deep-space worlds to Nova Haven.',
    difficulty: 'Navigator',
    timeLimit: 95,
    startAngle: -Math.PI / 5,
    planets: [
      { x: 120, y: 360, radius: 44, color: '#06b6d4', name: 'Frontier Dock' },
      { x: 325, y: 175, radius: 36, color: '#8b5cf6', name: 'Comet Spur' },
      { x: 465, y: 545, radius: 58, color: '#ec4899', name: 'Crimson Giant', mass: 78, hasRing: true },
      { x: 705, y: 245, radius: 38, color: '#10b981', name: 'Emerald Outpost' },
      { x: 875, y: 530, radius: 42, color: '#6366f1', name: 'Starlight Buoy' },
      { x: 1065, y: 310, radius: 52, color: '#fbbf24', name: 'Nova Haven', isDestination: true }
    ],
    asteroids: [
      { x: 230, y: 265, radius: 18, pathType: 'VERTICAL', speed: 2.2, range: 125 },
      { x: 580, y: 390, radius: 22, pathType: 'HORIZONTAL', speed: 2.1, range: 110 },
      { x: 705, y: 245, radius: 16, pathType: 'ORBIT', speed: -2.0, orbitRadius: 88 },
      { x: 965, y: 415, radius: 20, pathType: 'VERTICAL', speed: 2.3, range: 130 }
    ],
    stars: [
      { x: 220, y: 225 },
      { x: 390, y: 350 },
      { x: 590, y: 360 },
      { x: 795, y: 385 },
      { x: 970, y: 410 }
    ]
  },
  {
    id: 4,
    sector: 'SECTOR 04',
    name: 'Zero Gravity Challenge',
    objective: 'Cross zero-gravity void anchors using precision RCS burns.',
    difficulty: 'Commander',
    timeLimit: 100,
    startAngle: -Math.PI / 6,
    zeroGMode: true,
    planets: [
      { x: 130, y: 530, radius: 44, color: '#38bdf8', name: 'Zero-G Launchpad', gravityScale: 0.25 },
      { x: 345, y: 220, radius: 36, color: '#94a3b8', name: 'Drift Node A', gravityScale: 0 },
      { x: 565, y: 455, radius: 38, color: '#cbd5e1', name: 'Drift Node B', gravityScale: 0 },
      { x: 765, y: 195, radius: 36, color: '#60a5fa', name: 'Ion Anchor', gravityScale: 0.2 },
      { x: 935, y: 470, radius: 38, color: '#a78bfa', name: 'Pulse Relay', gravityScale: 0 },
      { x: 1075, y: 205, radius: 50, color: '#fbbf24', name: 'Aether Dock', isDestination: true, gravityScale: 0.6 }
    ],
    asteroids: [
      { x: 245, y: 375, radius: 19, pathType: 'HORIZONTAL', speed: 2.3, range: 110 },
      { x: 455, y: 340, radius: 20, pathType: 'VERTICAL', speed: 2.4, range: 130 },
      { x: 675, y: 315, radius: 21, pathType: 'HORIZONTAL', speed: 2.1, range: 120 },
      { x: 935, y: 470, radius: 16, pathType: 'ORBIT', speed: 2.2, orbitRadius: 84 }
    ],
    stars: [
      { x: 235, y: 340 },
      { x: 455, y: 315 },
      { x: 665, y: 310 },
      { x: 855, y: 330 },
      { x: 1015, y: 325 }
    ]
  },
  {
    id: 5,
    sector: 'SECTOR 05',
    name: 'Ultimate Planet Escape',
    objective: 'Ride moving worlds through dense hazards to Omega Sanctuary!',
    difficulty: 'Ace',
    timeLimit: 110,
    startAngle: -Math.PI / 4,
    planets: [
      { x: 120, y: 550, radius: 44, color: '#38bdf8', name: 'Collapse Core' },
      {
        x: 315, y: 315, radius: 38, color: '#f43f5e', name: 'Shifting Rim',
        orbit: { type: 'VERTICAL', speed: 1.25, range: 95 }
      },
      {
        x: 540, y: 470, radius: 44, color: '#8b5cf6', name: 'Tidal Moon', hasRing: true,
        orbit: { type: 'HORIZONTAL', speed: 1.15, range: 75 }
      },
      {
        x: 735, y: 230, radius: 38, color: '#14b8a6', name: 'Cyclone Beacon',
        orbit: { type: 'VERTICAL', speed: 1.4, range: 85 }
      },
      { x: 920, y: 495, radius: 40, color: '#ec4899', name: 'Hyperion Gate' },
      { x: 1085, y: 175, radius: 52, color: '#fbbf24', name: 'Omega Sanctuary', isDestination: true }
    ],
    asteroids: [
      { x: 220, y: 430, radius: 19, pathType: 'HORIZONTAL', speed: 2.4, range: 90 },
      { x: 430, y: 380, radius: 21, pathType: 'VERTICAL', speed: 2.5, range: 135 },
      { x: 640, y: 340, radius: 20, pathType: 'HORIZONTAL', speed: 2.6, range: 105 },
      { x: 920, y: 495, radius: 16, pathType: 'ORBIT', speed: -2.4, orbitRadius: 88 },
      { x: 1005, y: 325, radius: 22, pathType: 'HORIZONTAL', speed: 2.2, range: 95 }
    ],
    stars: [
      { x: 220, y: 410 },
      { x: 430, y: 245 },
      { x: 540, y: 345 },
      { x: 645, y: 235 },
      { x: 830, y: 365 },
      { x: 1005, y: 300 }
    ]
  }
];

function loadLevel(index) {
  const safeIndex = Math.max(0, Math.min(index, LEVELS.length - 1));
  const def = LEVELS[safeIndex];

  game.currentLevelIndex = safeIndex;
  game.levelScore = 0;
  game.timeLeft = def.timeLimit;
  game.lives = game.maxLives;
  levelBannerTimer = 3.2;

  floatingPopups.length = 0;
  shockwaves.length = 0;
  particles.length = 0;

  planets = def.planets.map((p) => new Planet(p));
  if (planets.length > 0) {
    planets[0].visited = true;
  }

  activeAsteroids = typeof buildAsteroids === 'function' ? buildAsteroids(def.asteroids) : [];
  activeStars = typeof buildCollectibleStars === 'function' ? buildCollectibleStars(def.stars) : [];

  player.reset();
  if (planets.length > 0) {
    player.attachToPlanet(planets[0], def.startAngle || -Math.PI / 2);
  }

  if (typeof syncHud === 'function') syncHud(true);
  if (typeof showLevelBanner === 'function') showLevelBanner(def);
}

// ============================================================================
// 13. COORDINATE MAPPING & MAIN LOOP
// ============================================================================
function canvasToWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = WORLD_WIDTH / Math.max(1, rect.width);
  const scaleY = WORLD_HEIGHT / Math.max(1, rect.height);
  return {
    x: (clientX - rect.left) * scaleX,
    y: (clientY - rect.top) * scaleY
  };
}

window.addEventListener('resize', () => {
  if (game.state === GAME_STATES.PLAYING) {
    setHudVisibility(true);
  }
});

function triggerScreenShake(magnitude = 6, duration = 0.22) {
  game.shakeMagnitude = Math.max(game.shakeMagnitude, magnitude);
  game.shakeTime = Math.max(game.shakeTime, duration);
}

function update(dt) {
  game.elapsed += dt;
  updateBackground(dt);

  if (game.state === GAME_STATES.PLAYING) {
    game.timeLeft = Math.max(0, game.timeLeft - dt);
    if (game.timeLeft <= 0) {
      sounds.playHit();
      if (typeof triggerGameOver === 'function') {
        triggerGameOver('Oxygen depleted! The sector mission timer expired.');
      }
      return;
    }

    if (levelBannerTimer > 0) {
      levelBannerTimer -= dt;
      if (levelBannerTimer <= 0 && dom.levelBanner) {
        dom.levelBanner.classList.add('hidden');
      }
    }

    for (let i = 0; i < planets.length; i++) {
      planets[i].update(dt);
    }
    updateAsteroids(dt);
    updateStarsAndPopups(dt);
    player.update(dt);
    checkAsteroidCollisions();
    syncHud();
  }

  if (game.shakeTime > 0) {
    game.shakeTime = Math.max(0, game.shakeTime - dt);
    if (game.shakeTime === 0) game.shakeMagnitude = 0;
  }
}

function render() {
  ctx.save();
  ctx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  if (game.shakeTime > 0) {
    const sx = (Math.random() - 0.5) * 2 * game.shakeMagnitude;
    const sy = (Math.random() - 0.5) * 2 * game.shakeMagnitude;
    ctx.translate(sx, sy);
  }

  drawBackground(ctx);
  for (let i = 0; i < planets.length; i++) {
    planets[i].draw(ctx);
  }
  for (let i = 0; i < activeAsteroids.length; i++) {
    activeAsteroids[i].draw(ctx);
  }
  drawStarsAndPopups(ctx);
  drawParticles(ctx);
  player.draw(ctx);

  ctx.restore();
}

let lastTimestamp = performance.now();

function gameLoop(now) {
  const dt = Math.min((now - lastTimestamp) / 1000, 0.05);
  lastTimestamp = now;

  update(dt);
  render();

  requestAnimationFrame(gameLoop);
}

renderLevelSelectGrid();
bindMenuButtons();
loadLevel(0);
openMainMenu();
requestAnimationFrame(gameLoop);
