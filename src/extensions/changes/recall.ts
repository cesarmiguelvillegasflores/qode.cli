import { createHash } from "node:crypto";
import type { Ask } from "./query.ts";
import type { Part } from "./explanation.ts";

// De sobra para una sesión larga, sin crecer para siempre.
const MAXIMUM = 100;

/**
 * Lo que null ya explicó, para no volver a gastar. Se busca por lo que se le pediría al
 * modelo: si cambian el archivo, lo señalado o el idioma, es otra explicación.
 */
export class MemoryEntry {
    private readonly explained = new Map<string, readonly Part[]>();

    find(requested: Ask) {
        return this.explained.get(fingerprint(requested));
    }

    save(requested: Ask, parts: readonly Part[]) {
        this.explained.set(fingerprint(requested), parts);
        const [oldest] = this.explained.keys();
        if (this.explained.size > MAXIMUM && oldest !== undefined) {
            this.explained.delete(oldest);
        }
    }
}

// Un archivo puede ser largo: se guarda su huella en vez del texto.
function fingerprint({ system, message }: Ask) {
    return createHash("sha256").update(JSON.stringify([system, message])).digest("base64");
}
