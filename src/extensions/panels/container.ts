import type { Component, Container, EditorComponent } from "@earendil-works/pi-tui";
import { wrapMethod } from "../../shared/wrap.ts";
import { isEditor } from "../../shared/tui.ts";

// Tells `open` what pi puts in the editor's place. If it returns how to close it, it is shown
// apart and the editor stays visible here; otherwise it is drawn where it always is. The
// component stays mounted and with the focus pi gives it. Returns how to undo it.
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
