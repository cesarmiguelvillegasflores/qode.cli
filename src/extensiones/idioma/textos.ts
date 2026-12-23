import { crearTextos } from "../../comun/idioma.ts";
import type { Idioma } from "../../comun/idioma.ts";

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
        descripcion: "Elegir idioma",
        titulo: "Idioma",
        desconocido: (valor, opciones) => `Idioma desconocido: ${valor}. Utilizar ${opciones}.`,
        cambiado: "Se ha cambiado el idioma al español",
        sinGuardar: (error) => `No se ha podido guardar el idioma: ${error}`,
    },
});
