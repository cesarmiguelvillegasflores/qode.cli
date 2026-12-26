import { crearTextos } from "../../shared/language.ts";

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
        descripcion: "Elegir el tema de colores",
        titulo: "Tema",
        ayuda: "↑↓ vista previa · enter aplicar · esc cancelar",
        sistema: "Sistema (colores de la terminal)",
        soloInteractivo: "/theme solo funciona en modo interactivo",
        noAplicado: (tema, error) => `No se pudo aplicar ${tema}: ${error}`,
        desconocido: "tema desconocido",
    },
});
