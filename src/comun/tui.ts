import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { Component, EditorComponent, TUI } from "@earendil-works/pi-tui";

// Pi solo da acceso a su TUI al crear un componente: este overlay termina
// antes de mostrarse.
export function obtenerTui(ctx: ExtensionContext): TUI {
    let encontrada: TUI | undefined;
    void ctx.ui.custom<void>(
        (tui, _theme, _teclas, terminar) => {
            encontrada = tui;
            terminar();
            return { render: () => [], invalidate() {} };
        },
        { overlay: true },
    );
    return encontrada!;
}

// El editor de Pi o el de otra extensión que lo amplíe. Se reconoce por su
// forma, como hace Pi: `instanceof` falla con las extensiones del usuario.
export function esEditor(componente: Component | null | undefined): componente is EditorComponent {
    return (
        componente != null &&
        "actionHandlers" in componente &&
        "onSubmit" in componente &&
        typeof componente.onSubmit === "function"
    );
}
