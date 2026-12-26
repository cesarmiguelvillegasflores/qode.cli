import type { EditorComponent } from "@earendil-works/pi-tui";

function readDraft(editor: EditorComponent) {
    return editor.getExpandedText?.() ?? editor.getText();
}

// Pi offers no way to run its own commands: they are sent the same way as pressing Enter in the
// editor. Many empty it, so the draft is restored at the end, unless the command has put
// another text.
export async function execute(editor: EditorComponent, name: string) {
    const draft = readDraft(editor);
    editor.setText("");
    try {
        await editor.onSubmit?.(`/${name}`);
    } finally {
        if (draft !== "" && editor.getText() === "") {
            editor.setText(draft);
        }
    }
}

// Leaves the command written to add arguments to it; the draft stays behind.
export function write(editor: EditorComponent, name: string) {
    editor.setText(`/${name} ${readDraft(editor)}`);
}
