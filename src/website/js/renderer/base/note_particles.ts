import type { RendererCanvasFactory } from "./renderer.ts";
import { calculateRGB, RGBAOpacity } from "../../utils/calculate_rgb.ts";

// The particle limit, new particles are dropped when it is reached.
// The budgets below normally keep the count under it.
const MAX_PARTICLES = 4096;

// How many particles may be alive at once before every key emits less
const PARTICLE_BUDGET = 3000;

// How many times the note area may be covered by particles before every key emits less.
// It only kicks in with large particles, like a narrow key range with a big particle size
const PIXEL_BUDGET = 3;

// The average drawn area of a particle over its life, relative to its full size squared.
// Particles shrink from 1 to 0.3 of their size, see draw()
const MEAN_AREA = 0.46;

// Particles per second for each held note at full velocity
const EMIT_RATE = 131.4;

// Extra particles spawned at once when a note gets hit, at full velocity
const HIT_BURST = 14.6;

// Seconds
const MIN_LIFE = 0.35;
const MAX_LIFE = 0.8;

// Speed away from the keyboard, as a fraction of the note area length per second
const MIN_SPEED = 0.236;
const MAX_SPEED = 0.59;

// How far from the key center the particles start, in key widths
const SPREAD = 1.6;

// Sideways speed in key widths per second
const SIDE_SPEED = 2;

// Random speed change per second at 60 FPS, in particle sizes per second, makes the flames flicker
const WOBBLE = 12;

// Particle size in key widths
const MIN_SIZE = 0.504;
const MAX_SIZE = 1.26;
const MIN_SIZE_PX = 4;

// Opacity of a new particle, lower keeps the overlapping ones from adding up to white
const MAX_OPACITY = 0.658;

// How much the center of a particle is lightened towards white, 0 to 1
const CORE_LIGHTEN = 0.45;

// The most time a single frame emits for. A longer gap would spawn all of it at one spot
const MAX_FRAME_TIME = 0.25;
const DEFAULT_FRAME_TIME = 1 / 60;
const SPRITE_SIZE = 64;

/**
 * Fire-like particles emitted from the hit line by the pressed keys.
 *
 * Glow sprites are cached for performance.
 */
export class NoteParticles {
    /**
     * The time of the previous frame, even if it was long ago.
     * Keys pressed after it get the hit burst.
     */
    public previousTime = -Infinity;
    /**
     * The layout the particles were made in, see updateParticles.
     */
    public layout = -1;
    /**
     * If the particles should be added on top (dark backgrounds) or drawn normally (light ones).
     */
    public additive = true;
    /**
     * Multiplier of the number of particles.
     */
    public amount = 1;
    /**
     * Multiplier of the particle speed, which sets how high the flames reach.
     */
    public height = 1;
    /**
     * Multiplier of the particle size.
     */
    public size = 1;
    /**
     * Multiplier of the particle opacity.
     */
    public brightness = 1;
    /**
     * Multiplier of how far the particles spread sideways.
     */
    public width = 1;
    /**
     * If the particle limit and the budgets are ignored, for video export where speed does not matter.
     * The particle arrays grow as needed.
     */
    public uncapped = false;

    private count = 0;
    /**
     * How many particles the arrays can hold.
     */
    private capacity = MAX_PARTICLES;
    /**
     * Seconds since the last frame.
     */
    private frameTime = 0;
    /**
     * The time of the last update.
     */
    private lastTime = -Infinity;
    /**
     * The state of the random generator. It is seeded, so every video export lane
     * makes the same particles and the segments join without a jump.
     */
    private seed = 1;
    /**
     * Multiplier of the emission that keeps the particles within the budgets.
     */
    private budgetScale = 1;
    /**
     * Particles per second the keys asked for in this frame, without the hit bursts.
     */
    private requestedRate = 0;
    /**
     * Drawn pixels per second the keys asked for in this frame, without the hit bursts.
     */
    private requestedArea = 0;
    /**
     * The colors the sprites were made with.
     */
    private spriteColors = "";
    /**
     * X positions of the particles.
     */
    private x = new Float32Array(MAX_PARTICLES);
    /**
     * Y Positions of the particles.
     */
    private y = new Float32Array(MAX_PARTICLES);
    /**
     * X Velocity of the particles.
     */
    private vx = new Float32Array(MAX_PARTICLES);
    /**
     * Y Velocity of the particles.
     */
    private vy = new Float32Array(MAX_PARTICLES);
    /**
     * Remaining time of the particles.
     */
    private life = new Float32Array(MAX_PARTICLES);
    /**
     * Total life of the particles, in seconds.
     */
    private maxLife = new Float32Array(MAX_PARTICLES);
    /**
     * Sizes of the particles.
     */
    private sizes = new Float32Array(MAX_PARTICLES);
    /**
     * Sprite (channel color) index of the particles.
     */
    private channel = new Uint8Array(MAX_PARTICLES);
    private readonly sprites = new Array<HTMLCanvasElement | OffscreenCanvas>();
    private readonly canvasFactory;

    public constructor(canvasFactory: RendererCanvasFactory) {
        this.canvasFactory = canvasFactory;
    }

    /**
     * If any particles are still alive.
     */
    public get active() {
        return this.count > 0;
    }

    /**
     * Rebuilds the glow sprite of each channel.
     * @param colors the channel colors, as "rgb(r, g, b)" strings.
     */
    public setColors(colors: string[]) {
        // This is called on every resize, but the sprites only depend on the colors
        const colorKey = colors.join(";");
        if (colorKey === this.spriteColors) {
            return;
        }
        this.spriteColors = colorKey;
        this.sprites.length = 0;
        for (const color of colors) {
            const sprite = this.canvasFactory(SPRITE_SIZE, SPRITE_SIZE);
            const ctx:
                | CanvasRenderingContext2D
                | OffscreenCanvasRenderingContext2D
                | null = sprite.getContext("2d");
            if (!ctx) {
                throw new Error("Failed to acquire context!");
            }
            const half = SPRITE_SIZE / 2;
            const gradient = ctx.createRadialGradient(
                half,
                half,
                0,
                half,
                half,
                half
            );
            // A lighter center fading out through the channel color
            gradient.addColorStop(
                0,
                calculateRGB(color, (v) => v + (255 - v) * CORE_LIGHTEN)
            );
            gradient.addColorStop(0.25, color);
            gradient.addColorStop(1, RGBAOpacity(color, 0));
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
            this.sprites.push(sprite);
        }
    }

    public clear() {
        this.count = 0;
    }

    /**
     * Clears the particles and moves the clock to the given time.
     * Used while the particles are not drawn, so turning them back on does not count as a gap.
     * @param time the current time in seconds.
     */
    public reset(time: number) {
        this.clear();
        this.lastTime = time;
        this.previousTime = time;
    }

    /**
     * Updates all particles, removing dead ones as well.
     * @param time the current time in seconds, the same clock as the keyboard.
     * @param width the width of the note area, particles outside of it are removed.
     * @param height the height of the note area.
     */
    public update(time: number, width: number, height: number) {
        // The budget scale for this frame comes from what the keys asked for in the previous one
        const meanLife = (MIN_LIFE + MAX_LIFE) / 2;
        const expectedCount = this.requestedRate * meanLife;
        const expectedArea = this.requestedArea * meanLife;
        this.budgetScale = this.uncapped
            ? 1
            : Math.min(
                  1,
                  expectedCount > 0 ? PARTICLE_BUDGET / expectedCount : 1,
                  expectedArea > 0
                      ? (PIXEL_BUDGET * width * height) / expectedArea
                      : 1
              );
        this.requestedRate = 0;
        this.requestedArea = 0;

        // Delta Time
        const dt = time - this.lastTime;
        this.previousTime = this.lastTime;
        this.lastTime = time;
        if (dt < 0 || !Number.isFinite(dt)) {
            // The first frame or the time went back.
            // Count it as a single frame, so the keys pressed right now still emit
            this.clear();
            this.frameTime = DEFAULT_FRAME_TIME;
            return;
        }
        // After a long gap (a low frame rate or the rendering was stopped) the particles age by all of it.
        // The keys only emit up to MAX_FRAME_TIME worth
        this.frameTime = Math.min(dt, MAX_FRAME_TIME);
        if (dt === 0) {
            return;
        }
        const { x, y, vx, vy, life, sizes } = this;
        // The speed changes add up like a random walk, which grows with the square root of time.
        // Scaling by it keeps the flicker the same at any frame rate, and as tuned at 60 FPS
        const wobble = WOBBLE * Math.sqrt(dt * DEFAULT_FRAME_TIME);
        let i = 0;
        while (i < this.count) {
            life[i] -= dt;
            const half = sizes[i] / 2;
            if (
                life[i] <= 0 ||
                x[i] + half < 0 ||
                x[i] - half > width ||
                y[i] + half < 0 ||
                y[i] - half > height
            ) {
                // Swap with the last one, the order does not matter
                const last = --this.count;
                x[i] = x[last];
                y[i] = y[last];
                vx[i] = vx[last];
                vy[i] = vy[last];
                life[i] = life[last];
                this.maxLife[i] = this.maxLife[last];
                sizes[i] = sizes[last];
                this.channel[i] = this.channel[last];
                continue;
            }
            // Move
            vx[i] += (this.random() - 0.5) * wobble * sizes[i];
            vy[i] += (this.random() - 0.5) * wobble * sizes[i];
            x[i] += vx[i] * dt;
            y[i] += vy[i] * dt;
            i++;
        }
    }

    /**
     * Adds the particles for a single pressed key in this frame.
     * @param x the emission point x.
     * @param y the emission point y.
     * @param dirX the direction away from the keyboard, x (-1, 0 or 1).
     * @param dirY the direction away from the keyboard, y (-1, 0 or 1).
     * @param keyWidth the width of a single key in pixels.
     * @param areaLength the length of the note area along the direction in pixels.
     * @param channel the channel number.
     * @param velocity the note velocity, 0 to 1.
     * @param justHit if the note got pressed since the last frame.
     */
    public emit(
        x: number,
        y: number,
        dirX: number,
        dirY: number,
        keyWidth: number,
        areaLength: number,
        channel: number,
        velocity: number,
        justHit: boolean
    ) {
        const strength = 0.4 + 0.6 * velocity;
        const sizeBase = Math.max(MIN_SIZE_PX / keyWidth, MIN_SIZE);
        const rate = EMIT_RATE * strength * this.amount;
        const meanSize =
            keyWidth *
            (sizeBase + (MAX_SIZE - MIN_SIZE) / 2) *
            strength *
            this.size;
        // Counted even when nothing is emitted, so the budget still holds in the next frame
        this.requestedRate += rate;
        this.requestedArea += rate * meanSize * meanSize * MEAN_AREA;
        if (this.frameTime === 0) {
            return;
        }

        let toSpawn = rate * this.frameTime;
        if (justHit) {
            toSpawn += HIT_BURST * velocity * this.amount;
        }
        toSpawn *= this.budgetScale;
        // The fraction becomes a chance for one more particle
        let spawn = Math.floor(toSpawn);
        if (this.random() < toSpawn - spawn) {
            spawn++;
        }
        // Hit bursts are left out of the budget, so one attack does not hold back every key.
        // At extreme amounts a big chord can still reach the limit and the last keys lose their burst for that frame
        if (this.uncapped && this.count + spawn > this.capacity) {
            this.grow(this.count + spawn);
        }
        for (let n = 0; n < spawn && this.count < this.capacity; n++) {
            const i = this.count++;
            const speed =
                areaLength *
                (MIN_SPEED + this.random() * (MAX_SPEED - MIN_SPEED)) *
                strength *
                this.height;
            const side =
                (this.random() - 0.5) * SIDE_SPEED * keyWidth * this.width;
            const spread =
                (this.random() - 0.5) * SPREAD * keyWidth * this.width;
            // The side axis is the one that is not the direction
            this.x[i] = x + spread * Math.abs(dirY);
            this.y[i] = y + spread * Math.abs(dirX);
            this.vx[i] = dirX * speed + side * Math.abs(dirY);
            this.vy[i] = dirY * speed + side * Math.abs(dirX);
            const life = MIN_LIFE + this.random() * (MAX_LIFE - MIN_LIFE);
            this.life[i] = life;
            this.maxLife[i] = life;
            this.sizes[i] =
                keyWidth *
                (sizeBase + this.random() * (MAX_SIZE - MIN_SIZE)) *
                strength *
                this.size;
            this.channel[i] = channel % this.sprites.length;
        }
    }

    public draw(
        ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
    ) {
        if (this.count === 0) {
            return;
        }
        ctx.save();
        if (this.additive) {
            ctx.globalCompositeOperation = "lighter";
        }
        const { x, y, life, maxLife, sizes, channel, sprites } = this;
        // Canvas opacity stops at 1, so brightness above that does nothing
        const opacity = Math.min(1, MAX_OPACITY * this.brightness);
        for (let i = 0; i < this.count; i++) {
            const progress = life[i] / maxLife[i];
            // Shrink and fade out as the particle cools down
            const s = sizes[i] * (0.3 + 0.7 * progress);
            ctx.globalAlpha = opacity * progress * progress;
            ctx.drawImage(
                sprites[channel[i]],
                x[i] - s / 2,
                y[i] - s / 2,
                s,
                s
            );
        }
        ctx.restore();
    }

    /**
     * Makes the particle arrays big enough for the given count.
     */
    private grow(needed: number) {
        let capacity = this.capacity;
        while (capacity < needed) {
            capacity *= 2;
        }
        const resize = <T extends Float32Array | Uint8Array>(array: T) => {
            const bigger = new (array.constructor as new (n: number) => T)(
                capacity
            );
            bigger.set(array);
            return bigger;
        };
        this.x = resize(this.x);
        this.y = resize(this.y);
        this.vx = resize(this.vx);
        this.vy = resize(this.vy);
        this.life = resize(this.life);
        this.maxLife = resize(this.maxLife);
        this.sizes = resize(this.sizes);
        this.channel = resize(this.channel);
        this.capacity = capacity;
    }

    /**
     * A random number from 0 to 1 (mulberry32).
     */
    private random() {
        let t = (this.seed = (this.seed + 0x6d_2b_79_f5) >>> 0);
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
    }
}
