import type { Box } from '../scene/buildings';
import { h } from '../ui/dom';
import { haptic } from '../util/haptics';

const RADIUS = 0.5;
const WALK = 8; // brisk: the city is compact, but it is still a lot of walking
const SPRINT = 16;
const JUMP_V = 6.4; // m/s take-off: about a 0.9 m hop
const GRAVITY = 22;
const CROUCH_DROP = 0.7; // how far the eyes drop when crouching
const CROUCH_SPEED = 0.45; // walking speed while crouched

/**
 * Free first-person controls.
 * Desktop: WASD / arrows to move (Shift sprints), drag or Mouse-look (pointer lock) to look, wheel to walk.
 * Touch: floating joystick on the left half to move, drag on the right half to look.
 */
export class FreeControls {
  x = 0;
  z = 0;
  yaw = 0;
  pitch = 0;
  enabled = false;
  moved = false;
  /** Height above the ground while jumping (0 on the ground). */
  jumpY = 0;
  private jumpV = 0;
  /** Ctrl held (or the touch toggle on): crouching. */
  private crouching = false;
  /** performance.now() of the walker's last manual input (not set by glides). */
  lastInput = 0;
  private crouchT = 0;

  private vx = 0;
  private vz = 0;
  private keys = new Set<string>();
  private wheel = 0;
  private look: { id: number; x: number; y: number; travel: number } | null = null;
  private stick: { id: number; ox: number; oy: number; dx: number; dy: number } | null = null;
  private glide: { x: number; z: number; yaw: number; pitch: number }[] | null = null;
  private stickEl = h('div', 'stick');
  private knobEl = h('div', 'knob');
  onTap: ((x: number, y: number) => void) | null = null;

  constructor(
    private el: HTMLElement,
    ui: HTMLElement,
    private boxes: Box[],
    private bounds: Box,
  ) {
    this.stickEl.appendChild(this.knobEl);
    ui.appendChild(this.stickEl);

    // Touch jump button (hidden on devices with a fine pointer).
    const jumpBtn = h('button', 'jump-btn', '⤒');
    jumpBtn.type = 'button';
    jumpBtn.setAttribute('aria-label', 'Jump');
    jumpBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.jump();
    });
    ui.appendChild(jumpBtn);
    const crouchBtn = h('button', 'crouch-btn', '⤓');
    crouchBtn.type = 'button';
    crouchBtn.setAttribute('aria-label', 'Crouch');
    crouchBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.crouching = !this.crouching;
      crouchBtn.classList.toggle('on', this.crouching);
    });
    ui.appendChild(crouchBtn);

    window.addEventListener('keydown', (e) => {
      if (this.enabled && e.key === 'Control') {
        this.crouching = true; // hold Ctrl to crouch
        return;
      }
      if (!this.enabled || e.metaKey || e.altKey) return; // Ctrl is allowed: it's the crouch key, held while moving
      const k = e.key.toLowerCase();
      if (e.code === 'Space') {
        (document.activeElement as HTMLElement | null)?.blur?.();
        e.preventDefault();
        if (!e.repeat) this.jump();
        return;
      }
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
        this.keys.add(k);
        this.lastInput = performance.now();
        this.glide = null;
        this.moved = true;
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
      if (e.key === 'Control') this.crouching = false;
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.crouching = false;
    });

    el.addEventListener('wheel', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      this.wheel += e.deltaY * 0.03;
      this.lastInput = performance.now();
      this.glide = null;
      this.moved = true;
    }, { passive: false });

    el.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      el.setPointerCapture(e.pointerId);
      const touch = e.pointerType !== 'mouse';
      if (touch && e.clientX < window.innerWidth * 0.45 && !this.stick) {
        this.stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 };
        this.stickEl.style.transform = `translate(${e.clientX - 55}px, ${e.clientY - 55}px)`;
        this.knobEl.style.transform = 'translate(0,0)';
        this.stickEl.classList.add('on');
        this.lastInput = performance.now();
        this.glide = null;
        this.moved = true;
      } else if (!this.look) {
        this.look = { id: e.pointerId, x: e.clientX, y: e.clientY, travel: 0 };
      }
    });
    el.addEventListener('pointermove', (e) => {
      const s = this.stick;
      if (s && s.id === e.pointerId) {
        const dx = (e.clientX - s.ox) / 50;
        const dy = (e.clientY - s.oy) / 50;
        const len = Math.hypot(dx, dy);
        const k = len > 1 ? 1 / len : 1;
        s.dx = dx * k;
        s.dy = dy * k;
        this.knobEl.style.transform = `translate(${s.dx * 40}px, ${s.dy * 40}px)`;
        return;
      }
      const l = this.look;
      if (l && l.id === e.pointerId) {
        const dx = e.clientX - l.x;
        const dy = e.clientY - l.y;
        l.x = e.clientX;
        l.y = e.clientY;
        l.travel += Math.abs(dx) + Math.abs(dy);
        this.turn(dx * 0.0045, dy * 0.0045);
      }
    });
    const up = (e: PointerEvent) => {
      if (this.stick?.id === e.pointerId) {
        this.stick = null;
        this.stickEl.classList.remove('on');
      }
      const l = this.look;
      if (l && l.id === e.pointerId) {
        if (l.travel < 6 && e.type === 'pointerup') this.onTap?.(e.clientX, e.clientY);
        this.look = null;
      }
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);

    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === el) this.turn(e.movementX * 0.0022, e.movementY * 0.0022);
    });
  }

  get pointerLocked(): boolean {
    return document.pointerLockElement === this.el;
  }

  /** Capture the mouse (needs a user gesture). Safe to call if unsupported or refused. */
  lockPointer(): void {
    if (this.pointerLocked || !this.el.requestPointerLock) return;
    try {
      void Promise.resolve(this.el.requestPointerLock()).catch(() => undefined);
    } catch {
      /* refused: drag-to-look still works */
    }
  }

  togglePointerLock(): void {
    if (this.pointerLocked) document.exitPointerLock();
    else this.lockPointer();
  }

  private turn(dyaw: number, dpitch: number): void {
    this.yaw -= dyaw;
    this.pitch = Math.max(-1.2, Math.min(1.2, this.pitch - dpitch));
    this.lastInput = performance.now();
    this.glide = null;
    this.moved = true;
  }

  /** Smoothly walk/turn to a spot; any input cancels it. */
  glideTo(x: number, z: number, yaw: number, pitch = 0, via: { x: number; z: number }[] = []): void {
    this.glide = [...via.map((v) => ({ x: v.x, z: v.z, yaw: NaN, pitch: 0 })), { x, z, yaw, pitch }];
    this.moved = true;
  }

  get gliding(): boolean {
    return this.glide !== null;
  }

  /** Hop (only from the ground). */
  jump(): void {
    if (!this.enabled || this.jumpY > 0 || this.jumpV > 0 || this.crouchT > 0.3) return;
    this.jumpV = JUMP_V;
    this.moved = true;
    haptic(10);
  }

  update(dt: number): void {
    this.crouchT += ((this.crouching ? 1 : 0) - this.crouchT) * (1 - Math.exp(-dt * 12));
    if (this.jumpV !== 0 || this.jumpY > 0) {
      this.jumpV -= GRAVITY * dt;
      this.jumpY += this.jumpV * dt;
      if (this.jumpY <= 0) {
        this.jumpY = 0;
        this.jumpV = 0;
      }
    }
    const k = this.keys;
    const s = this.stick;
    const turnKey = (k.has('arrowleft') ? 1 : 0) - (k.has('arrowright') ? 1 : 0);
    if (turnKey) this.turn(-turnKey * 1.8 * dt, 0);

    let ix = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0);
    let iy = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    if (s) {
      ix += s.dx;
      iy -= s.dy;
    }
    const mag = Math.hypot(ix, iy);
    if (mag > 1) {
      ix /= mag;
      iy /= mag;
    }

    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const speed = (k.has('shift') && this.crouchT < 0.2 ? SPRINT : WALK) * (1 - (1 - CROUCH_SPEED) * this.crouchT);
    const wantX = (-sin * iy + cos * ix) * speed;
    const wantZ = (-cos * iy - sin * ix) * speed;
    const f = 1 - Math.exp(-dt * 10);
    this.vx += (wantX - this.vx) * f;
    this.vz += (wantZ - this.vz) * f;
    // move in small sub-steps, colliding after each, so fast movement can't skip through thin walls
    const steps = Math.max(1, Math.ceil(dt / 0.016));
    for (let i = 0; i < steps; i++) {
      this.x += (this.vx * dt) / steps;
      this.z += (this.vz * dt) / steps;
      this.collide();
    }

    if (this.wheel !== 0) {
      const step = this.wheel * (1 - Math.exp(-dt * 10));
      this.wheel -= step;
      if (Math.abs(this.wheel) < 0.001) this.wheel = 0;
      this.x += -sin * step;
      this.z += -cos * step;
    }

    const g = this.glide?.[0];
    if (g && !this.look) {
      const last = this.glide!.length === 1;
      const gf = 1 - Math.exp(-dt * 3.5);
      const dx = g.x - this.x;
      const dz = g.z - this.z;
      // On intermediate legs, face the direction of travel; on the last leg, settle on the requested view.
      const tYaw = last ? g.yaw : Math.atan2(-dx, -dz);
      let dyaw = tYaw - this.yaw;
      dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
      if (last) {
        this.x += dx * gf;
        this.z += dz * gf;
        this.pitch += (g.pitch - this.pitch) * gf;
        this.yaw += dyaw * gf;
        if (Math.hypot(dx, dz) < 0.05 && Math.abs(dyaw) < 0.01) this.glide = null;
      } else {
        // Constant-speed leg so the walk-through doesn't ease to a crawl before the corner.
        const dist = Math.hypot(dx, dz) || 1;
        const step = Math.min(dist, 14 * dt);
        this.x += (dx / dist) * step;
        this.z += (dz / dist) * step;
        this.yaw += dyaw * (1 - Math.exp(-dt * 6));
        if (dist < 1) this.glide!.shift();
      }
    }

    this.collide();
  }

  private collide(): void {
    const b = this.bounds;
    this.x = Math.min(b.maxX, Math.max(b.minX, this.x));
    this.z = Math.min(b.maxZ, Math.max(b.minZ, this.z));
    for (let pass = 0; pass < 2; pass++) {
      for (const box of this.boxes) {
        if (box.minY !== undefined && 1.85 - this.eyeDrop < box.minY) continue; // crouched low enough to pass under it
        const cx = Math.min(box.maxX, Math.max(box.minX, this.x));
        const cz = Math.min(box.maxZ, Math.max(box.minZ, this.z));
        const dx = this.x - cx;
        const dz = this.z - cz;
        const d = Math.hypot(dx, dz);
        if (d >= RADIUS) continue;
        if (d > 1e-6) {
          this.x = cx + (dx / d) * RADIUS;
          this.z = cz + (dz / d) * RADIUS;
        } else {
          // Centre is inside the box: leave through the nearest face.
          const exits = [
            [this.x - box.minX, -1, 0],
            [box.maxX - this.x, 1, 0],
            [this.z - box.minZ, 0, -1],
            [box.maxZ - this.z, 0, 1],
          ].sort((p, q) => p[0] - q[0])[0];
          this.x += exits[1] * (exits[0] + RADIUS);
          this.z += exits[2] * (exits[0] + RADIUS);
        }
      }
    }
  }

  /** How far the eyes are lowered by crouching (metres). */
  get eyeDrop(): number {
    return this.crouchT * CROUCH_DROP;
  }

  /** Horizontal speed 0..1 for head-bob. */
  get speed(): number {
    return this.jumpY > 0 ? 0 : Math.min(1, Math.hypot(this.vx, this.vz) / WALK);
  }
}
