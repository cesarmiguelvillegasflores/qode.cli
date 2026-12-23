import { Container } from "@earendil-works/pi-tui";
import type { Component, EditorComponent, TUI } from "@earendil-works/pi-tui";
import { esEditor } from "../../comun/tui.ts";

// Pi usa el mismo contenedor toda la vida del proceso.
const encontrados = new WeakMap<TUI, Container>();

// El contenedor donde Pi pone el editor y, en su lugar, cada uno de sus menús.
// Con /reload no tiene el editor al empezar la sesión: por eso se recuerda.
export function buscarContenedor(tui: TUI) {
    const contenedor =
        encontrados.get(tui) ??
        tui.children.find(
            (hijo): hijo is Container => hijo instanceof Container && esEditor(hijo.children[0]),
        );
    if (contenedor) {
        encontrados.set(tui, contenedor);
    }
    return contenedor;
}

// Avisa con `abrir` de lo que Pi pone en lugar del editor. Si devuelve cómo
// cerrarlo, se muestra aparte y aquí se sigue viendo el editor; si no, se
// dibuja donde siempre. El componente sigue montado y con el foco que le da Pi.
// Devuelve cómo deshacerlo.
export function desviar(contenedor: Container, abrir: (menu: Component) => (() => void) | undefined) {
    let editor: EditorComponent | undefined = contenedor.children.find((hijo) => esEditor(hijo));
    let cerrar: (() => void) | undefined;
    const original = Container.prototype;

    const cerrarMenu = () => {
        cerrar?.();
        cerrar = undefined;
    };

    contenedor.addChild = (componente) => {
        original.addChild.call(contenedor, componente);
        cerrarMenu();
        if (esEditor(componente)) {
            editor = componente;
        } else if (editor) {
            cerrar = abrir(componente);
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
