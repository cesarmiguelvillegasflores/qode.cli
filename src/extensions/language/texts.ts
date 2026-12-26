import { crearTextos } from "../../shared/language.ts";
import type { Idioma } from "../../shared/language.ts";

// Cada idioma se nombra en el suyo, para que lo encuentre quien no entiende el
// que está puesto.
export const NOMBRES: Record<Idioma, string> = { en: "English", es: "Español" };

export const textos = crearTextos({
    en: {
        descripcion: "Choose the language",
        titulo: "Language",
        desconocido: (valor: string, opciones: string) =>
            `Unknown language: ${valor}. Use ${opciones}.`,
        cambiado: "Language changed to English",
        sinGuardar: (error: string) => `The language could not be saved: ${error}`,
    },
    es: {
        descripcion: "Elegir el idioma",
        titulo: "Idioma",
        desconocido: (valor, opciones) => `Idioma desconocido: ${valor}. Usa ${opciones}.`,
        cambiado: "Idioma cambiado a español",
        sinGuardar: (error) => `No se pudo guardar el idioma: ${error}`,
    },
});
