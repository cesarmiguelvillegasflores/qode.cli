import { crearTextos } from "../../comun/idioma.ts";

export const textos = crearTextos({
    en: {
        descripcion: "Choose the color theme",
        titulo: "Theme",
        ayuda: "↑↓ preview · enter apply · esc cancel",
        sistema: "System (terminal colors)",
        soloInteractivo: "/theme requires interactive mode",
        noAplicado: (tema: string, error: string) => `Could not apply ${tema}: ${error}`,
        desconocido: "unknown theme",
    },
    es: {
        descripcion: "Elige el tema de color",
        titulo: "Tema",
        ayuda: "↑↓ vista previa · enter aplicar · esc cancelar",
        sistema: "Sistema (colores del terminal)",
        soloInteractivo: "/theme requiere el modo interactivo",
        noAplicado: (tema, error) => `No se ha podido aplicar ${tema}: ${error}`,
        desconocido: "tema desconocido",
    },
});
