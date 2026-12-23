import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CARPETA_PALETAS, SISTEMA, TEMAS } from "./catalogo.ts";

// Los temas de Pi no pintan el fondo general: es el de la terminal. Con un
// tema de qode activo se le pide a la terminal el fondo del tema (OSC 11), y
// se le devuelve el suyo (OSC 111) al pasar a otro tema o al salir.

export const RESTAURAR_FONDO = "\x1b]111\x1b\\";

export function secuenciaFondo(color: string): string {
    return `\x1b]11;${color}\x1b\\`;
}

interface TemaJson {
    vars?: Record<string, string | number>;
    export?: { pageBg?: string | number };
}

const HEX = /^#[0-9a-f]{6}$/i;

// El fondo del tema es `export.pageBg`, directo o como nombre de una variable.
export function fondoDeTema(tema: TemaJson): string | undefined {
    let valor = tema.export?.pageBg;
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

export function leerFondos(): Map<string, string> {
    const fondos = new Map<string, string>();
    for (const { nombre } of TEMAS) {
        const ruta = join(CARPETA_PALETAS, `${nombre}.json`);
        const fondo = fondoDeTema(JSON.parse(readFileSync(ruta, "utf8")));
        if (fondo) {
            fondos.set(nombre, fondo);
        }
    }
    return fondos;
}

// Con `system` o un par claro/oscuro guardados, Pi sigue los colores de la
// terminal: si qode cambiara el fondo, la terminal avisaría del cambio y Pi
// volvería a aplicar el tema guardado encima de la vista previa de /settings.
// Solo es seguro con un tema fijo guardado, o mientras /theme está abierto,
// porque su vista previa deja de seguir a la terminal.
export function puedeCambiarFondo(
    ajuste: string | undefined,
    eligiendo: boolean,
): boolean {
    return eligiendo || (ajuste !== undefined && ajuste !== SISTEMA && !ajuste.includes("/"));
}

// El fondo que qode puso en la terminal, o undefined si es el de la terminal.
export type FondoPuesto = string | undefined;

// La secuencia que lleva la terminal al fondo del tema activo, o undefined si
// ya lo tiene. Un tema que no es de qode deja el fondo de la terminal.
export function cambioDeFondo(
    puesto: FondoPuesto,
    temaActivo: string | undefined,
    fondos: ReadonlyMap<string, string>,
): { secuencia: string; puesto: FondoPuesto } | undefined {
    const deseado = temaActivo ? fondos.get(temaActivo) : undefined;
    if (deseado === puesto) {
        return undefined;
    }
    return {
        secuencia: deseado ? secuenciaFondo(deseado) : RESTAURAR_FONDO,
        puesto: deseado,
    };
}
