import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Container } from "@earendil-works/pi-tui";
import type { Component, EditorComponent, TUI } from "@earendil-works/pi-tui";

// Pi solo da acceso a su TUI al crear un componente: este overlay termina
// antes de mostrarse.
export function getTui(ctx: ExtensionContext): TUI {
    let foundOne: TUI | undefined;
    void ctx.ui.custom<void>(
        (tui, _theme, _keys, terminate) => {
            foundOne = tui;
            terminate();
            return { render: () => [], invalidate() {} };
        },
        { overlay: true },
    );
    return foundOne!;
}

// El editor de Pi o el de otra extensión que lo amplíe. Se reconoce por su
// forma, como hace Pi: `instanceof` falla con las extensiones del usuario.
export function isEditor(component: Component | null | undefined): component is EditorComponent {
    return (
        component != null &&
        "actionHandlers" in component &&
        "onSubmit" in component &&
        typeof component.onSubmit === "function"
    );
}

// `getFocusedComponent()` existe en las dos TUI de Pi, pero no en el tipo público.
export function focusedComponent(tui: TUI) {
    return (
        (tui as TUI & { getFocusedComponent?(): Component | null }).getFocusedComponent?.() ?? null
    );
}

// Pi usa el mismo contenedor toda la vida del proceso.
const found = new WeakMap<TUI, Container>();

// El contenedor donde Pi pone el editor y, en su lugar, cada uno de sus menús.
// Con /reload no tiene el editor al empezar la sesión: por eso se recuerda.
export function findContainer(tui: TUI) {
    const container =
        found.get(tui) ??
        tui.children.find(
            (child): child is Container => child instanceof Container && isEditor(child.children[0]),
        );
    if (container) {
        found.set(tui, container);
    }
    return container;
}

// Para la opción `visible` de un overlay que toma el teclado. Si llega una pregunta
// del agente, como un permiso, Pi la pone en el sitio del editor y le da el foco:
// con el overlay delante, una tecla la respondería sin verla. Mientras dura, el
// overlay se esconde, y al terminar vuelve con su foco.
export function noQuestions(tui: TUI) {
    return () => {
        const inPlace = findContainer(tui)?.children ?? [];
        const focusTarget = focusedComponent(tui);
        return inPlace.some(isEditor) || !inPlace.some((component) => component === focusTarget);
    };
}

// Donde Pi dibuja la cabecera y la conversación, por encima de todo lo demás.
export function findDocument(tui: TUI): Container | undefined {
    const [document] = tui.children;
    return document instanceof Container && document !== findContainer(tui) ? document : undefined;
}

// Las filas que hay debajo del editor: el pie de Pi, que puede tener una línea
// o más, y lo que otras extensiones pongan ahí.
export function rowsBelowEditor(tui: TUI, width: number): number | undefined {
    const container = findContainer(tui);
    return container
        ? tui.children
              .slice(tui.children.indexOf(container) + 1)
              .reduce((total, child) => total + child.render(width).length, 0)
        : undefined;
}

// Las filas que hay antes de un componente, contadas desde el principio de la
// conversación. Lo que Pi pone encima cambia con sus ajustes. No dibuja el
// componente ni lo que lo contiene, así que él mismo puede llamarla al dibujarse.
export function rowsBefore(
    root: { children: Component[] },
    component: Component,
    width: number,
): number | undefined {
    let rows = 0;
    for (const child of root.children) {
        if (child === component) {
            return rows;
        }
        const inside =
            child instanceof Container ? rowsBefore(child, component, width) : undefined;
        if (inside !== undefined) {
            return rows + inside;
        }
        rows += child.render(width).length;
    }
    return undefined;
}

// Cuántas filas de la conversación quedaron por encima de la pantalla. Cada
// TUI de Pi lo dice a su manera, y el tipo común no lo tiene.
export function scrolledRowCount(tui: TUI): number {
    const { viewportTop, captureRenderState } = tui as TUI & {
        viewportTop?: number;
        captureRenderState?(): { previousViewportTop: number };
    };
    return viewportTop ?? captureRenderState?.call(tui).previousViewportTop ?? 0;
}
