import type { Component, EditorComponent } from "@earendil-works/pi-tui";

// El editor de Pi o el de otra extensión que lo amplíe. Se reconoce por su
// forma, como hace Pi: `instanceof` falla con las extensiones del usuario.
export function esEditor(foco: Component | null): foco is EditorComponent {
    return (
        foco !== null &&
        "actionHandlers" in foco &&
        "onSubmit" in foco &&
        typeof foco.onSubmit === "function"
    );
}

function leerBorrador(editor: EditorComponent) {
    return editor.getExpandedText?.() ?? editor.getText();
}

// Pi no ofrece cómo ejecutar sus propios comandos: se envían por el mismo
// camino que al pulsar Enter en el editor. Muchos lo vacían, así que el
// borrador se repone al final, salvo que el comando haya puesto otro texto.
export async function ejecutar(editor: EditorComponent, nombre: string) {
    const borrador = leerBorrador(editor);
    editor.setText("");
    try {
        await editor.onSubmit?.(`/${nombre}`);
    } finally {
        if (borrador !== "" && editor.getText() === "") {
            editor.setText(borrador);
        }
    }
}

// Deja el comando escrito para añadirle argumentos; el borrador queda detrás.
export function escribir(editor: EditorComponent, nombre: string) {
    editor.setText(`/${nombre} ${leerBorrador(editor)}`);
}
