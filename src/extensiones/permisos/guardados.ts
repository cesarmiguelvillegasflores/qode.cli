// Los permisos que se recuerdan entre sesiones. Van en la carpeta del agente,
// nunca en el proyecto: uno clonado podría traer los suyos.

import { mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";

export const ARCHIVO_PERMISOS = "qode-permisos.json";

export interface Lista {
    // Reglas de comandos (reglas.ts).
    bash: string[];
    // Nombres exactos de herramientas.
    tools: string[];
}

export interface Permisos {
    allow: Lista;
    deny: Lista;
}

interface Archivo extends Permisos {
    projects: Record<string, Permisos>;
}

export function rutaDePermisos() {
    return join(getAgentDir(), ARCHIVO_PERMISOS);
}

function objeto(valor: unknown): Record<string, unknown> {
    if (valor === undefined) {
        return {};
    }
    if (typeof valor !== "object" || valor === null || Array.isArray(valor)) {
        throw new Error("invalid permissions file");
    }
    return valor as Record<string, unknown>;
}

function textos(valor: unknown): string[] {
    if (valor === undefined) {
        return [];
    }
    if (!Array.isArray(valor) || !valor.every((v) => typeof v === "string")) {
        throw new Error("invalid permissions file");
    }
    return valor;
}

function lista(valor: unknown): Lista {
    const { bash, tools } = objeto(valor);
    return { bash: textos(bash), tools: textos(tools) };
}

function permisos(valor: unknown): Permisos {
    const { allow, deny } = objeto(valor);
    return { allow: lista(allow), deny: lista(deny) };
}

// Falla si el archivo está dañado: no se autoriza nada con él ni se sobrescribe.
function leer(ruta: string): Archivo {
    let texto: string;
    try {
        texto = readFileSync(ruta, "utf8");
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") {
            texto = "{}";
        } else {
            throw error;
        }
    }
    const datos = objeto(JSON.parse(texto));
    return {
        ...permisos(datos),
        projects: Object.fromEntries(
            Object.entries(objeto(datos["projects"])).map(([carpeta, valor]) => [carpeta, permisos(valor)]),
        ),
    };
}

const unir = (a: Lista, b: Lista | undefined): Lista => ({
    bash: [...a.bash, ...(b?.bash ?? [])],
    tools: [...a.tools, ...(b?.tools ?? [])],
});

// Lo que vale en un proyecto: lo global y lo suyo. undefined si está dañado.
export function leerPermisos(ruta: string, proyecto: string): Permisos | undefined {
    try {
        const archivo = leer(ruta);
        const suyo = archivo.projects[realpathSync(proyecto)];
        return { allow: unir(archivo.allow, suyo?.allow), deny: unir(archivo.deny, suyo?.deny) };
    } catch {
        return undefined;
    }
}

// Solo lo del proyecto, que es lo que /permissions muestra y quita.
export function permisosDelProyecto(ruta: string, proyecto: string): Permisos {
    return leer(ruta).projects[realpathSync(proyecto)] ?? permisos({});
}

function cambiar(ruta: string, proyecto: string, cambio: (suyo: Permisos) => void) {
    const archivo = leer(ruta);
    const carpeta = realpathSync(proyecto);
    const suyo = (archivo.projects[carpeta] ??= permisos({}));
    cambio(suyo);
    mkdirSync(dirname(ruta), { recursive: true });
    // Escribir aparte y renombrar: quien lea nunca ve un archivo a medias.
    const temporal = `${ruta}.${process.pid}.tmp`;
    writeFileSync(temporal, `${JSON.stringify(archivo, null, 2)}\n`, { mode: 0o600 });
    renameSync(temporal, ruta);
}

export function permitirSiempre(ruta: string, proyecto: string, tipo: keyof Lista, reglas: readonly string[]) {
    cambiar(ruta, proyecto, ({ allow }) => {
        allow[tipo] = [...new Set([...allow[tipo], ...reglas])];
    });
}

export function quitarRegla(
    ruta: string,
    proyecto: string,
    { decision, tipo, regla }: { decision: keyof Permisos; tipo: keyof Lista; regla: string },
) {
    cambiar(ruta, proyecto, (suyo) => {
        suyo[decision][tipo] = suyo[decision][tipo].filter((otra) => otra !== regla);
    });
}
