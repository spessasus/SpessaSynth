export const effectsConfig = {
    toggleLock: {
        title: "Przełącz blokadę",
        description:
            "Przełącz blokadę: Zapobiega zmianie parametrów efektu przez dane MIDI."
    },

    misc: {
        title: "Konfiguracja syntezatora",
        description: "Konfiguruj różnorakie ustawienia syntezatora.",

        blackMidiMode: {
            title: "Tryb black MIDI",
            description:
                "Przełącza tryb wysokiej wydajności, upraszczając wygląd i pogarszając jakość dźwięku"
        },

        customVibrato: {
            title: "Niestandardowe wibrato",
            description:
                "Niestandardowe wibrato: Niestandardowe wibrato, które może ulepszyć niektóre pliki MIDI dla SC-88Pro."
        },

        msgsCutoff: {
            title: "Ucinanie nut MSGS",
            description:
                "Emuluje zachowanie Microsoft GS Wavetable Synthesizer'a, które od razu ucina poprzednią nutę na tym samym klawiszu"
        },

        msgsKeyShift: {
            title: "Przesunięcie klawiszy MSGS",
            description:
                "Przesunięcie klawiszy MSGS: Wymuś próbki wysokości zamiast stosowania prawdziwego przesunięcia klawiszy, emulując Microsoft GS Wavetable Synthesizer'a"
        },

        interpolation: {
            description: "Wybierz metodę interpolacji",
            linear: "Interpolacja liniowa",
            nearestNeighbor: "Najbliższy sąsiad",
            cubic: "Interpolacja Sześcienna",
            sinc32: "Interpolacja Sinc (32 punkty)",
            sinc128: "Interpolacja Sinc (128 punktów, bardzo wolna)"
        },

        sampleRate: {
            title: "Częstotliwość próbkowania",
            description: "Zmień częstotliwość próbkowania syntezatora",
            warning:
                "Zmiana częstotliwości próbkowania wymaga przeładowania strony. Czy na pewno chcesz kontynuować?"
        },

        voiceCap: {
            title: "Limit głosów",
            description: "Maksymalna ilość głosów mogąca grać jednocześnie"
        },

        drumEditing: {
            title: "Edycja perkusji",
            description: "Zezwól na edycję perkusji przy użyciu MIDI"
        }
    },

    reverb: {
        title: "Konfiguracja pogłosu GS",
        description: "Ustaw jak ma brzmieć efekt pogłosu.",

        gain: {
            title: "Głośność: ",
            description:
                "Głośność: Ten parameter ustawia głośność efektu. Ten parametr NIE BĘDZIE zapisany do pliku MIDI w przypadku jego eksportu."
        },

        level: {
            title: "Poziom: ",
            description: "Poziom: Ten parametr ustawia ilość efektu."
        },

        preLowpass: {
            title: "Pre-LPF: ",
            description:
                "Pre-LPF: Do sygnału wchodzącego do efektu można zastosować filtr dolnoprzepustowy, aby ograniczyć zakres wysokich częstotliwości. " +
                "Wyższe wartości powodują większe tłumienie wysokich częstotliwości, " +
                "co daje bardziej stonowane brzmienie efektu."
        },

        character: {
            title: "Charakter: ",
            description:
                "Charakter: Ten parametr wybiera typ pogłosu. Wartości 0–5 to efekty pogłosu, " +
                "6 i 7 to efekty opóźnienia (delay), a 8 to pogłos Spessa 1."
        },

        time: {
            title: "Czas: ",
            description:
                "Czas: Ten parametr ustawia czas trwania pogłosu. " +
                "Wyższe wartości powodują dłuższe wybrzmiewanie."
        },

        delayFeedback: {
            title: "Sprzężenie zwrotne: ",
            description:
                "Sprzężenie zwrotne: Ten parametr jest używany, gdy Charakter pogłosu jest ustawiony na 6 lub 7. " +
                "Określa sposób powtarzania opóźnień. " +
                "Wyższe wartości powodują większą liczbę powtórzeń."
        },

        preDelayTime: {
            title: "Pre-delay: ",
            description:
                "Pre-delay: Ten parametr ustawia czas opóźnienia przed pojawieniem się dźwięku pogłosu. " +
                "Wyższe wartości powodują dłuższy czas pre-delay, symulując większą przestrzeń akustyczną."
        }
    },

    convolver: {
        title: "Konfiguracja pogłosu konwolucyjnego",
        description: "Ustaw brzmienie pogłosu opartego na konwolucji.",
        reloadConvolver: "Przeładuj w trybie konwolucji",
        reloadNormal: "Przeładuj ze standardowym pogłosem SpessaSynth",
        impulseResponse: {
            title: "Wybierz dźwięk pogłosu",
            description:
                "Wybierz plik audio, który będzie używany jako odpowiedź impulsowa pogłosu konwolucyjnego.",
            decodeError: {
                title: "Nie można załadować tego pliku",
                description:
                    "Wybranego pliku nie można zdekodować jako dźwięku. Zachowano bieżącą konfigurację."
            }
        }
    },

    chorus: {
        title: "Konfiguracja chóru GS",
        description: "Ustaw jak ma brzmieć efekt chóru.",

        gain: {
            title: "Głośność: ",
            description:
                "Głośność: Ten parameter ustawia głośność efektu. Ten parametr NIE BĘDZIE zapisany do pliku MIDI w przypadku jego eksportu."
        },

        level: {
            title: "Poziom: ",
            description: "Poziom: Ten parametr ustawia ilość efektu."
        },

        preLowpass: {
            title: "Pre-LPF: ",
            description:
                "Pre-LPF: Do sygnału wchodzącego do efektu można zastosować filtr dolnoprzepustowy, aby ograniczyć zakres wysokich częstotliwości. " +
                "Wyższe wartości powodują większe tłumienie wysokich częstotliwości, " +
                "co daje bardziej stonowane brzmienie efektu."
        },

        feedback: {
            title: "Sprzężenie zwrotne: ",
            description:
                "Sprzężenie zwrotne: Ten parametr ustawia szybkość (częstotliwość), z jaką modulowany jest dźwięk chóru. " +
                "Wyższe wartości powodują szybszą modulację."
        },

        delay: {
            title: "Opóźnienie: ",
            description:
                "Opóźnienie: Ten parametr ustawia czas opóźnienia efektu chóru."
        },

        rate: {
            title: "Rate: ",
            description:
                "Rate: Ten parametr ustawia szybkość (częstotliwość), z jaką modulowany jest dźwięk chóru. " +
                "Wyższe wartości powodują szybszą modulację."
        },

        depth: {
            title: "Głębokość: ",
            description:
                "Głębokość: Ten parametr ustawia głębokość modulacji dźwięku chóru. " +
                "Wyższe wartości powodują głębszą modulację."
        },

        sendLevelToReverb: {
            title: "Poziom wysyłki do pogłosu: ",
            description:
                "Poziom wysyłki do pogłosu: Ten parametr ustawia ilość sygnału chóru wysyłanego do pogłosu. " +
                "Wyższe wartości powodują wysłanie większej ilości sygnału."
        },

        sendLevelToDelay: {
            title: "Poziom wysyłki do delay: ",
            description:
                "Poziom wysyłki do delay: Ten parametr ustawia ilość sygnału chóru wysyłanego do efektu delay. " +
                "Wyższe wartości powodują wysłanie większej ilości sygnału."
        }
    },

    delay: {
        title: "Konfiguracja delay GS",
        description: "Ustaw jak ma brzmieć efekt delay.",

        gain: {
            title: "Głośność: ",
            description:
                "Głośność: Ten parameter ustawia głośność efektu. Ten parametr NIE BĘDZIE zapisany do pliku MIDI w przypadku jego eksportu."
        },

        level: {
            title: "Poziom: ",
            description: "Poziom: Ten parametr ustawia ilość efektu."
        },

        preLowpass: {
            title: "Pre-LPF: ",
            description:
                "Pre-LPF: Do sygnału wchodzącego do efektu można zastosować filtr dolnoprzepustowy, aby ograniczyć zakres wysokich częstotliwości. " +
                "Wyższe wartości powodują większe tłumienie wysokich częstotliwości, " +
                "co daje bardziej stonowane brzmienie efektu."
        },

        timeCenter: {
            title: "Czas centralny: ",
            description:
                "Czas centralny: Efekt delay ma trzy czasy opóźnienia: centralny, lewy i prawy (w odsłuchu stereo). " +
                "Czas centralny ustawia czas opóźnienia dla sygnału znajdującego się w centrum."
        },

        timeRatioLeft: {
            title: "Proporcja czasu lewego: ",
            description:
                "Proporcja czasu lewego: Ten parametr ustawia czas opóźnienia dla lewego kanału jako procent czasu centralnego (maks. 1,0 s)."
        },

        timeRatioRight: {
            title: "Proporcja czasu prawego: ",
            description:
                "Proporcja czasu prawego: Ten parametr ustawia czas opóźnienia dla prawego kanału jako procent czasu centralnego (maks. 1,0 s)."
        },

        levelCenter: {
            title: "Poziom centralny: ",
            description:
                "Poziom centralny: Ten parametr ustawia głośność centralnego opóźnienia. " +
                "Wyższe wartości powodują głośniejszy sygnał centralny."
        },

        levelLeft: {
            title: "Poziom lewy: ",
            description:
                "Poziom lewy: Ten parametr ustawia głośność lewego opóźnienia. " +
                "Wyższe wartości powodują głośniejszy sygnał lewy."
        },

        levelRight: {
            title: "Poziom prawy: ",
            description:
                "Poziom prawy: Ten parametr ustawia głośność prawego opóźnienia. " +
                "Wyższe wartości powodują głośniejszy sygnał prawy."
        },

        feedback: {
            title: "Sprzężenie zwrotne: ",
            description:
                "Sprzężenie zwrotne: Ten parametr wpływa na liczbę powtórzeń opóźnienia. " +
                "Przy wartości 0 opóźnienie nie będzie się powtarzać. " +
                "Wyższe wartości powodują większą liczbę powtórzeń. " +
                "Przy wartościach ujemnych (-) centralne opóźnienie będzie zawracane z odwróconą fazą. " +
                "Wartości ujemne są skuteczne przy krótkich czasach opóźnienia."
        },

        sendLevelToReverb: {
            title: "Poziom wysyłki do pogłosu: ",
            description:
                "Poziom wysyłki do pogłosu: Ten parametr ustawia ilość sygnału delay wysyłanego do pogłosu. " +
                "Wyższe wartości powodują wysłanie większej ilości sygnału."
        }
    },

    equalizer: {
        title: "Konfiguracja korektora GS",
        description:
            "Dostosuj barwę dźwięku za pomocą dwupasmowego korektora półkowego. " +
            "Przechodzi przez niego tylko suchy sygnał, pogłos, chór i delay nie.",

        activeChannels: {
            title: "Aktywne kanały",
            description:
                "Wybierz, które kanały przechodzą przez korektor. " +
                "Kanały z efektem Insertion używają zamiast tego jego przełącznika Wysyłki do korektora.",
            channelButton: "Przełącz korektor na kanale {0}"
        },

        lowFrequency: {
            title: "Częstotliwość niska: ",
            description:
                "Częstotliwość niska: Ten parametr ustawia częstotliwość półki niskich tonów, 200 Hz lub 400 Hz."
        },

        lowGain: {
            title: "Wzmocnienie niskie: ",
            description:
                "Wzmocnienie niskie: Ten parametr ustawia podbicie lub obcięcie niskich tonów, od -12 dB do +12 dB."
        },

        highFrequency: {
            title: "Częstotliwość wysoka: ",
            description:
                "Częstotliwość wysoka: Ten parametr ustawia częstotliwość półki wysokich tonów, 3 kHz lub 6 kHz."
        },

        highGain: {
            title: "Wzmocnienie wysokie: ",
            description:
                "Wzmocnienie wysokie: Ten parametr ustawia podbicie lub obcięcie wysokich tonów, od -12 dB do +12 dB."
        }
    },

    insertion: {
        title: "Konfiguracja efektu Insertion GS",
        description: "Wybierz efekt Insertion i ustaw, jak ma on brzmieć.",

        activeChannels: {
            title: "Aktywne kanały",
            description: "Wybierz, które kanały mają włączony efekt Insertion."
        },

        sendLevelToReverb: {
            title: "Poziom wysyłki do pogłosu: ",
            description:
                "Poziom wysyłki do pogłosu: Ten parametr ustawia ilość sygnału efektu wysyłanego do pogłosu. " +
                "Wyższe wartości powodują wysłanie większej ilości sygnału."
        },

        sendLevelToChorus: {
            title: "Poziom wysyłki do chóru: ",
            description:
                "Poziom wysyłki do chóru: Ten parametr ustawia ilość sygnału efektu wysyłanego do chóru. " +
                "Wyższe wartości powodują wysłanie większej ilości sygnału."
        },

        sendLevelToDelay: {
            title: "Poziom wysyłki do delay: ",
            description:
                "Poziom wysyłki do delay: Ten parametr ustawia ilość sygnału efektu wysyłanego do efektu delay. " +
                "Wyższe wartości powodują wysłanie większej ilości sygnału."
        },

        sendEQSwitch: {
            title: "Wysyłka do korektora",
            description:
                "Wysyłka do korektora: Przepuszcza sygnał efektu Insertion przez korektor. " +
                "Zmiana typu efektu włącza ją ponownie."
        }
    },

    xg: {
        reverb: {
            title: "Konfiguracja pogłosu XG",
            description:
                "Wybierz typ pogłosu Yamaha XG i skonfiguruj jego brzmienie.",
            return: {
                title: "Powrót: ",
                description:
                    "Powrót: Poziom wyjściowy efektu. 64 to standardowa głośność, 127 to +6dB."
            },
            pan: {
                title: "Panorama: ",
                description: "Panorama: Położenie stereo wyjścia efektu."
            }
        },

        chorus: {
            title: "Konfiguracja chóru XG",
            description:
                "Wybierz typ chóru Yamaha XG i skonfiguruj jego brzmienie.",
            return: {
                title: "Powrót: ",
                description:
                    "Powrót: Poziom wyjściowy efektu. 64 to standardowa głośność, 127 to +6dB."
            },
            pan: {
                title: "Panorama: ",
                description: "Panorama: Położenie stereo wyjścia efektu."
            },
            sendToReverb: {
                title: "Wysyłka do pogłosu: ",
                description:
                    "Wysyłka do pogłosu: Ilość sygnału chóru wysyłana do pogłosu. 64 to 100%."
            }
        },

        variation: {
            title: "Konfiguracja Variation XG",
            description:
                "Wybierz typ Variation Yamaha XG i skonfiguruj jego brzmienie. " +
                "Działa jako efekt systemowy lub jako efekt wstawki na pojedynczej partii.",
            return: {
                title: "Powrót: ",
                description:
                    "Powrót: Poziom wyjściowy efektu. 64 to standardowa głośność, 127 to +6dB."
            },
            pan: {
                title: "Panorama: ",
                description: "Panorama: Położenie stereo wyjścia efektu."
            },
            sendToReverb: {
                title: "Wysyłka do pogłosu: ",
                description:
                    "Wysyłka do pogłosu: Ilość sygnału Variation wysyłana do pogłosu (tylko w trybie systemowym). 64 to 100%."
            },
            sendToChorus: {
                title: "Wysyłka do chóru: ",
                description:
                    "Wysyłka do chóru: Ilość sygnału Variation wysyłana do chóru (tylko w trybie systemowym). 64 to 100%."
            },
            partNumber: {
                description:
                    'Kanał: Kanał przetwarzana przez efekt. "System" używa wysyłki Variation każdego kanału.',
                system: "System",
                off: "Wyłączony"
            }
        },

        insertion: {
            title: "Konfiguracja efektu Insertion XG",
            description:
                "Wybierz efekt Insertion, jego typ i skonfiguruj jego brzmienie. " +
                "Każdy efekt Insertion przetwarza pojedynczą partię.",
            block: "Efekt Insertion {0}",
            partNumber: {
                description: "Kanał: Kanał przetwarzana przez efekt wstawki.",
                off: "Wyłączony"
            }
        }
    },

    userDrumSet: {
        title: "Edytor perkusji użytkownika GS",
        description:
            "Zmodyfikuj perkusję użytkownika według własnych preferencji, edytując poszczególne klawisze. Należy pamiętać, że działa ona tylko w trybie GS.",

        selector: {
            description: "Wybierz zestaw perkusji, który chcesz zmodyfikować."
        },

        followPlaying: {
            title: "Śledź granie",
            description:
                "Zaznaczaj każdy klawisz grany na kanale perkusji, z klawiatury MIDI lub z utworu."
        },

        notInUse: {
            title: "Żaden kanał nie używa tego zestawu perkusji, więc zmian nie słychać.",
            description:
                "Wybierz ten zestaw perkusji na kanale perkusji. Utwór może go zmienić z powrotem własnymi zmianami programu.",
            use: "Użyj na kanale {0}"
        },

        strip: {
            description:
                "Kliknij lub przeciągnij, aby wybrać klawisz. Możesz też kliknąć klawisz na głównej klawiaturze. Oznaczone klawisze są zmienione, a grane klawisze migają."
        },

        changed: "Zmieniony",

        tools: {
            reset: {
                title: "Resetuj klawisz",
                description: "Przywróć domyślne ustawienia tego klawisza."
            },
            copy: {
                title: "Kopiuj",
                description: "Skopiuj ustawienia tego klawisza."
            },
            paste: {
                title: "Wklej",
                description: "Zastosuj skopiowane ustawienia do tego klawisza."
            }
        },

        keyParams: {
            preset: {
                description:
                    "Zestaw perkusji, z którego ten klawisz bierze dźwięk.",
                selectionPrompt: "Zmień źródłowy zestaw perkusji klawisza {0}"
            },
            sourceNoteNumber: {
                title: "Klawisz źródłowy: ",
                description:
                    "Klawisz źródłowego zestawu perkusji, który gra ten klawisz."
            },
            pitchCoarse: {
                title: "Wysokość: ",
                description: "Przesunięcie wysokości dźwięku tego klawisza.",
                value: "{0} półt."
            },
            level: {
                title: "Poziom: ",
                description: "Głośność tego klawisza. 120 oznacza brak zmiany."
            },
            pan: {
                title: "Stereo: ",
                description:
                    "Panorama tego klawisza, względem kanału. Skrajnie w lewo oznacza losową panoramę dla każdej nuty.",
                random: "Losowo"
            },
            reverbSend: {
                title: "Pogłos: ",
                description:
                    "Poziom wysyłki do pogłosu tego klawisza. Mnoży poziom kanału."
            },
            chorusSend: {
                title: "Chór: ",
                description:
                    "Poziom wysyłki do chóru tego klawisza. Mnoży poziom kanału."
            },
            variationSend: {
                // Variation is global name, delay is for GS
                title: "Opóźnienie: ",
                description:
                    "Poziom wysyłki do opóźnienia tego klawisza. Mnoży poziom kanału."
            },
            assignGroup: {
                title: "Grupa: ",
                off: "Wył.",
                description:
                    "Każdemu instrumentowi można nadać numer, a instrumenty o identycznym numerze " +
                    "są traktowane jako grupa przypisań. Żadne dwa instrumenty z tej samej grupy przypisań " +
                    "nie będą brzmieć jednocześnie. Jeśli podczas grania jednego instrumentu zostanie odebrana wiadomość MIDI " +
                    "na odtworzenie innego instrumentu z tej samej grupy przypisań, pierwszy instrument " +
                    "zostanie najpierw wyłączony. Jest to przydatny sposób, aby zapobiec jednoczesnemu brzmieniu " +
                    "dwóch instrumentów, które normalnie nie grałyby razem. Na przykład, ponieważ oczywiste jest, " +
                    "że hi-hat nie może jednocześnie wydawać dźwięku otwartego hi-hata i zamkniętego hi-hata, " +
                    "te dwa dźwięki mogłyby być przypisane do tej samej grupy przypisań (tego samego numeru), " +
                    "dzięki czemu nie brzmiałyby razem."
            },
            rxNoteOn: {
                title: "Odbieraj Note On",
                description: "Jeśli wyłączone, ten klawisz nie gra."
            },
            rxNoteOff: {
                title: "Odbieraj Note Off",
                description:
                    "Jeśli włączone, ten klawisz jest natychmiast odcinany po odebraniu Note Off."
            }
        }
    }
};
