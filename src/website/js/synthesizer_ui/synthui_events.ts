/**
 * The events of the synthesizer UI and their arguments.
 */
export interface SynthUIEventMap {
    /**
     * A channel was muted or unmuted, by the mute or the solo buttons.
     */
    mute: [channel: number, isMuted: boolean];
    /**
     * A preset was picked in the channel's preset selector.
     */
    programChange: [channel: number];
    /**
     * The main or a channel's transpose was changed.
     */
    transpose: [];
    /**
     * The synthesizer UI was shown or hidden.
     */
    visibilityChange: [shown: boolean];
    /**
     * The GS/XG reset button sent this system exclusive message to the synth, without the 0xF0 byte.
     */
    reset: [message: Uint8Array];
}

type SynthUIEventListener<K extends keyof SynthUIEventMap> = (
    ...args: SynthUIEventMap[K]
) => unknown;

/**
 * The events the rest of the app can listen to.
 */
export class SynthUIEvents {
    private readonly listeners: {
        [K in keyof SynthUIEventMap]: SynthUIEventListener<K>[];
    } = {
        mute: [],
        programChange: [],
        transpose: [],
        visibilityChange: [],
        reset: []
    };

    /**
     * Adds a listener for the event.
     */
    public on<K extends keyof SynthUIEventMap>(
        name: K,
        listener: SynthUIEventListener<K>
    ) {
        this.listeners[name].push(listener);
    }

    /**
     * Calls every listener of the event.
     */
    public emit<K extends keyof SynthUIEventMap>(
        name: K,
        ...args: SynthUIEventMap[K]
    ) {
        for (const listener of this.listeners[name]) {
            listener(...args);
        }
    }
}
