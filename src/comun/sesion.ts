import type { SessionEntry } from "@earendil-works/pi-coding-agent";

// Abrir el panel de sesiones (extensión `sesiones`), por el bus de eventos de Pi.
export const EVENTO_VER_SESIONES = "qode:ver-sesiones";

// Más no cabe en ningún sitio, y un primer mensaje puede ser enorme.
const LARGO = 200;

/** Cómo se llama una sesión: el nombre que le puso el usuario o, si no, su primer mensaje. */
export function tituloDeSesion(nombre: string | undefined, primerMensaje: string) {
    return (nombre || primerMensaje.trim().slice(0, LARGO)).replace(/\s+/g, " ").trim();
}

/** El primer mensaje con texto del usuario, igual que lo busca Pi en sus listas. */
export function primerMensajeDe(entradas: readonly SessionEntry[]): string | undefined {
    for (const entrada of entradas) {
        if (entrada.type !== "message" || entrada.message.role !== "user") {
            continue;
        }
        const { content } = entrada.message;
        const texto =
            typeof content === "string"
                ? content
                : content.map((parte) => (parte.type === "text" ? parte.text : "")).join(" ");
        if (texto.trim() !== "") {
            return texto;
        }
    }
    return undefined;
}
