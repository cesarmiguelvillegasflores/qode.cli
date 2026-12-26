import { createTexts } from "../../shared/language.ts";

export const texts = createTexts({
    en: {
        command: "Dictate the message with your voice",
        recording: (time: string, key: string) => `● Recording ${time} · ${key} to finish · esc to cancel`,
        transcribing: "Transcribing…",
        silence: "Nothing was heard: check your microphone",
        noRecorder: "The recording stopped: check your microphone",
        failure: (reason: string) => `It could not be transcribed: ${reason}`,
        missing: (parts: string) => `Voice dictation needs ${parts}. It runs on your computer: no audio is sent anywhere.`,
        recorder: "a program to record",
        transcriber: "a program to transcribe",
        install: {
            linux: [
                "To record: parecord (package libpulse or pulseaudio-utils) or arecord (alsa-utils).",
                "To transcribe, one of these:",
                "  · Omarchy: omarchy-install-dictation-voxtype",
                "  · Other Linux: install voxtype (voxtype.io; on Arch, yay -S voxtype-bin), then voxtype setup --download",
                "  · pipx install openai-whisper",
                '  · whisper.cpp (whisper-cli), with "voiceModel": "/path/to/ggml-model.bin" in qode.json',
            ],
            darwin: [
                "To record: brew install sox",
                "To transcribe, one of these:",
                "  · pipx install openai-whisper",
                '  · brew install whisper-cpp, download a ggml model and set "voiceModel": "/path/to/it" in qode.json',
            ],
            other: ["It is not supported here yet. On Windows, Win+H dictates into any window."],
        },
    },
    es: {
        command: "Dictar el mensaje con la voz",
        recording: (time, key) => `● Grabando ${time} · ${key} para terminar · esc para cancelar`,
        transcribing: "Transcribiendo…",
        silence: "No se oyó nada: revisa tu micrófono",
        noRecorder: "La grabación se detuvo: revisa tu micrófono",
        failure: (reason) => `No se pudo transcribir: ${reason}`,
        missing: (parts) => `Para dictar con la voz falta ${parts}. Funciona en tu equipo: el audio no se envía a ningún sitio.`,
        recorder: "un programa para grabar",
        transcriber: "un programa para transcribir",
        install: {
            linux: [
                "Para grabar: parecord (paquete libpulse o pulseaudio-utils) o arecord (alsa-utils).",
                "Para transcribir, uno de estos:",
                "  · Omarchy: omarchy-install-dictation-voxtype",
                "  · Otro Linux: instala voxtype (voxtype.io; en Arch, yay -S voxtype-bin) y luego voxtype setup --download",
                "  · pipx install openai-whisper",
                '  · whisper.cpp (whisper-cli), con "voiceModel": "/ruta/al/modelo-ggml.bin" en qode.json',
            ],
            darwin: [
                "Para grabar: brew install sox",
                "Para transcribir, uno de estos:",
                "  · pipx install openai-whisper",
                '  · brew install whisper-cpp, descarga un modelo ggml y pon "voiceModel": "/ruta" en qode.json',
            ],
            other: ["Aquí todavía no está disponible. En Windows, Win+H dicta en cualquier ventana."],
        },
    },
});
