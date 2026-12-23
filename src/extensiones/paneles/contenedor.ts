import { Container } from "@earendil-works/pi-tui";
import type { Component, EditorComponent } from "@earendil-works/pi-tui";
import { esEditor } from "../../comun/tui.ts";

// Avisa con `abrir` de lo que Pi pone en lugar del editor. Si devuelve cómo
// cerrarlo, se muestra aparte y aquí se sigue viendo el editor; si no, se
// dibuja donde siempre. El componente sigue montado y con el foco que le da Pi.
// `alPonerEditor` recibe
// el editor de ahora y los que Pi ponga después. Devuelve cómo deshacerlo.
export function desviar(
    contenedor: Container,
    abrir: (menu: Component, editor: EditorComponent) => (() => void) | undefined,
    alPonerEditor: (editor: EditorComponent) => void,
) {
    let editor: EditorComponent | undefined = contenedor.children.find((hijo) => esEditor(hijo));
    let cerrar: (() => void) | undefined;
    const original = Container.prototype;
    if (editor) {
        alPonerEditor(editor);
    }

    const cerrarMenu = () => {
        cerrar?.();
        cerrar = undefined;
    };

    contenedor.addChild = (componente) => {
        original.addChild.call(contenedor, componente);
        cerrarMenu();
        if (esEditor(componente)) {
            editor = componente;
            alPonerEditor(editor);
        } else if (editor) {
            cerrar = abrir(componente, editor);
        }
    };
    contenedor.render = (ancho) =>
        cerrar && editor ? editor.render(ancho) : original.render.call(contenedor, ancho);
    contenedor.handleMouse = (evento) =>
        cerrar ? undefined : original.handleMouse.call(contenedor, evento);
    contenedor.invalidate = () => {
        original.invalidate.call(contenedor);
        if (cerrar) {
            editor?.invalidate();
        }
    };

    return () => {
        cerrarMenu();
        for (const metodo of ["addChild", "render", "handleMouse", "invalidate"] as const) {
            Reflect.deleteProperty(contenedor, metodo);
        }
    };
}
