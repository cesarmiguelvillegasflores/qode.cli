import type { Component, Container, EditorComponent } from "@earendil-works/pi-tui";
import { envolver } from "../../comun/envolver.ts";
import { esEditor } from "../../comun/tui.ts";

// Avisa con `abrir` de lo que Pi pone en lugar del editor. Si devuelve cómo
// cerrarlo, se muestra aparte y aquí se sigue viendo el editor; si no, se
// dibuja donde siempre. El componente sigue montado y con el foco que le da Pi.
// Devuelve cómo deshacerlo.
export function desviar(
    contenedor: Container,
    abrir: (menu: Component, editor: EditorComponent) => (() => void) | undefined,
) {
    let editor: EditorComponent | undefined = contenedor.children.find((hijo) => esEditor(hijo));
    let cerrar: (() => void) | undefined;

    const cerrarMenu = () => {
        cerrar?.();
        cerrar = undefined;
    };

    const capas = [
        envolver(contenedor, "addChild", (agregar) => (componente) => {
            agregar(componente);
            cerrarMenu();
            if (esEditor(componente)) {
                editor = componente;
            } else if (editor) {
                cerrar = abrir(componente, editor);
            }
        }),
        envolver(contenedor, "render", (dibujar) => (ancho) =>
            cerrar && editor ? editor.render(ancho) : dibujar(ancho),
        ),
        envolver(contenedor, "handleMouse", (atender) => (evento) =>
            cerrar ? undefined : atender(evento),
        ),
        envolver(contenedor, "invalidate", (invalidar) => () => {
            invalidar();
            if (cerrar) {
                editor?.invalidate();
            }
        }),
    ];

    return () => {
        cerrarMenu();
        for (const quitar of capas) {
            quitar();
        }
    };
}
