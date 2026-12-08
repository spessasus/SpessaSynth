export const effectsConfig = {
    toggleLock: {
        title: "Toggle Lock",
        description:
            "Toggle Lock: Prevent MIDI data from changing the effect's parameters."
    },

    misc: {
        title: "Synthesizer configuration",
        description: "Configure miscellaneous settings of the synthesizer.",

        interpolation: {
            description:
                "Interpolation: Select the synthesizer's interpolation method",
            linear: "Linear Interpolation",
            nearestNeighbor: "Nearest neighbor",
            cubic: "Cubic Interpolation",
            sinc32: "Sinc Interpolation (32-point)",
            sinc128: "Sinc Interpolation (128-point, very slow)"
        },

        sampleRate: {
            title: "Sample Rate",
            description:
                "Sample Rate: Change the sample rate of the synthesizer",
            warning:
                "Changing the sample rate requires a reload of the page. Are you sure you want to continue?"
        },

        voiceCap: {
            title: "Voice Cap",
            description:
                "Voice Cap: The maximum amount of voices allowed to play at once"
        },

        customVibrato: {
            title: "Custom Vibrato",
            description:
                "Custom Vibrato: Non-standard vibrato which may enhance some SC-88Pro MIDI files."
        },

        msgsCutoff: {
            title: "MSGS Note Cutoff",
            description:
                "MSGS Note Cutoff: Immediately cuts off the previous note on the same key, emulating the Microsoft GS Wavetable Synthesizer"
        },

        msgsKeyShift: {
            title: "MSGS Key Shift",
            description:
                "MSGS Key Shift: Force pitch samples instead of applying a real key shift, emulating the Microsoft GS Wavetable Synthesizer"
        },

        blackMidiMode: {
            title: "Black MIDI Mode",
            description:
                "Black MIDI Mode: Toggles the High Performance Mode, simplifying the look and killing the notes faster"
        },

        drumEditing: {
            title: "Drum Editing",
            description:
                "Drum Editing: Allow editing drum instruments via MIDI system exclusive messages"
        }
    },

    reverb: {
        title: "GS Reverb Configuration",
        description: "Configure how the reverb effect sounds.",

        gain: {
            title: "Gain: ",
            description:
                "Gain: This parameter sets the gain of the effect. Note that this WILL NOT be saved in the MIDI file if exported."
        },

        level: {
            title: "Level: ",
            description: "Level: This parameter sets the amount of the effect."
        },

        preLowpass: {
            title: "Pre-LPF: ",
            description:
                "Pre-LPF: A low-pass filter can be applied to the sound coming into the effect to cut the high frequency range. " +
                "Higher values will cut more of the high frequencies," +
                " resulting in a more mellow effect sound."
        },

        character: {
            title: "Character: ",
            description:
                "Character: This parameter selects the type of reverb. 0–5 are reverb effects," +
                " 6 and 7 are delay effects, and 8 is the Spessa 1 reverb."
        },

        time: {
            title: "Time: ",
            description:
                "Time: This parameter sets the time over which the reverberation will continue. " +
                "Higher values result in longer reverberation."
        },

        delayFeedback: {
            title: "Feedback: ",
            description:
                "Feedback: This parameter is used when the Reverb Character is set to 6 or 7. " +
                "It sets the way in which delays repeat. " +
                "Higher values result in more delay repeats."
        },

        preDelayTime: {
            title: "Pre-delay: ",
            description:
                "Pre-delay: This parameter sets the delay time until the reverberant sound is heard. " +
                "Higher values result in a longer pre-delay time, simulating a larger reverberant space."
        }
    },

    convolver: {
        title: "Convolver reverb configuration",
        description: "Configure how the convolution-based reverb sounds.",
        reloadConvolver: "Reload in Convolver mode",
        reloadNormal: "Reload with standard SpessaSynth reverb",
        impulseResponse: {
            title: "Select impulse response",
            description:
                "Select an audio file to use as the convolver reverb impulse response.",
            decodeError: {
                title: "Could not decode impulse response",
                description:
                    "The selected file could not be decoded as audio. The current impulse response was kept."
            }
        }
    },

    chorus: {
        title: "GS Chorus Configuration",
        description: "Configure how the chorus effects sounds.",

        gain: {
            title: "Gain: ",
            description:
                "Gain: This parameter sets the gain of the effect. Note that this WILL NOT be saved in the MIDI file if exported."
        },

        level: {
            title: "Level: ",
            description: "Level: This parameter sets the amount of the effect."
        },

        preLowpass: {
            title: "Pre-LPF: ",
            description:
                "Pre-LPF: A low-pass filter can be applied to the sound coming into the effect to cut the high frequency range. " +
                "Higher values will cut more of the high frequencies," +
                " resulting in a more mellow effect sound."
        },

        feedback: {
            title: "Feedback: ",
            description:
                "Feedback: This parameter sets the speed (frequency) at which the chorus sound is modulated. " +
                "Higher values result in faster modulation."
        },

        delay: {
            title: "Delay: ",
            description:
                "Delay: This parameter sets the delay time of the chorus effect."
        },

        rate: {
            title: "Rate: ",
            description:
                "Rate: This parameter sets the speed (frequency) at which the chorus sound is modulated. " +
                "Higher values result in faster modulation."
        },

        depth: {
            title: "Depth: ",
            description:
                "Depth: This parameter sets the depth at which the chorus sound is modulated. " +
                "Higher values result in deeper modulation."
        },

        sendLevelToReverb: {
            title: "Send Level To Reverb: ",
            description:
                "Send Level To Reverb: This parameter sets the amount of chorus sound that will be sent to the reverb. " +
                "Higher values result in more sound being sent."
        },

        sendLevelToDelay: {
            title: "Send Level To Delay: ",
            description:
                "Send Level To Delay: This parameter sets the amount of chorus sound that will be sent to the delay. " +
                "Higher values result in more sound being sent."
        }
    },

    delay: {
        title: "GS Delay Configuration",
        description: "Configure how the delay effect sounds.",

        gain: {
            title: "Gain: ",
            description:
                "Gain: This parameter sets the gain of the effect. Note that this WILL NOT be saved in the MIDI file if exported."
        },

        level: {
            title: "Level: ",
            description: "Level: This parameter sets the amount of the effect."
        },

        preLowpass: {
            title: "Pre-LPF: ",
            description:
                "Pre-LPF: A low-pass filter can be applied to the sound coming into the effect to cut the high frequency range. " +
                "Higher values will cut more of the high frequencies," +
                " resulting in a more mellow effect sound."
        },

        timeCenter: {
            title: "Time Center: ",
            description:
                "Time Center: The delay effect has three delay times; center, " +
                "left and right (when listening in stereo). " +
                "Delay Time Center sets the delay time of the delay located at the center."
        },

        timeRatioLeft: {
            title: "Time Ratio Left: ",
            description:
                "Time Ratio Left: This parameter sets the delay time of " +
                "the delay located at the left as a percentage of the Delay Time Center (up to a max. of 1.0 s)."
        },

        timeRatioRight: {
            title: "Time Ratio Right: ",
            description:
                "Time Ratio Right: This parameter sets the delay time of " +
                "the delay located at the right as a percentage of the Delay Time Center (up to a max. of 1.0 s)."
        },

        levelCenter: {
            title: "Level Center: ",
            description:
                "Level Center: This parameter sets the volume of the central delay. " +
                "Higher values result in a louder center delay."
        },
        levelLeft: {
            title: "Level Left: ",
            description:
                "Level Left: This parameter sets the volume of the left delay. " +
                "Higher values result in a louder left delay."
        },
        levelRight: {
            title: "Level Right: ",
            description:
                "Level Right: This parameter sets the volume of the right delay. " +
                "Higher values result in a louder right delay."
        },

        feedback: {
            title: "Feedback: ",
            description:
                "Feedback: This parameter affects the number of times the delay will repeat. " +
                "With a value of 0, the delay will not repeat. " +
                "With higher values there will be more repeats." +
                " With negative (-) values, the center delay will be fed back with inverted phase." +
                " Negative values are effective with short delay times."
        },

        sendLevelToReverb: {
            title: "Send Level To Reverb: ",
            description:
                "Send Level To Reverb: This parameter sets the amount of delay sound that will be sent to the reverb. " +
                "Higher values result in more sound being sent."
        }
    },

    equalizer: {
        title: "GS Equalizer Configuration",
        description:
            "Adjust the tone with the two-band shelving equalizer. " +
            "Only the dry sound passes through it, the reverb, chorus and delay do not.",

        activeChannels: {
            title: "Active Channels",
            description:
                "Select which channels pass through the equalizer. " +
                "Channels with the Insertion Effect use its Send To EQ switch instead.",
            channelButton: "Toggle equalizer on channel {0}"
        },

        lowFrequency: {
            title: "Low Frequency: ",
            description:
                "Low Frequency: This parameter sets the frequency of the low range shelf, 200 Hz or 400 Hz."
        },

        lowGain: {
            title: "Low Gain: ",
            description:
                "Low Gain: This parameter sets the amount of boost or cut for the low frequency range, from -12 dB to +12 dB."
        },

        highFrequency: {
            title: "High Frequency: ",
            description:
                "High Frequency: This parameter sets the frequency of the high range shelf, 3 kHz or 6 kHz."
        },

        highGain: {
            title: "High Gain: ",
            description:
                "High Gain: This parameter sets the amount of boost or cut for the high frequency range, from -12 dB to +12 dB."
        }
    },

    insertion: {
        title: "GS Insertion Effect Configuration",
        description:
            "Select the Insertion Effect and configure how it should sound.",

        activeChannels: {
            title: "Active Channels",
            description:
                "Select which channels have the Insertion Effect enabled."
        },

        sendLevelToReverb: {
            title: "Send Level To Reverb: ",
            description:
                "Send Level To Reverb: Adjust the send level of the sound that comes after the insertion effect to Reverb. " +
                "Higher values result in more sound being sent."
        },

        sendLevelToChorus: {
            title: "Send Level To Chorus: ",
            description:
                "Send Level To Chorus: Adjust the send level of the sound that comes after the insertion effect to Chorus. " +
                "Higher values result in more sound being sent."
        },

        sendLevelToDelay: {
            title: "Send Level To Delay: ",
            description:
                "Send Level To Delay: Adjust the send level of the sound that comes after the insertion effect to Delay. " +
                "Higher values result in more sound being sent."
        },

        sendEQSwitch: {
            title: "Send To EQ",
            description:
                "Send To EQ: Route the insertion effect output through the equalizer. " +
                "Changing the effect type turns it back on."
        }
    },

    xg: {
        reverb: {
            title: "XG Reverb Configuration",
            description:
                "Select the Yamaha XG reverb type and configure how it should sound.",
            return: {
                title: "Return: ",
                description:
                    "Return: The output level of the effect. 64 is unity gain, 127 is +6dB."
            },
            pan: {
                title: "Pan: ",
                description: "Pan: The stereo position of the effect output."
            }
        },

        chorus: {
            title: "XG Chorus Configuration",
            description:
                "Select the Yamaha XG chorus type and configure how it should sound.",
            return: {
                title: "Return: ",
                description:
                    "Return: The output level of the effect. 64 is unity gain, 127 is +6dB."
            },
            pan: {
                title: "Pan: ",
                description: "Pan: The stereo position of the effect output."
            },
            sendToReverb: {
                title: "Send To Reverb: ",
                description:
                    "Send To Reverb: The amount of the chorus output sent to the reverb. 64 is 100%."
            }
        },

        variation: {
            title: "XG Variation Configuration",
            description:
                "Select the Yamaha XG variation type and configure how it should sound. " +
                "It works either as a system effect or as an insertion effect on a single part.",
            return: {
                title: "Return: ",
                description:
                    "Return: The output level of the effect. 64 is unity gain, 127 is +6dB."
            },
            pan: {
                title: "Pan: ",
                description: "Pan: The stereo position of the effect output."
            },
            sendToReverb: {
                title: "Send To Reverb: ",
                description:
                    "Send To Reverb: The amount of the variation output sent to the reverb (system connection only). 64 is 100%."
            },
            sendToChorus: {
                title: "Send To Chorus: ",
                description:
                    "Send To Chorus: The amount of the variation output sent to the chorus (system connection only). 64 is 100%."
            },
            partNumber: {
                description:
                    "Part: The part processed by the effect. System uses the Variation send of every channel.",
                system: "System",
                off: "Off"
            }
        },

        insertion: {
            title: "XG Insertion Configuration",
            description:
                "Select an insertion effect, its type and configure how it should sound. " +
                "Each insertion effect processes a single part.",
            block: "Insertion Effect {0}",
            partNumber: {
                description:
                    "Part: The part processed by the insertion effect.",
                off: "Off"
            }
        }
    },

    userDrumSet: {
        title: "GS User Drum Set Editor",
        description:
            "Customize a GS User Drum Set to your liking by editing every note individually. Please note that this only works in GS mode.",

        selector: {
            description: "Select the User Drum Set you wish to modify."
        },

        followPlaying: {
            title: "Follow Playing",
            description:
                "Select each key as it is played on a drum channel, from a MIDI keyboard or the song."
        },

        notInUse: {
            title: "No channel is using this drum set right now.",
            description:
                "Select this drum set on the drum channel if you want to hear them.",
            use: "Use on channel {0}"
        },

        strip: {
            description:
                "Click or drag to select a key. You can also click the key on the main keyboard. Marked keys are changed, and keys flash when played."
        },

        changed: "Changed",

        tools: {
            reset: {
                title: "Reset Key",
                description: "Restore the default settings of this key."
            },
            copy: {
                title: "Copy",
                description: "Copy the settings of this key."
            },
            paste: {
                title: "Paste",
                description: "Apply the copied settings to this key."
            }
        },

        keyParams: {
            preset: {
                description: "The drum set this key takes its sound from.",
                selectionPrompt: "Change the source drum set of key {0}"
            },
            sourceNoteNumber: {
                title: "Source Key: ",
                description:
                    "The key of the source drum set that this key plays."
            },
            pitchCoarse: {
                title: "Pitch: ",
                description: "Pitch offset of this key.",
                value: "{0} st"
            },
            level: {
                title: "Level: ",
                description: "The volume of this key. 120 is unchanged."
            },
            pan: {
                title: "Pan: ",
                description:
                    "The panning of this key, relative to the channel. Fully left means random pan for every note.",
                random: "Random"
            },
            reverbSend: {
                title: "Reverb: ",
                description:
                    "The Reverb Send Level of the note on key {0}. Multiplicative of channel."
            },
            chorusSend: {
                title: "Chorus: ",
                description:
                    "The Chorus Send Level of the note on key {0}. Multiplicative of channel."
            },
            variationSend: {
                // Variation is global name, delay is for GS
                title: "Delay: ",
                description:
                    "The Delay Send Level of the note on key {0}. Multiplicative of channel."
            },
            assignGroup: {
                title: "Assign Group: ",
                off: "Off",
                description:
                    // Yoinked from sc 8850 manual
                    "Each Instrument can be given a number, and instruments with the identical number " +
                    "are treated as an Assign group. No two instruments of the same Assign group will " +
                    "sound together. If while one instrument is sounding, a MIDI message is received to " +
                    "play another instrument in the same Assign group, the first instrument will be " +
                    "turned off first. This is a useful way to prevent two instruments from sounding" +
                    " simultaneously that would not normally do so. For example, since it is obviously " +
                    "impossible for a hi-hat to simultaneously produce both an open hi-hat sound and a " +
                    "closed hi-hat sound, these two sounds could be set to the same Assign group (the " +
                    "same number) so that they would not sound together."
            },
            rxNoteOn: {
                title: "Receive Note On",
                description: "If disabled, this key does not play."
            },
            rxNoteOff: {
                title: "Receive Note Off",
                description:
                    "If enabled, drum notes instantly cut off when a Note Off is received on key {0}."
            }
        }
    }
};
