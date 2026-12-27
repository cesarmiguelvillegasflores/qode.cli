import type { EditorComponent } from "@earendil-works/pi-tui";

type Send = NonNullable<EditorComponent["onSubmit"]>;

// Pi handles its own commands before the extensions', so registering another with the same name
// is no use: it is handled on sending from the editor, which both Enter and the command menu go
// through.
export function handleCommand(command: string, handleEvent: () => void) {
    const originales = new WeakMap<Send, Send>();
    const watched = new Set<EditorComponent>();

    return {
        // Can be called on each key: pi changes `onSubmit` on startup, and copies it from the
        // previous editor when an extension sets another.
        watch(editor: EditorComponent) {
            const original = editor.onSubmit;
            if (!original) {
                return;
            }
            watched.add(editor);
            if (originales.has(original)) {
                return;
            }
            const own: Send = (text) => {
                if (text.trim() !== command) {
                    return original.call(editor, text);
                }
                editor.setText("");
                handleEvent();
            };
            originales.set(own, original);
            editor.onSubmit = own;
        },
        undo() {
            for (const editor of watched) {
                const original = editor.onSubmit && originales.get(editor.onSubmit);
                if (original) {
                    editor.onSubmit = original;
                }
            }
            watched.clear();
        },
    };
}
