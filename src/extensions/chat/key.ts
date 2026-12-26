import { Key, isKeyRelease, matchesKey, parseKey } from "@earendil-works/pi-tui";
import { actionKeys } from "../../shared/shortcuts.ts";

// What a key does on the cover: "start" shows the chat and keeps the key; "open" shows it and
// lets the key through, to be typed or do its thing; with "pass" the chat stays hidden.
export type Effect = "start" | "open" | "pass";

// Those that close or suspend qode do not need the chat.
const FOREIGN = ["app.clear", "app.exit", "app.suspend"];
const PASTE = "\x1b[200~";

export function effectOf(data: string): Effect {
    if (isKeyRelease(data) || matchesKey(data, Key.escape)) {
        return "pass";
    }
    if (matchesKey(data, Key.enter)) {
        return "start";
    }
    if (FOREIGN.some((action) => actionKeys(action).some((key) => matchesKey(data, key)))) {
        return "pass";
    }
    // What is neither a key nor text: the mouse, the window's focus or a reply from the
    // terminal.
    const unknownOne = data.startsWith("\x1b") && parseKey(data) === undefined;
    return unknownOne && !data.startsWith(PASTE) ? "pass" : "open";
}
