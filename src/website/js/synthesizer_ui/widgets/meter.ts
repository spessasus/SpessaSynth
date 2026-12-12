/**
 * Meter.ts
 * purpose: manages a single visualization meter, handles user changing the value if set to do so
 */

import { isMobile } from "../../utils/is_mobile.js";
import type { LocaleManager } from "../../manager/locale_manager.ts";
import { clamp } from "../../utils/other.ts";

export type MeterCallbackFunction = (
    clickedValue: number,
    meter: Meter
) => unknown;

/**
 * Options for creating a new Meter
 */
export interface MeterOptions {
    /**
     * The color in CSS, the theme's default meter color when left out
     */
    color?: string;

    /** If the smooth glide class should be added */
    smooth?: boolean;

    /** Locale path, will add .title and .description to it */
    localePath?: string;

    /** Locale manager */
    locale?: LocaleManager;

    /** Can be used instead of locale */
    rawText?: string;

    /** Args for description */
    localeArgs?: (string | number)[];

    /** Minimum value */
    min?: number;

    /** Maximum value */
    max?: number;

    /** Initial value and default value */
    def: number;

    /** Called when the value is edited */
    onEdit?: MeterCallbackFunction;

    /**
     * Rounds edited values to this step and calls onEdit only when the rounded value changes during a drag
     */
    step?: number;

    /** Called when the meter gets locked or unlocked */
    onLock?: (isLocked: boolean) => unknown;

    /** When the isActive state changes */
    activeChangeCallback?: (isActive: boolean) => unknown;

    /** Transform from the internal value into the displayed value */
    transform?: (value: number) => string;

    /**
     * Locale path of the text shown before the marker value in the meter text.
     */
    markerLocalePath?: string;
}

interface CurrentMeter {
    m: Meter;
    rect: DOMRect;
    activeChange?: (isActive: boolean) => unknown;
}

if (!isMobile) {
    document.addEventListener("pointerleave", () => {
        Meter.currentMeter?.activeChange?.(false);
        Meter.currentMeter = undefined;
    });
    document.addEventListener("pointerup", () => {
        Meter.currentMeter?.activeChange?.(false);
        Meter.currentMeter = undefined;
    });

    document.addEventListener("pointermove", (e) => {
        if (!Meter.currentMeter) {
            return;
        }
        const current = Meter.currentMeter;
        current.m.edit(e.clientX, current.rect);
        if (!current.m.isLocked) {
            current.m.toggleLock();
        }
    });
}

export class Meter {
    // Global tracking
    public static currentMeter?: CurrentMeter;
    public readonly defaultValue;
    public isLocked = false;
    public readonly div: HTMLDivElement;
    public readonly bar: HTMLDivElement;
    public currentValue;
    public max;
    private readonly min;
    private isShown = true;
    private isVisualValueSet = true;
    private readonly onLock;
    private readonly onEdit;
    private readonly step;
    // The last value given to onEdit in this drag, when a step is set
    private lastEdit?: number;
    private readonly text: HTMLParagraphElement;
    private readonly transform;
    private markerValue?: number;
    private readonly marker: HTMLDivElement;

    /**
     * Creates a new meter
     * @param color the color in css
     * @param smooth
     * @param localePath locale path, will add .title and .description to it
     * @param locale
     * @param localeArgs args for description
     * @param rawText can be used instead of locale
     * @param max
     * @param min
     * @param initialAndDefault
     * @param onEdit
     * @param step - round edits to this and skip repeated ones
     * @param onLock
     * @param activeChangeCallback - when the isActive state changes
     * @param transform - transform from the internal value into the displayed value
     * @param markerLocalePath - locale path of the text shown before the marker value
     */
    public constructor({
        color,
        smooth,
        localePath,
        locale,
        localeArgs = [],
        min = 0,
        max = 100,
        def,
        onEdit,
        step,
        onLock,
        activeChangeCallback,
        transform,
        markerLocalePath,
        rawText = ""
    }: MeterOptions) {
        this.min = min;
        this.max = max;
        this.currentValue = def;
        this.onLock = onLock;
        this.onEdit = onEdit;
        this.step = step;
        this.transform = transform;
        this.defaultValue = def;

        this.div = document.createElement("div");
        this.div.classList.add("synthui_meter", "synthui_control");
        if (color) {
            this.div.style.borderColor = color;
        } else {
            this.div.classList.add("default_color");
        }
        if (locale) {
            locale.bindTooltip(
                this.div,
                localePath + ".description",
                localeArgs
            );
        }

        this.bar = document.createElement("div");
        this.bar.classList.add("synthui_meter_bar");
        if (smooth) {
            this.bar.classList.add("synthui_meter_bar_smooth");
        }
        this.bar.style.background = color ?? "";
        this.div.append(this.bar);

        this.marker = document.createElement("div");
        this.marker.classList.add("synthui_meter_marker");
        this.marker.hidden = true;
        this.div.append(this.marker);

        this.text = document.createElement("p");
        this.text.classList.add("synthui_meter_text");
        this.div.append(this.text);

        if (onEdit) {
            // Add mobile
            if (isMobile) {
                this.div.addEventListener("click", (e) => {
                    e.preventDefault();
                    this.lastEdit = undefined;
                    this.edit(e.clientX, this.div.getBoundingClientRect());
                    this.toggleLock();
                });
            } else {
                this.div.addEventListener("pointerdown", (e) => {
                    e.preventDefault();
                    if (e.button === 0) {
                        if (Meter.currentMeter) {
                            return;
                        }
                        const rect = this.div.getBoundingClientRect();
                        activeChangeCallback?.(true);
                        Meter.currentMeter = {
                            m: this,
                            rect,
                            activeChange: activeChangeCallback
                        };
                        // A new drag always sends its first value
                        this.lastEdit = undefined;
                        this.edit(e.clientX, rect);
                        if (!Meter.currentMeter.m.isLocked) {
                            Meter.currentMeter.m.toggleLock();
                        }
                    } else {
                        // Other, lock it
                        this.toggleLock();
                    }
                });
            }
            // QoL
            this.text.addEventListener("contextmenu", (e) => {
                e.preventDefault();
            });

            this.div.classList.add("editable");
        }
        // The text is set last, as setting it draws the meter
        if (locale && markerLocalePath) {
            locale.bindObjectProperty(this, "markerText", markerLocalePath);
        }
        if (locale) {
            locale.bindObjectProperty(this, "meterText", localePath + ".title");
        } else {
            this._meterText = rawText;
        }
        this.update(def, true);
    }

    private _markerText = "";

    public set markerText(value: string) {
        this._markerText = value;
        this.update(this.currentValue, true);
    }

    private _meterText = "";

    public set meterText(value: string) {
        this._meterText = value;
        this.update(this.currentValue, true);
    }

    /**
     * Turns a pointer position over the meter into a value and passes it to onEdit
     */
    public edit(clientX: number, rect: DOMRect) {
        if (!this.onEdit) {
            return;
        }
        const percentage = clamp((clientX - rect.left) / rect.width, 0, 1);
        let value = percentage * (this.max - this.min) + this.min;
        if (this.step !== undefined) {
            value = Math.round(value / this.step) * this.step;
            // We compare against the last sent value, not the shown one, because the synth may still answer earlier steps.
            // If the song changes the value mid-drag, holding still does not send it again until the pointer reaches another step.
            if (value === this.lastEdit) {
                return;
            }
            this.lastEdit = value;
        }
        this.onEdit(value, this);
    }

    public toggleLock() {
        if (this.onLock === undefined) {
            // No callback, it can't be locked
            return;
        }
        this.div.classList.toggle("locked", !this.isLocked);
        this.isLocked = !this.isLocked;
        this.onLock(this.isLocked);
    }

    public show() {
        this.isShown = true;
        if (!this.isVisualValueSet) {
            this.draw();
        }
    }

    public hide() {
        this.isShown = false;
    }

    /**
     * Updates a given meter to a given value
     */
    public update(value: number, force = false) {
        if (value === this.currentValue && !force) {
            return;
        }
        this.currentValue = value;
        if (this.isShown) {
            this.draw();
        } else {
            this.isVisualValueSet = false;
        }
    }

    /**
     * Draws a thin line at the given value and shows it in the text, undefined removes it
     */
    public setMarker(value?: number) {
        if (value === this.markerValue) {
            return;
        }
        this.markerValue = value;
        if (this.isShown) {
            this.draw();
        } else {
            this.isVisualValueSet = false;
        }
    }

    public reset() {
        this.update(this.defaultValue);
    }

    /**
     * Draws the current value.
     */
    private draw() {
        const percentage = clamp(
            (this.currentValue - this.min) / (this.max - this.min),
            0,
            1
        );
        this.bar.style.width = `${percentage * 100}%`;
        const v = Math.round(this.currentValue * 100) / 100;
        const transformed = this.transform ? this.transform(v) : v.toString();
        let text = this._meterText + transformed;
        if (this.markerValue === undefined) {
            this.marker.hidden = true;
        } else {
            this.marker.hidden = false;
            const m = Math.round(this.markerValue * 100) / 100;
            text += ` (${this._markerText}${this.transform ? this.transform(m) : m})`;
        }
        this.text.textContent = text;
        this.isVisualValueSet = true;
    }
}
