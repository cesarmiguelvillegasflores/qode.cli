import type { EditorComponent } from "@earendil-works/pi-tui";

function readDraft(editor: EditorComponent) {
    return editor.getExpandedText?.() ?? editor.getText();
}

// Pi no ofrece cómo ejecutar sus propios comandos: se envían por el mismo
// camino que al pulsar Enter en el editor. Muchos lo vacían, así que el
// borrador se repone al final, salvo que el comando haya puesto otro texto.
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

// Deja el comando escrito para añadirle argumentos; el borrador queda detrás.
export function write(editor: EditorComponent, name: string) {
    editor.setText(`/${name} ${readDraft(editor)}`);
}
