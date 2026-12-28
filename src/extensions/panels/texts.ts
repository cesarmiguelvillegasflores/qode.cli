import { createTexts } from "../../shared/language.ts";

export const texts = createTexts({
    en: {
        settings: "Settings",
        changeModel: "Switch model",
        part: (from: number, upTo: number, total: number) =>
            `↕ Lines ${from}-${upTo} of ${total} · pgup/pgdn or the wheel to read it all`,
    },
    es: {
        settings: "Ajustes",
        changeModel: "Cambiar modelo",
        part: (from, upTo, total) =>
            `↕ Líneas ${from}-${upTo} de ${total} · re pág/av pág o la rueda para leerlo todo`,
    },
});
