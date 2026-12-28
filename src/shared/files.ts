// What extensions ask each other about the project's files, through pi's event bus
// (`pi.events`). Paths are absolute.

// See its uncommitted changes (the `changes` extension); without a path, the list.
export const SHOW_CHANGES_EVENT = "qode:show-changes";
export interface ShowChangesNotice {
    path?: string;
    // Called when the view closes, also if it could not open.
    done?: () => void;
}

// Open it to edit it (the `editor` extension), at that line, from 1.
export const EDIT_EVENT = "qode:edit";
export interface EditNotice {
    path: string;
    line?: number;
    // With the user's editor, even if they prefer qode's.
    inItsOwn?: boolean;
    // Where what happens is said; otherwise, in the chat.
    announce?: (text: string) => void;
}

// The user saved it from the editor.
export const SAVED_EVENT = "qode:saved";
export interface SavedNotice {
    path: string;
}
