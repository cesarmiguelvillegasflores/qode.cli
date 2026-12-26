import type { SessionEntry } from "@earendil-works/pi-coding-agent";
import { resolverComoPi, rutaReal } from "./rutas.ts";

// Lo que el agente editó en la sesión, y por qué.

const DE_EDITAR = new Set(["edit", "write"]);
// Las últimas peticiones que se recuerdan de un archivo, y cuánto de cada mensaje.
const PETICIONES = 3;
const LARGO = 1500;

// Lo que se habló antes de una edición.
export interface Peticion {
    usuario: string;
    agente: string;
}

interface Edicion extends Peticion {
    ruta: string;
}

// Las que salieron bien, en orden. Lo que cambia con `bash` no se puede saber.
function ediciones(entradas: readonly SessionEntry[], proyecto: string): Edicion[] {
    const pedidas = new Map<string, Edicion>();
    const hechas: Edicion[] = [];
    let usuario = "";
    let agente = "";
    for (const entrada of entradas) {
        if (entrada.type !== "message") {
            continue;
        }
        const { message } = entrada;
        if (message.role === "user") {
            usuario = textoDe(message.content);
            agente = "";
        } else if (message.role === "assistant") {
            agente = textoDe(message.content) || agente;
            for (const parte of message.content) {
                if (parte.type === "toolCall" && DE_EDITAR.has(parte.name)) {
                    const ruta: unknown = parte.arguments.path;
                    if (typeof ruta === "string") {
                        pedidas.set(parte.id, { ruta, usuario, agente });
                    }
                }
            }
        } else if (message.role === "toolResult" && !message.isError) {
            const pedida = pedidas.get(message.toolCallId);
            const ruta = pedida && resolver(pedida.ruta, proyecto);
            if (pedida && ruta !== undefined) {
                hechas.push({ ...pedida, ruta });
            }
        }
    }
    return hechas;
}

function textoDe(contenido: string | readonly { type: string; text?: string }[]) {
    const texto =
        typeof contenido === "string"
            ? contenido
            : contenido.flatMap(({ type, text }) => (type === "text" && text ? [text] : [])).join("\n");
    return texto.trim().slice(0, LARGO);
}

/** Los archivos que el agente editó, del último al primero. */
export function editadosPorIa(entradas: readonly SessionEntry[], proyecto: string): string[] {
    return [...new Set(ediciones(entradas, proyecto).map(({ ruta }) => ruta).reverse())];
}

/** Lo que se habló antes de cada edición de ese archivo; vacío si el agente no lo editó. */
export function peticionesDe(entradas: readonly SessionEntry[], proyecto: string, ruta: string): Peticion[] {
    const suyas = ediciones(entradas, proyecto).filter((edicion) => edicion.ruta === ruta);
    const distintas = new Map(suyas.map(({ usuario, agente }) => [usuario + "\0" + agente, { usuario, agente }]));
    return [...distintas.values()].slice(-PETICIONES);
}

// Sin enlaces; undefined si no se puede saber.
export function resolver(ruta: string, proyecto: string) {
    try {
        return rutaReal(resolverComoPi(ruta, proyecto));
    } catch {
        // Un enlace roto o una dirección que no se entiende.
        return undefined;
    }
}
