export const exportFile = {
    button: {
        title: "Export File",
        description: "Export the composition to various formats"
    },

    formats: {
        title: "Choose format",
        formats: {
            wav: {
                button: {
                    title: "Audio (.wav, .ogg, .mp3)",
                    description:
                        "Export the song with modifications as a .wav, .ogg or .mp3 audio file"
                },
                options: {
                    title: "Audio export options",
                    description:
                        "Export the current MIDI file as audio applying all the modifications made via the synthesizer controller.",
                    confirm: "Export",
                    format: {
                        title: "Format",
                        description:
                            "Audio file format. WAV is lossless, Ogg Vorbis and MP3 are compressed and much smaller. Loop points are only written to WAV and Ogg Vorbis."
                    },
                    bitrate: {
                        title: "Bitrate",
                        description:
                            "Compression bitrate. Higher is better but produces larger files."
                    },
                    bitDepth: {
                        title: "Bit depth",
                        description:
                            "WAV sample format. 16-bit is fine for listening. 24-bit and 32-bit float are better for further editing, but produce larger files."
                    },
                    normalizeVolume: {
                        title: "Normalize volume",
                        description:
                            "Keep the volume at the same level, no matter how loud or quiet the MIDI is. Recommended."
                    },
                    additionalTime: {
                        title: "Additional time (s)",
                        description:
                            "Additional time at the end of the song to allow for the sound to fade. (seconds)"
                    },
                    sampleRate: {
                        title: "Sample rate",
                        description:
                            "Output file sample rate in Hz. Leave as is unless you know what you're doing."
                    },

                    separateChannels: {
                        title: "Separate channels",
                        description:
                            "Save each channel as a separate file. Useful for things like oscilloscope viewers. Note that this disables reverb and chorus.",
                        saving: {
                            title: "Channel files",
                            save: "Save channel {0}",
                            saveAll: "Save all",
                            saveFullMix: "Save full mix"
                        }
                    },
                    loopCount: {
                        title: "Loop count",
                        description: "The amount of times to loop the song"
                    }
                },
                exportMessage: {
                    message: "Exporting audio...",
                    addingEffects: "Adding effects...",
                    estimated: "Remaining:",
                    convertWav: "Encoding audio..."
                }
            },

            midi: {
                button: {
                    title: "MIDI (.mid)",
                    description:
                        "Export the MIDI file with the controller and instrument changes applied"
                }
            },

            video: {
                button: {
                    title: "Video (.webm, .mp4)",
                    description:
                        "Export the song as a video with the live renderer and keyboard visuals"
                },
                options: {
                    title: "Video export options",
                    description:
                        "Export the current MIDI file as video using the current renderer, note, keyboard and layout settings.",
                    confirm: "Export",
                    format: {
                        title: "Format",
                        description:
                            "Video container format. MP4 is more compatible but also less efficient."
                    },
                    resolution: {
                        title: "Resolution",
                        description:
                            "Video resolution. Auto uses the current canvas size."
                    },
                    frameRate: {
                        title: "Frame rate",
                        description:
                            "Frames per second, 15 to 240. If you don't know what this means, use 60."
                    }
                },
                exportMessage: {
                    message: "Exporting video...",
                    renderingAudio: "Rendering audio...",
                    renderingVideo: "Rendering video...",
                    invalidResolution: "Invalid resolution.",
                    webCodecsMissing:
                        "This browser can not export video. Use the latest version of Chrome or Firefox.",
                    failed: "Video export failed! (see console for details)."
                }
            },

            soundfont: {
                button: {
                    title: "SoundFont (.sf2, .sf3)",
                    description: "Export a SoundFont2 file"
                },

                options: {
                    title: "SF export options",
                    confirm: "Export",
                    trim: {
                        title: "Trim",
                        description:
                            "Export the soundfont trimmed to only use instruments and samples that the MIDI file uses"
                    },
                    compress: {
                        title: "Compress",
                        description:
                            "Compress samples with lossy Ogg Vorbis compression if uncompressed. Significantly reduces the file size." +
                            "If the soundfont was already compressed, it won't be uncompressed even if this option is disabled"
                    },
                    quality: {
                        title: "Compression quality",
                        description:
                            "The quality of compression. Higher is better"
                    }
                },

                exportMessage: {
                    message: "Exporting SoundFont..."
                }
            },

            sfe: {
                button: {
                    title: "SFe (.sf4)",
                    description:
                        "Export the SoundFont as SpessaSynth SFe, an extended SoundFont2 format"
                },

                options: {
                    title: "SFe export options",
                    message:
                        "SFe keeps features that SF2 cannot store, like extra generators, modulators and bank LSB. " +
                        "Note that SpessaSynth is currently the only software that can read these files.",
                    confirm: "Export"
                },

                exportMessage: {
                    message: "Exporting SFe..."
                }
            },

            dls: {
                button: {
                    title: "DLS (.dls)",
                    description: "Export the SoundFont as DLS"
                },
                warning: {
                    title: "DLS Export warning",
                    message:
                        "DLS export is limited and may produce broken files with large and complex SoundFonts.",
                    details: "More info",
                    confirm: "Export anyway"
                },

                exportMessage: {
                    message: "Exporting DLS..."
                }
            },

            rmidi: {
                button: {
                    title: "Embedded MIDI (.rmi)",
                    description:
                        "Export the modified MIDI with the embedded trimmed soundfont as a single file. " +
                        "Note that this format isn't widely supported"
                },

                progress: {
                    title: "Exporting embedded MIDI...",
                    loading: "Loading Soundfont and MIDI...",
                    modifyingMIDI: "Modifying MIDI...",
                    modifyingSoundfont:
                        "Trimming Soundfont... (this may take a while!)",
                    saving: "Saving RMIDI...",
                    done: "Done!"
                },

                options: {
                    title: "RMIDI export options",
                    description:
                        "Embed the current SoundFont + MIDI as RMIDI and apply all the modifications made via the synthesizer controller.",
                    confirm: "Export",
                    bankFormat: {
                        title: "Sound bank format",
                        description:
                            "The format of the embedded sound bank. SF2 works everywhere. SFe keeps everything the bank holds, such as the resonance boost of converted tracker modules, but only SFe-capable players can read it."
                    },
                    sfeHint:
                        "Only SFe-capable players (such as SpessaSynth) can read the embedded bank.",
                    compress: {
                        title: "Compress",
                        description:
                            "Compress the Soundfont with lossy Ogg Vorbis compression. Significantly reduces the file size. Recommended."
                    },
                    quality: {
                        title: "Compression quality",
                        description:
                            "The quality of compression. Higher is better."
                    },
                    bankOffset: {
                        title: "Bank offset",
                        description:
                            "The bank offset of the file. Value of 0 is recommended. Only change if you know what you're doing."
                    },
                    adjust: {
                        title: "Adjust MIDI",
                        description:
                            "Adjusts the MIDI file to the SoundFont. Leave this on unless you know what you're doing."
                    }
                }
            }
        },
        metadata: {
            songTitle: {
                title: "Title",
                description: "The song's title"
            },
            album: {
                title: "Album",
                description: "The song's album"
            },
            artist: {
                title: "Artist",
                description: "The song's artist"
            },
            albumCover: {
                title: "Album cover",
                description: "The song's album cover"
            },
            creationDate: {
                title: "Created",
                description: "The song's creation date"
            },
            genre: {
                title: "Genre",
                description: "The song's genre"
            },
            comment: {
                title: "Comment",
                description: "The song's comment"
            },
            duration: {
                title: "Duration",
                description: "The song's duration"
            },
            subject: {
                title: "Subject",
                description: "The song's subject"
            },
            software: {
                title: "Software",
                description: "The software used to write the song"
            }
        }
    }
};
