// Qué comandos cubre un permiso. Una regla es un comando completo, que solo
// vale tal cual, o un prefijo («npm test *»), que vale con más argumentos.

import { separar } from "./ordenes.ts";
import { ordenSoloLectura } from "./soloLectura.ts";

interface Programa {
    // Las subórdenes de las que se puede permitir un prefijo. «run» lleva además
    // el nombre del guion.
    subordenes: readonly string[];
    // Los argumentos con los que el prefijo no vale: ejecutan otro programa o
    // cambian de dónde sale lo que se ejecuta.
    prohibido: RegExp;
}

// Antes de «--», cualquier opción de npm puede cambiar el shell o el proyecto.
const NODE: Programa = { subordenes: ["test", "run"], prohibido: /^-/ };

const PROGRAMAS = new Map<string, Programa>([
    // Sin las que leen (ya son libres) ni las que ejecutan comandos, como rebase.
    [
        "git",
        {
            subordenes: ["add", "commit", "switch", "merge", "push", "pull", "fetch"],
            prohibido: /^--(up|rece|exe|out)/,
        },
    ],
    ["npm", NODE],
    ["pnpm", NODE],
    ["yarn", NODE],
    ["bun", NODE],
    [
        "cargo",
        {
            subordenes: ["test", "build", "check", "clippy", "fmt"],
            prohibido: /^(--(config|manifest-path|target-dir)|-Z|-C)/,
        },
    ],
    ["go", { subordenes: ["test", "build", "vet"], prohibido: /^--?(exec|toolexec|modfile|overlay|o|C)(=|$)/ }],
]);

const PALABRA = /^[\w@][\w:.@/-]*$/;
const COMODIN = " *";

// Las palabras del prefijo de una orden, si se puede permitir por prefijo.
function prefijoDe([nombre, suborden, guion]: readonly string[]): string[] | undefined {
    if (!PROGRAMAS.get(nombre ?? "")?.subordenes.includes(suborden ?? "")) {
        return undefined;
    }
    if (suborden !== "run") {
        return [nombre!, suborden!];
    }
    return guion !== undefined && PALABRA.test(guion) ? [nombre!, suborden, guion] : undefined;
}

// Las palabras de una regla que es un prefijo; undefined si es un comando exacto.
function comoPrefijo(regla: string): string[] | undefined {
    if (!regla.endsWith(COMODIN)) {
        return undefined;
    }
    const palabras = regla.slice(0, -COMODIN.length).split(" ");
    return prefijoDe(palabras)?.length === palabras.length ? palabras : undefined;
}

const empiezaPor = (orden: readonly string[], prefijo: readonly string[]) =>
    prefijo.every((palabra, i) => orden[i] === palabra);

function cubre(prefijo: readonly string[], orden: readonly string[]) {
    if (!empiezaPor(orden, prefijo)) {
        return false;
    }
    const resto = orden.slice(prefijo.length);
    const fin = resto.indexOf("--");
    const { prohibido } = PROGRAMAS.get(prefijo[0]!)!;
    return !(fin === -1 ? resto : resto.slice(0, fin)).some((arg) => prohibido.test(arg));
}

/**
 * Las reglas con las que se recordaría un comando: los prefijos de sus órdenes
 * que no son de solo lectura o, si alguna no admite prefijo, el comando exacto.
 */
export function reglasPara(comando: string): string[] {
    const exacto = comando.trim();
    const ordenes = separar(exacto)?.filter((orden) => !ordenSoloLectura(orden));
    const prefijos = ordenes?.map((orden) => {
        const prefijo = prefijoDe(orden);
        return prefijo && cubre(prefijo, orden) ? prefijo.join(" ") + COMODIN : undefined;
    });
    return prefijos?.length && prefijos.every((regla) => regla !== undefined)
        ? [...new Set(prefijos)]
        : [exacto];
}

// Si las reglas permiten el comando: cada orden debe cumplir un prefijo o ser de
// solo lectura.
export function cumple(comando: string, reglas: readonly string[]) {
    const exacto = comando.trim();
    if (reglas.includes(exacto)) {
        return true;
    }
    const prefijos = reglas.map(comoPrefijo).filter((prefijo) => prefijo !== undefined);
    return (
        separar(exacto)?.every(
            (orden) => ordenSoloLectura(orden) || prefijos.some((prefijo) => cubre(prefijo, orden)),
        ) ?? false
    );
}

// Para prohibir se mira de más: basta con que una orden empiece por la regla,
// aunque el comando tenga sintaxis que separar() no entiende.
export function prohibe(comando: string, reglas: readonly string[]) {
    const palabras = (texto: string) => texto.replace(/["'\\]/g, "").split(/\s+/).filter(Boolean);
    const ordenes = comando.split(/[;&|\n()`]+/).map(palabras);
    return reglas.some((regla) => {
        if (regla === comando.trim()) {
            return true;
        }
        const comodin = regla.endsWith(COMODIN);
        const buscadas = palabras(comodin ? regla.slice(0, -COMODIN.length) : regla);
        return (
            buscadas.length > 0 &&
            ordenes.some(
                (orden) => empiezaPor(orden, buscadas) && (comodin || orden.length === buscadas.length),
            )
        );
    });
}
