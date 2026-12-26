import { fuzzyFilter } from "@earendil-works/pi-tui";
import type { AutocompleteProvider } from "@earendil-works/pi-tui";
import {
    ATAJO_AYUDA,
    TECLAS_ATAJOS,
    TECLAS_RAZONAMIENTO,
    TECLA_CAMBIOS,
    TECLA_LAZYGIT,
    TECLA_MODO,
    TECLA_PANEL_CAMBIOS,
    TECLA_PROCESOS,
    TECLA_SESIONES,
} from "../../shared/shortcuts.ts";
import type { Elemento } from "../../shared/rows.ts";
import { escaparLinea } from "../../shared/text.ts";
import { textos } from "./texts.ts";
import type { ComandoConocido, IdGrupo } from "./texts.ts";

export type Origen = "extension" | "prompt" | "skill";

// El detalle es el comando escrito o su descripción.
export interface Comando extends Elemento {
    // Sin la barra inicial, tal como se ejecuta.
    nombre: string;
    // La acción de Pi que hace lo mismo con una tecla.
    accion?: string;
    // Las teclas fijas de qode que hacen lo mismo.
    teclas?: readonly string[];
}

interface Conocido {
    // Su título está en textos.ts.
    nombre: ComandoConocido;
    accion?: string;
    teclas?: readonly string[];
}

// Los comandos de Pi y de qode, en el orden en que se muestran.
const CONOCIDOS: [grupo: IdGrupo, comandos: Conocido[]][] = [
    [
        "sugeridos",
        [
            { nombre: "model", accion: "app.model.select" },
            { nombre: "new", accion: "app.session.new" },
            { nombre: "clear" },
            { nombre: "mode", teclas: [TECLA_MODO] },
            { nombre: "permissions" },
            { nombre: "qode:workflow" },
            { nombre: "qode:changes", teclas: [TECLA_CAMBIOS] },
            { nombre: "qode:changes-panel", teclas: [TECLA_PANEL_CAMBIOS] },
            { nombre: "qode:processes", teclas: [TECLA_PROCESOS] },
            { nombre: "lazygit", teclas: [TECLA_LAZYGIT] },
            { nombre: "editor" },
            { nombre: "qode:sessions", teclas: [TECLA_SESIONES] },
            { nombre: "resume", accion: "app.session.resume" },
            { nombre: "theme" },
            { nombre: "language" },
            { nombre: "settings" },
        ],
    ],
    [
        "sesion",
        [
            { nombre: "tree", accion: "app.session.tree" },
            { nombre: "fork", accion: "app.session.fork" },
            { nombre: "clone" },
            { nombre: "compact" },
            { nombre: "name" },
            { nombre: "session" },
            { nombre: "copy", accion: "app.message.copy" },
            { nombre: "export" },
            { nombre: "import" },
            { nombre: "share" },
        ],
    ],
    [
        "modelo",
        [
            { nombre: "thinking", teclas: TECLAS_RAZONAMIENTO },
            { nombre: "scoped-models" },
            { nombre: "login" },
            { nombre: "logout" },
        ],
    ],
    [
        "sistema",
        [
            { nombre: "help", teclas: [ATAJO_AYUDA] },
            { nombre: "welcome" },
            { nombre: "hotkeys", teclas: TECLAS_ATAJOS },
            { nombre: "changelog" },
            { nombre: "trust" },
            { nombre: "bug" },
            { nombre: "reload" },
            { nombre: "quit", accion: "app.exit" },
        ],
    ],
];

// En «otros» va un comando de Pi que qode aún no conoce: una versión nueva
// puede añadirlo.
const ORDEN: IdGrupo[] = [
    ...CONOCIDOS.map(([grupo]) => grupo),
    "otros",
    "extension",
    "prompt",
    "skill",
];

const FICHAS = new Map<string, Conocido & { grupo: IdGrupo; orden: number }>(
    CONOCIDOS.flatMap(([grupo, comandos]) =>
        comandos.map((conocido, orden) => [conocido.nombre, { ...conocido, grupo, orden }] as const),
    ),
);

// `pi.getCommands()` no incluye los comandos propios de Pi (/model, /new…), así
// que se pide al autocompletado del editor lo mismo que muestra al escribir «/».
// `origenes` sí sale de ahí, y dice en qué grupo va cada uno de los demás.
export async function leerComandos(
    proveedor: AutocompleteProvider,
    origenes: Map<string, Origen>,
): Promise<Comando[]> {
    const { grupos, titulos } = textos();
    const sugerencias = await proveedor.getSuggestions(["/"], 0, 1, {
        signal: new AbortController().signal,
    });
    const comandos = (sugerencias?.items ?? []).map(({ value, description }) => {
        const ficha = FICHAS.get(value);
        const origen = origenes.get(value);
        const grupo: IdGrupo = ficha?.grupo ?? origen ?? "otros";
        const comando: Comando = ficha
            ? {
                  nombre: value,
                  grupo: grupos[grupo],
                  titulo: titulos[ficha.nombre],
                  detalle: `/${value}`,
                  ...(ficha.accion !== undefined && { accion: ficha.accion }),
                  ...(ficha.teclas !== undefined && { teclas: ficha.teclas }),
              }
            : {
                  nombre: value,
                  grupo: grupos[grupo],
                  titulo: escaparLinea(
                      origen === "skill" ? value.replace(/^skill:/, "") : `/${value}`,
                  ),
                  detalle: escaparLinea((description ?? "").replace(/\s+/g, " ").trim()),
              };
        return { comando, posicion: ORDEN.indexOf(grupo), orden: ficha?.orden ?? 0 };
    });
    return comandos
        .sort((a, b) => a.posicion - b.posicion || a.orden - b.orden)
        .map(({ comando }) => comando);
}

// Busca por el título y por el comando, con o sin barra.
export function filtrarComandos(comandos: Comando[], busqueda: string) {
    const texto = busqueda.trim().replace(/^\//, "");
    return texto === ""
        ? comandos
        : fuzzyFilter(comandos, texto, ({ nombre, titulo }) => `${titulo} ${nombre}`);
}
