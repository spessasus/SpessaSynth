export const rendererSettingsLocale = {
    title: "Renderer settings",

    mode: {
        title: "Visualization mode",
        description: "Change the visualization mode of the channels",
        waveforms: "Waveforms",
        spectrumSplit: "Spectrum Split",
        spectrum: "Spectrum",
        filledWaveforms: "Filled Waveforms"
    },

    noteFallingTime: {
        title: "Note falling time (milliseconds)",
        description: "How fast the notes fall (visually)"
    },

    noteAfterTriggerTime: {
        title: "Note after trigger time (milliseconds)",
        description:
            "How long the notes fall after they get triggered. Zero means that they trigger at the bottom"
    },

    waveformThickness: {
        title: "Waveform line thickness (px)",
        description: "How thick the waveform lines are"
    },

    waveformSampleSize: {
        title: "Sample size",
        description:
            "How detailed the visualizations are (Note: high values might impact performance). Also note that high values will add a delay to the audio to sync the waveforms with the audio"
    },

    waveformAmplifier: {
        title: "Amplifier",
        description: "How vibrant the visualizaions are"
    },

    toggleExponentialGain: {
        title: "Enable exponential gain",
        description:
            "Make the differences in gain more visible by using exponential curve rather than linear for height calculation"
    },

    toggleDynamicGain: {
        title: "Enable dynamic gain",
        description:
            "Adjust the gain automatically so the highest point always touches the ceiling of the display"
    },

    toggleLogarithmicFrequency: {
        title: "Enable logarithmic frequency",
        description:
            "Spread the frequency bins in a logarithmic fashion, rather than linear. Recommended"
    },

    toggleNotesRendering: {
        title: "Show notes",
        description:
            "Enable rendering of the falling notes when playing a MIDI file"
    },

    toggleDrawingActiveNotes: {
        title: "Show active notes",
        description:
            "Enable notes lighting up and glowing when they get pressed"
    },

    toggleDrawingVisualPitch: {
        title: "Show visual pitch",
        description:
            "Enable notes sliding left or right when the pitch wheel is applied"
    },

    toggleDrawingPresetNames: {
        title: "Show preset names",
        description: "Enable showing current preset names for each waveform"
    },

    toggleRenderingParticles: {
        title: "Show note particles",
        description:
            "Enable fire-like particles coming out of the notes when they get pressed"
    },

    particleAmount: {
        title: "Particle amount",
        description: "How many particles come out of each pressed key"
    },

    particleHeight: {
        title: "Particle height",
        description: "How high the particles fly"
    },

    particleSize: {
        title: "Particle size",
        description: "The size of the particles"
    },

    particleWidth: {
        title: "Particle width",
        description: "How far the particles spread to the sides"
    },

    particleBrightness: {
        title: "Particle brightness",
        description: "How bright the particles are"
    },

    toggleRenderingDotDisplay: {
        title: "Show dot display",
        description: "Enable drawing the GS/XG Dot Display mesages"
    },

    toggleStabilizeWaveforms: {
        title: "Stabilize waveforms",
        description: "Enable oscilloscope triggering"
    },

    toggleRenderOnlyUsed: {
        title: "Render only used",
        description:
            "Show only waveforms for channels that are used in the current MIDI"
    }
};
