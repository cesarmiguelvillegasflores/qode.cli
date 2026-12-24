import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CARPETA_PALETAS, SISTEMA, TEMAS } from "./catalogo.ts";

// Los temas de Pi no pintan el fondo general ni lo que se escribe en el editor:
// salen con los colores por defecto de la terminal. Con un tema de qode activo
// se le piden a la terminal el texto (OSC 10) y el fondo (OSC 11) del tema, y se
// le devuelven los suyos (OSC 110 y 111) al pasar a otro tema o al salir. Van
// siempre juntos: con uno solo, el texto podría no verse sobre el fondo.

export const RESTAURAR_COLORES = "\x1b]110\x1b\\\x1b]111\x1b\\";

export interface ColoresBase {
    texto: string;
    fondo: string;
}

export function secuenciaColores({ texto, fondo }: ColoresBase): string {
    return `\x1b]10;${texto}\x1b\\\x1b]11;${fondo}\x1b\\`;
}

type Valor = string | number;

interface TemaJson {
    vars?: Record<string, Valor>;
    colors?: { text?: Valor };
    export?: { pageBg?: Valor };
}

const HEX = /^#[0-9a-f]{6}$/i;

// Un color del tema, directo o como nombre de una variable.
function resolver(tema: TemaJson, color: Valor | undefined): string | undefined {
    let valor = color;
    const vistos = new Set<string>();
    while (typeof valor === "string" && !HEX.test(valor)) {
        if (vistos.has(valor)) {
            return undefined;
        }
        vistos.add(valor);
        valor = tema.vars?.[valor];
    }
    return typeof valor === "string" ? valor.toLowerCase() : undefined;
}

// El texto es `colors.text` y el fondo, `export.pageBg`.
export function coloresDeTema(tema: TemaJson): ColoresBase | undefined {
    const texto = resolver(tema, tema.colors?.text);
    const fondo = resolver(tema, tema.export?.pageBg);
    return texto && fondo ? { texto, fondo } : undefined;
}

export function leerColores(): Map<string, ColoresBase> {
    const colores = new Map<string, ColoresBase>();
    for (const { nombre } of TEMAS) {
        const ruta = join(CARPETA_PALETAS, `${nombre}.json`);
        const base = coloresDeTema(JSON.parse(readFileSync(ruta, "utf8")));
        if (base) {
            colores.set(nombre, base);
        }
    }
    return colores;
}

// Con `system` o un par claro/oscuro guardados, Pi sigue los colores de la
// terminal: si qode los cambiara, la terminal avisaría del cambio y Pi
// volvería a aplicar el tema guardado encima de la vista previa de /settings.
// Solo es seguro con un tema fijo guardado, o mientras /theme está abierto,
// porque su vista previa deja de seguir a la terminal.
export function puedeCambiarColores(
    ajuste: string | undefined,
    eligiendo: boolean,
): boolean {
    return eligiendo || (ajuste !== undefined && ajuste !== SISTEMA && !ajuste.includes("/"));
}

// Los colores que qode puso en la terminal, o undefined si son los de ella.
export type ColoresPuestos = ColoresBase | undefined;

// La secuencia que lleva la terminal a los colores del tema activo, o undefined
// si ya los tiene. Un tema que no es de qode deja los de la terminal.
export function cambioDeColores(
    puestos: ColoresPuestos,
    temaActivo: string | undefined,
    colores: ReadonlyMap<string, ColoresBase>,
): { secuencia: string; puestos: ColoresPuestos } | undefined {
    const deseados = temaActivo ? colores.get(temaActivo) : undefined;
    if (deseados?.texto === puestos?.texto && deseados?.fondo === puestos?.fondo) {
        return undefined;
    }
    return {
        secuencia: deseados ? secuenciaColores(deseados) : RESTAURAR_COLORES,
        puestos: deseados,
    };
}
