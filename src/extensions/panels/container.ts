import type { Component, Container, EditorComponent } from "@earendil-works/pi-tui";
import { wrapMethod } from "../../shared/wrap.ts";
import { isEditor } from "../../shared/tui.ts";

// Avisa con `abrir` de lo que Pi pone en lugar del editor. Si devuelve cómo
// cerrarlo, se muestra aparte y aquí se sigue viendo el editor; si no, se
// dibuja donde siempre. El componente sigue montado y con el foco que le da Pi.
// Devuelve cómo deshacerlo.
export function redirect(
    container: Container,
    open: (menu: Component, editor: EditorComponent) => (() => void) | undefined,
) {
    let editor: EditorComponent | undefined = container.children.find((child) => isEditor(child));
    let close: (() => void) | undefined;

    const closeMenu = () => {
        close?.();
        close = undefined;
    };

    const layers = [
        wrapMethod(container, "addChild", (append) => (component) => {
            append(component);
            closeMenu();
            if (isEditor(component)) {
                editor = component;
            } else if (editor) {
                close = open(component, editor);
            }
        }),
        wrapMethod(container, "render", (draw) => (width) =>
            close && editor ? editor.render(width) : draw(width),
        ),
        wrapMethod(container, "handleMouse", (handleEvent) => (event) =>
            close ? undefined : handleEvent(event),
        ),
        wrapMethod(container, "invalidate", (invalidateCache) => () => {
            invalidateCache();
            if (close) {
                editor?.invalidate();
            }
        }),
    ];

    return () => {
        closeMenu();
        for (const remove of layers) {
            remove();
        }
    };
}
