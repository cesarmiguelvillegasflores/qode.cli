import { crearTextos } from "../../comun/idioma.ts";

export const textos = crearTextos({
    en: {
        ajustes: "Settings",
        cambiarModelo: "Switch model",
        mas: (filas: number) => `${filas} more`,
    },
    es: {
        ajustes: "Ajustes",
        cambiarModelo: "Cambiar modelo",
        mas: (filas) => `${filas} más`,
    },
});
