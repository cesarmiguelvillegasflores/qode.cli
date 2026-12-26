import { fuzzyFilter } from "@earendil-works/pi-tui";
import {
    ATAJO_AYUDA,
    ATAJO_COMANDOS,
    TECLAS_ATAJOS,
    TECLAS_RAZONAMIENTO,
    TECLA_CAMBIOS,
    TECLA_LAZYGIT,
    TECLA_MODO,
    TECLA_PANEL_CAMBIOS,
    TECLA_PROCESOS,
    TECLA_SESIONES,
    TECLA_MAS_RAZONAMIENTO,
    TECLA_MENOS_RAZONAMIENTO,
    nombreDeTecla,
} from "../../shared/shortcuts.ts";
import type { Elemento } from "../../shared/rows.ts";
import { textos } from "./texts.ts";
import type { IdAtajo, IdGrupo } from "./texts.ts";

export interface Atajo extends Elemento {
    // Como las escribe Pi.
    teclas: readonly string[];
    // No es una tecla, sino un texto con el que empieza el mensaje.
    escribe?: string;
}

interface Conocido {
    // Su título está en textos.ts.
    id: IdAtajo;
    // La acción de Pi, cuyas teclas puede cambiar el usuario, las teclas fijas
    // de qode o el texto con el que empieza el mensaje.
    teclas: { accion: string } | { fijas: readonly string[] } | { escribe: string };
    // Solo cuando Pi ocupa la pantalla completa: en el otro modo, de
    // desplazarse se encarga la terminal.
    pantallaCompleta?: boolean;
}

const de = (id: IdAtajo, accion: string): Conocido => ({ id, teclas: { accion } });
const fijo = (id: IdAtajo, ...fijas: string[]): Conocido => ({ id, teclas: { fijas } });
const alPrincipio = (id: IdAtajo, escribe: string): Conocido => ({ id, teclas: { escribe } });
const enCompleta = (id: IdAtajo, accion: string): Conocido => ({
    ...de(id, `tui.altScreen.${accion}`),
    pantallaCompleta: true,
});

// Los atajos que funcionan en el chat, en el orden en que se muestran. Los de
// dentro de cada menú de Pi los enseña el propio menú.
const CONOCIDOS: [grupo: IdGrupo, atajos: Conocido[]][] = [
    [
        "general",
        [
            fijo("comandos", ATAJO_COMANDOS),
            fijo("atajos", ...TECLAS_ATAJOS),
            fijo("ayuda", ATAJO_AYUDA),
            fijo("modo", TECLA_MODO),
            fijo("cambios", TECLA_CAMBIOS),
            fijo("panelCambios", TECLA_PANEL_CAMBIOS),
            fijo("procesos", TECLA_PROCESOS),
            fijo("lazygit", TECLA_LAZYGIT),
            fijo("sesiones", TECLA_SESIONES),
            de("parar", "app.interrupt"),
            de("limpiar", "app.clear"),
            de("salir", "app.exit"),
            de("suspender", "app.suspend"),
            // Sin tecla mientras el usuario no les ponga una.
            de("nueva", "app.session.new"),
            de("reanudar", "app.session.resume"),
            de("arbol", "app.session.tree"),
            de("bifurcar", "app.session.fork"),
        ],
    ],
    [
        "modelo",
        [
            de("elegirModelo", "app.model.select"),
            de("modeloSiguiente", "app.model.cycleForward"),
            de("modeloAnterior", "app.model.cycleBackward"),
            fijo("masRazonamiento", TECLA_MAS_RAZONAMIENTO),
            fijo("menosRazonamiento", TECLA_MENOS_RAZONAMIENTO),
            // Sin tecla mientras el usuario no le ponga una suya.
            de("razonamiento", "app.thinking.cycle"),
        ],
    ],
    [
        "conversacion",
        [
            de("verRazonamiento", "app.thinking.toggle"),
            de("verHerramientas", "app.tools.expand"),
            de("copiar", "app.message.copy"),
            enCompleta("buscar", "search"),
            enCompleta("paginaArriba", "pageUp"),
            enCompleta("paginaAbajo", "pageDown"),
            enCompleta("mensajeAnterior", "previousPrompt"),
            enCompleta("mensajeSiguiente", "nextPrompt"),
            enCompleta("principio", "top"),
            enCompleta("final", "bottom"),
        ],
    ],
    [
        "escribir",
        [
            de("enviar", "tui.input.submit"),
            de("linea", "tui.input.newLine"),
            de("encolar", "app.message.followUp"),
            de("recuperarCola", "app.message.dequeue"),
            alPrincipio("comando", "/"),
            alPrincipio("bash", "!"),
            alPrincipio("bashSinContexto", "!!"),
            de("completar", "tui.input.tab"),
            de("pegar", "app.clipboard.pasteImage"),
            de("editorExterno", "app.editor.external"),
            de("deshacer", "tui.editor.undo"),
            de("borrarPalabraAntes", "tui.editor.deleteWordBackward"),
            de("borrarPalabraDespues", "tui.editor.deleteWordForward"),
            de("borrarAlInicio", "tui.editor.deleteToLineStart"),
            de("borrarAlFinal", "tui.editor.deleteToLineEnd"),
            de("reinsertar", "tui.editor.yank"),
            de("reinsertarAnterior", "tui.editor.yankPop"),
        ],
    ],
    [
        "cursor",
        [
            de("arriba", "tui.editor.cursorUp"),
            de("abajo", "tui.editor.cursorDown"),
            de("izquierda", "tui.editor.cursorLeft"),
            de("derecha", "tui.editor.cursorRight"),
            de("palabraAntes", "tui.editor.cursorWordLeft"),
            de("palabraDespues", "tui.editor.cursorWordRight"),
            de("inicioLinea", "tui.editor.cursorLineStart"),
            de("finLinea", "tui.editor.cursorLineEnd"),
            de("saltarAdelante", "tui.editor.jumpForward"),
            de("saltarAtras", "tui.editor.jumpBackward"),
        ],
    ],
];

// `liberarTeclas()` las pone en una acción de Pi, pero aquí tienen sus filas.
const sinRepetir = (teclas: readonly string[]) =>
    teclas.filter((tecla) => !TECLAS_RAZONAMIENTO.some((propia) => propia === tecla));

// Los atajos en el idioma actual y con las teclas actuales. Los que no tienen
// ninguna tecla no salen.
export function leerAtajos(
    teclasDe: (accion: string) => readonly string[],
    pantallaCompleta: boolean,
): Atajo[] {
    const { grupos, titulos } = textos();
    return CONOCIDOS.flatMap(([grupo, atajos]) =>
        atajos
            .filter((atajo) => pantallaCompleta || !atajo.pantallaCompleta)
            .map(({ id, teclas }) => ({
                grupo: grupos[grupo],
                titulo: titulos[id],
                ...("escribe" in teclas
                    ? { teclas: [teclas.escribe], escribe: teclas.escribe }
                    : { teclas: "fijas" in teclas ? teclas.fijas : sinRepetir(teclasDe(teclas.accion)) }),
            })),
    ).filter(({ teclas }) => teclas.length > 0);
}

// Busca por lo que hace y por la tecla, como se ve o como la escribe Pi.
export function filtrarAtajos(atajos: Atajo[], busqueda: string) {
    return busqueda.trim() === ""
        ? atajos
        : fuzzyFilter(atajos, busqueda, ({ titulo, teclas }) =>
              [titulo, ...teclas.map(nombreDeTecla), ...teclas].join(" "),
          );
}
