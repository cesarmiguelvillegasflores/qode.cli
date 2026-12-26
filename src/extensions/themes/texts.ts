import { createTexts } from "../../shared/language.ts";

export const texts = createTexts({
    en: {
        description: "Choose the color theme",
        title: "Theme",
        help: "↑↓ preview · enter apply · esc cancel",
        system: "System (terminal colors)",
        interactiveOnly: "/theme requires interactive mode",
        notApplied: (theme: string, error: string) => `Could not apply ${theme}: ${error}`,
        unknown: "unknown theme",
    },
    es: {
        description: "Elegir el tema de colores",
        title: "Tema",
        help: "↑↓ vista previa · enter aplicar · esc cancelar",
        system: "Sistema (colores de la terminal)",
        interactiveOnly: "/theme solo funciona en modo interactivo",
        notApplied: (theme, error) => `No se pudo aplicar ${theme}: ${error}`,
        unknown: "tema desconocido",
    },
});
