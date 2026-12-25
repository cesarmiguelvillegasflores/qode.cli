import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Container } from "@earendil-works/pi-tui";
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

// `getFocusedComponent()` existe en las dos TUI de Pi, pero no en el tipo público.
export function componenteConFoco(tui: TUI) {
    return (
        (tui as TUI & { getFocusedComponent?(): Component | null }).getFocusedComponent?.() ?? null
    );
}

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

// Para la opción `visible` de un overlay que toma el teclado. Si llega una pregunta
// del agente, como un permiso, Pi la pone en el sitio del editor y le da el foco:
// con el overlay delante, una tecla la respondería sin verla. Mientras dura, el
// overlay se esconde, y al terminar vuelve con su foco.
export function sinPreguntas(tui: TUI) {
    return () => {
        const enSuSitio = buscarContenedor(tui)?.children ?? [];
        const foco = componenteConFoco(tui);
        return enSuSitio.some(esEditor) || !enSuSitio.some((componente) => componente === foco);
    };
}

// Donde Pi dibuja la cabecera y la conversación, por encima de todo lo demás.
export function buscarDocumento(tui: TUI): Container | undefined {
    const [documento] = tui.children;
    return documento instanceof Container && documento !== buscarContenedor(tui) ? documento : undefined;
}

// Las filas que hay debajo del editor: el pie de Pi, que puede tener una línea
// o más, y lo que otras extensiones pongan ahí.
export function filasBajoEditor(tui: TUI, ancho: number): number | undefined {
    const contenedor = buscarContenedor(tui);
    return contenedor
        ? tui.children
              .slice(tui.children.indexOf(contenedor) + 1)
              .reduce((total, hijo) => total + hijo.render(ancho).length, 0)
        : undefined;
}

// Las filas que hay antes de un componente, contadas desde el principio de la
// conversación. Lo que Pi pone encima cambia con sus ajustes. No dibuja el
// componente ni lo que lo contiene, así que él mismo puede llamarla al dibujarse.
export function filasAntesDe(
    raiz: { children: Component[] },
    componente: Component,
    ancho: number,
): number | undefined {
    let filas = 0;
    for (const hijo of raiz.children) {
        if (hijo === componente) {
            return filas;
        }
        const dentro =
            hijo instanceof Container ? filasAntesDe(hijo, componente, ancho) : undefined;
        if (dentro !== undefined) {
            return filas + dentro;
        }
        filas += hijo.render(ancho).length;
    }
    return undefined;
}

// Cuántas filas de la conversación quedaron por encima de la pantalla. Cada
// TUI de Pi lo dice a su manera, y el tipo común no lo tiene.
export function filasDesplazadas(tui: TUI): number {
    const { viewportTop, captureRenderState } = tui as TUI & {
        viewportTop?: number;
        captureRenderState?(): { previousViewportTop: number };
    };
    return viewportTop ?? captureRenderState?.call(tui).previousViewportTop ?? 0;
}
