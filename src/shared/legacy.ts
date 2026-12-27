// Sessions saved before qode's code moved to English keep the old field names in tool results
// and messages. Read them through this; nothing writes them anymore.

const KEYS: Record<string, string> = {
    tareas: "tasks",
    titulo: "title",
    estado: "status",
    nota: "note",
    aprobado: "approved",
    pasos: "steps",
    respuesta: "reply",
    comando: "command",
    codigo: "code",
    segundos: "seconds",
    salida: "output",
    registro: "log",
    tipo: "kind",
    texto: "text",
};

// Only these fields held words of qode's own; the rest is what was written by others.
const VALUES: Record<string, Record<string, string>> = {
    status: { bien: "ok", plazo: "deadline", detenido: "stopped" },
    kind: { pregunta: "question", tema: "topic" },
};

export function fromOldSession<T>(details: T): T {
    if (Array.isArray(details)) {
        return details.map(fromOldSession) as T;
    }
    if (typeof details !== "object" || details === null) {
        return details;
    }
    return Object.fromEntries(
        Object.entries(details).map(([old, value]) => {
            const key = Object.hasOwn(KEYS, old) ? KEYS[old]! : old;
            const words = Object.hasOwn(VALUES, key) ? VALUES[key]! : undefined;
            const known = words && typeof value === "string" && Object.hasOwn(words, value);
            return [key, known ? words[value] : fromOldSession(value)];
        }),
    ) as T;
}
