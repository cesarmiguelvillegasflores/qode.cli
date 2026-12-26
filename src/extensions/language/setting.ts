import { guardarAjuste, leerAjuste } from "../../shared/settings.ts";
import { esIdioma } from "../../shared/language.ts";
import type { Idioma } from "../../shared/language.ts";

const CLAVE = "language";

// El idioma elegido, o undefined si no se eligió o el archivo no es válido.
export function leerIdioma(ruta: string): Idioma | undefined {
    const valor = leerAjuste(ruta, CLAVE);
    return esIdioma(valor) ? valor : undefined;
}

export function guardarIdioma(ruta: string, idioma: Idioma) {
    guardarAjuste(ruta, CLAVE, idioma);
}
