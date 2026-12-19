import type { BaseRenderer } from "./renderer.ts";

/**
 * Moves the note particles and emits new ones from the pressed keys, without drawing them.
 * The particles follow the keyboard, so they also show for live and external MIDI input.
 * @param time The current time, the same clock as the keyboard.
 */
export function updateParticles(this: BaseRenderer, time: number) {
    if (this.width <= 0 || this.height <= 0) {
        return;
    }
    const particles = this.noteParticles;
    // The particles fly in a fixed direction, so they are made again when it changes
    const layout = (this.vertical ? 2 : 0) + (this.notesFall ? 1 : 0);
    if (layout !== particles.layout) {
        particles.clear();
        particles.layout = layout;
    }
    particles.update(time, this.width, this.height);
    const canvasWidth = this.vertical ? this.height : this.width;
    const canvasHeight = this.vertical ? this.width : this.height;
    const keyRange = this._keyRange;
    const keyStep =
        (canvasWidth + this.widthOffset) / (keyRange.max - keyRange.min + 1);
    // They come out of the line where the notes get pressed
    const fallingTime = this.noteFallingTime + this.noteAfterTriggerTime;
    const hitPosition =
        fallingTime > 0
            ? (this.noteAfterTriggerTime / fallingTime) * canvasHeight
            : 0;
    const hitLine = this.notesFall ? canvasHeight - hitPosition : hitPosition;
    // And fly away from the keyboard
    const direction = this.notesFall ? -1 : 1;
    const forceMaxVelocity = this.keyboard.forceMaxVelocity;
    for (const [note, keys] of this.keyboard.pressed) {
        if (note < keyRange.min || note > keyRange.max) {
            continue;
        }
        for (const key of keys) {
            const justHit = key.pressTime > particles.previousTime;
            // Short notes can be released before the next frame, they still get their burst
            if (key.releaseTime !== undefined && !justHit) {
                continue;
            }
            // Channels past 16 share the part settings, like the waveforms
            const part = this.parts[key.channel % 16];
            if (!part.render) {
                continue;
            }
            const pitchShift = this.showVisualPitch
                ? part.visualPitchTranspose * keyStep
                : 0;
            // The pressed key already has the whole key shift,
            // So we only add fraction
            const shift = part.transpose + (part.isDrum ? 0 : this.transpose);
            const center =
                keyStep *
                    (note - keyRange.min + 0.5 + (shift - Math.trunc(shift))) +
                this.xOffset +
                pitchShift;
            particles.emit(
                this.vertical ? hitLine : center,
                this.vertical ? center : hitLine,
                this.vertical ? direction : 0,
                this.vertical ? 0 : direction,
                keyStep,
                canvasHeight,
                key.channel,
                forceMaxVelocity ? 1 : key.velocity / 127,
                justHit
            );
        }
    }
}
