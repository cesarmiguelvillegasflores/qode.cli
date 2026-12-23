import { fuzzyFilter } from "@earendil-works/pi-tui";
import type { AutocompleteProvider } from "@earendil-works/pi-tui";
import { escaparLinea } from "../../comun/texto.ts";

export type Origen = "extension" | "prompt" | "skill";

export interface Comando {
    // Sin la barra inicial, tal como se ejecuta.
    nombre: string;
    grupo: string;
    titulo: string;
    // Texto secundario: el comando escrito o su descripción.
    detalle: string;
    // La acción de Pi que hace lo mismo con una tecla.
    accion?: string;
}

interface Conocido {
    nombre: string;
    titulo: string;
    accion?: string;
}

// Los comandos de Pi y de qode, en el orden en que se muestran.
const CONOCIDOS: [grupo: string, comandos: Conocido[]][] = [
    [
        "Suggested",
        [
            { nombre: "model", titulo: "Switch model", accion: "app.model.select" },
            { nombre: "new", titulo: "New session", accion: "app.session.new" },
            { nombre: "resume", titulo: "Resume session", accion: "app.session.resume" },
            { nombre: "theme", titulo: "Switch theme" },
            { nombre: "settings", titulo: "Open settings" },
        ],
    ],
    [
        "Session",
        [
            { nombre: "tree", titulo: "Navigate session tree", accion: "app.session.tree" },
            { nombre: "fork", titulo: "Fork from a message", accion: "app.session.fork" },
            { nombre: "clone", titulo: "Duplicate session" },
            { nombre: "compact", titulo: "Compact context" },
            { nombre: "name", titulo: "Rename session" },
            { nombre: "session", titulo: "Session info" },
            { nombre: "copy", titulo: "Copy last answer", accion: "app.message.copy" },
            { nombre: "export", titulo: "Export session" },
            { nombre: "import", titulo: "Import session" },
            { nombre: "share", titulo: "Share session" },
        ],
    ],
    [
        "Model",
        [
            { nombre: "thinking", titulo: "Set thinking level" },
            { nombre: "scoped-models", titulo: "Choose models to cycle" },
            { nombre: "login", titulo: "Log in to a provider" },
            { nombre: "logout", titulo: "Log out of a provider" },
        ],
    ],
    [
        "System",
        [
            { nombre: "tour", titulo: "Take the tour" },
            { nombre: "hotkeys", titulo: "Keyboard shortcuts" },
            { nombre: "changelog", titulo: "Show changelog" },
            { nombre: "trust", titulo: "Trust this project" },
            { nombre: "bug", titulo: "Report a bug" },
            { nombre: "reload", titulo: "Reload configuration" },
            { nombre: "quit", titulo: "Exit the app", accion: "app.exit" },
        ],
    ],
];

const POR_ORIGEN: Record<Origen, string> = {
    extension: "Extensions",
    prompt: "Prompts",
    skill: "Skills",
};

// Un comando de Pi que qode aún no conoce: una versión nueva puede añadirlo.
const OTROS = "Other";

const ORDEN = [...CONOCIDOS.map(([grupo]) => grupo), OTROS, ...Object.values(POR_ORIGEN)];

const FICHAS = new Map(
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
    const sugerencias = await proveedor.getSuggestions(["/"], 0, 1, {
        signal: new AbortController().signal,
    });
    const comandos = (sugerencias?.items ?? []).map(({ value, description }): Comando => {
        const ficha = FICHAS.get(value);
        if (ficha) {
            return {
                nombre: value,
                grupo: ficha.grupo,
                titulo: ficha.titulo,
                detalle: `/${value}`,
                ...(ficha.accion !== undefined && { accion: ficha.accion }),
            };
        }
        const origen = origenes.get(value);
        return {
            nombre: value,
            grupo: origen ? POR_ORIGEN[origen] : OTROS,
            titulo: escaparLinea(origen === "skill" ? value.replace(/^skill:/, "") : `/${value}`),
            detalle: escaparLinea((description ?? "").replace(/\s+/g, " ").trim()),
        };
    });
    const orden = ({ nombre }: Comando) => FICHAS.get(nombre)?.orden ?? 0;
    return comandos.sort(
        (a, b) => ORDEN.indexOf(a.grupo) - ORDEN.indexOf(b.grupo) || orden(a) - orden(b),
    );
}

// Busca por el título y por el comando, con o sin barra.
export function filtrarComandos(comandos: Comando[], busqueda: string) {
    const texto = busqueda.trim().replace(/^\//, "");
    return texto === ""
        ? comandos
        : fuzzyFilter(comandos, texto, ({ nombre, titulo }) => `${titulo} ${nombre}`);
}
