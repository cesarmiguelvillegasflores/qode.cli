import { createHash } from "node:crypto";
import type { Ask } from "./query.ts";
import type { Part } from "./explanation.ts";

// More than enough for a long session, without growing forever.
const MAXIMUM = 100;

/**
 * What null has already explained, so as not to spend again. It is looked up by what the model
 * would be asked: if the file, the selection or the language change, it is another explanation.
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

// A file can be long: its fingerprint is kept instead of the text.
function fingerprint({ system, message }: Ask) {
    return createHash("sha256").update(JSON.stringify([system, message])).digest("base64");
}
