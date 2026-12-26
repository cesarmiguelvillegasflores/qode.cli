import { saveSetting, readSetting, settingsPath } from "./settings.ts";

// The user's editor, as opposed to the one qode brings. It is chosen with /editor.

const KEY = "editor";

export interface OwnEditor {
    // Its id in the `editor` extension's catalog; without it, the system's.
    id?: string;
    // Always edit with it, and not with qode's.
    always: boolean;
}

// A change that could not be saved: it holds until qode is closed.
let unsaved: OwnEditor | undefined;

export function readOwnEditor(path = settingsPath()): OwnEditor {
    if (unsaved) {
        return unsaved;
    }
    const value = readSetting(path, KEY);
    const { id, always } = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
    return { ...(typeof id === "string" && { id }), always: always === true };
}

/** Fails if it cannot be saved, but then it holds all the same until qode is closed. */
export function saveOwnEditor(picked: OwnEditor, path = settingsPath()) {
    unsaved = picked;
    saveSetting(path, KEY, picked);
    unsaved = undefined;
}
