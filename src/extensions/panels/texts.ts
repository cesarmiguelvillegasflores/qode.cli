import { crearTextos } from "../../shared/language.ts";

export const textos = crearTextos({
    en: {
        ajustes: "Settings",
        cambiarModelo: "Switch model",
        mas: (filas: number) => `${filas} more`,
        parte: (desde: number, hasta: number, total: number) =>
            `↕ Lines ${desde}-${hasta} of ${total} · pgup/pgdn or the wheel to read it all`,
    },
    es: {
        ajustes: "Ajustes",
        cambiarModelo: "Cambiar modelo",
        mas: (filas) => `${filas} más`,
        parte: (desde, hasta, total) =>
            `↕ Líneas ${desde}-${hasta} de ${total} · re pág/av pág o la rueda para leerlo todo`,
    },
});
