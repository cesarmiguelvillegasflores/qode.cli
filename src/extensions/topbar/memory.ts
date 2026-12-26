import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { Uso, Ventana } from "./usage.ts";

// Junto a qode.json, en el directorio de Pi, pero aparte: se escribe a menudo
// y no debe arriesgar los ajustes.
export const ARCHIVO_USO = "qode-uso.json";

/** Lo último que se supo del uso de un plan, y cuándo. */
export interface Recuerdo {
    uso: Uso;
    cuando: number;
}

/**
 * Lo último que se supo del uso de cada plan (por `planDe()`), compartido por
 * todas las sesiones del proceso y, a través del archivo, por todas las
 * ventanas de qode abiertas: así una sesión nueva lo muestra al momento aunque
 * el proveedor no responda (Anthropic da 429 si se le pregunta seguido).
 */
export interface MemoriaDeUso {
    recordar(plan: string): Recuerdo | undefined;
    /** Termina cuando se escribe, o enseguida si ya había una escritura. */
    guardar(plan: string, uso: Uso, cuando?: number): Promise<void>;
    /** Trae del archivo lo más nuevo. Nunca falla. */
    actualizar(): Promise<void>;
}

function esNumero(valor: unknown): valor is number {
    return typeof valor === "number" && Number.isFinite(valor);
}

function esVentana(valor: unknown): valor is Ventana {
    const v = valor as Record<string, unknown> | null;
    return (
        typeof v === "object" &&
        v !== null &&
        esNumero(v["porcentaje"]) &&
        (v["nombre"] === undefined || typeof v["nombre"] === "string") &&
        (v["reinicio"] === undefined || esNumero(v["reinicio"]))
    );
}

function esUso(valor: unknown): valor is Uso {
    const u = valor as Record<string, unknown> | null;
    if (typeof u !== "object" || u === null) return false;
    if ("ventanas" in u) return Array.isArray(u["ventanas"]) && u["ventanas"].every(esVentana);
    return esNumero(u["gastado"]);
}

/** Los recuerdos válidos de un archivo; lo que no se entiende se ignora. */
export function leerRecuerdos(texto: string): Map<string, Recuerdo> {
    const recuerdos = new Map<string, Recuerdo>();
    let datos: unknown;
    try {
        datos = JSON.parse(texto);
    } catch {
        return recuerdos;
    }
    if (typeof datos !== "object" || datos === null || Array.isArray(datos)) return recuerdos;
    for (const [plan, valor] of Object.entries(datos)) {
        const r = valor as Record<string, unknown> | null;
        if (typeof r === "object" && r !== null && esUso(r["uso"]) && esNumero(r["cuando"])) {
            recuerdos.set(plan, { uso: r["uso"], cuando: r["cuando"] });
        }
    }
    return recuerdos;
}

/** Pasa a `destino` lo que en `origen` es más nuevo. */
function mezclar(destino: Map<string, Recuerdo>, origen: Map<string, Recuerdo>) {
    for (const [plan, recuerdo] of origen) {
        const actual = destino.get(plan);
        if (!actual || recuerdo.cuando > actual.cuando) {
            destino.set(plan, recuerdo);
        }
    }
}

async function leerArchivo(ruta: string): Promise<Map<string, Recuerdo>> {
    try {
        return leerRecuerdos(await readFile(ruta, "utf8"));
    } catch {
        return new Map();
    }
}

/**
 * Con `ruta`, la memoria se guarda en ese archivo; sin ella, solo vive en el
 * proceso. Todo es asíncrono para no frenar a Pi, y nunca hay dos escrituras
 * a la vez: lo que se guarda mientras tanto va en la siguiente.
 */
export function crearMemoria(ruta?: () => string): MemoriaDeUso {
    const recuerdos = new Map<string, Recuerdo>();
    let escribiendo = false;
    let pendiente = false;

    async function escribir() {
        if (!ruta) return;
        if (escribiendo) {
            pendiente = true;
            return;
        }
        escribiendo = true;
        try {
            const archivo = ruta();
            // Otra ventana de qode pudo guardar otro plan, o uno más nuevo.
            mezclar(recuerdos, await leerArchivo(archivo));
            await mkdir(dirname(archivo), { recursive: true });
            // Escribir aparte y renombrar: quien lea nunca ve un archivo a medias.
            const temporal = `${archivo}.${process.pid}.tmp`;
            await writeFile(temporal, `${JSON.stringify(Object.fromEntries(recuerdos))}\n`);
            await rename(temporal, archivo);
        } catch {
            // Sin disco, la memoria sigue funcionando en el proceso.
        } finally {
            escribiendo = false;
        }
        if (pendiente) {
            pendiente = false;
            void escribir();
        }
    }

    return {
        recordar: (plan) => recuerdos.get(plan),
        guardar(plan, uso, cuando = Date.now()) {
            recuerdos.set(plan, { uso, cuando });
            return escribir();
        },
        async actualizar() {
            if (ruta) {
                mezclar(recuerdos, await leerArchivo(ruta()));
            }
        },
    };
}
