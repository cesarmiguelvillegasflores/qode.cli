import type { Theme } from "@earendil-works/pi-coding-agent";
import { Input, getKeybindings, visibleWidth } from "@earendil-works/pi-tui";
import type { TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import type { Contenido } from "../../comun/null/bocadillo.ts";
import { recortar } from "../../comun/texto.ts";
import { textos } from "./textos.ts";

const MARGEN = 2;

export interface Opciones {
    theme: Theme;
    enviar: (pregunta: string) => void;
    cerrar: () => void;
}

// El globo de null con un campo, para preguntarle por lo que acaba de explicar.
export class Pregunta implements Contenido {
    readonly ancho = 52;
    private readonly opciones: Opciones;
    private readonly campo: Input;

    constructor(opciones: Opciones) {
        this.opciones = opciones;
        this.campo = new Input({
            prompt: opciones.theme.fg("accent", "› "),
            placeholder: textos().escribir,
            placeholderStyle: (texto) => opciones.theme.fg("muted", texto),
        });
    }

    get focused() {
        return this.campo.focused;
    }

    set focused(valor: boolean) {
        this.campo.focused = valor;
    }

    dibujar(ancho: number, alto: number) {
        const { theme } = this.opciones;
        const margen = Math.min(MARGEN, Math.floor(ancho / 4));
        const dentro = Math.max(1, ancho - 2 * margen);
        const linea = (texto = "") =>
            " ".repeat(margen) + texto + " ".repeat(Math.max(0, ancho - margen - visibleWidth(texto)));
        const t = textos();
        const campo = linea(this.campo.render(dentro)[0] ?? "");
        const ayuda = linea(theme.fg("dim", recortar(t.ayudaPregunta, dentro, "final")));
        return alto < 5 ? [campo, ayuda] : [linea(), campo, linea(), ayuda];
    }

    handleInput(datos: string) {
        const teclas = getKeybindings();
        if (teclas.matches(datos, "tui.select.cancel")) {
            this.opciones.cerrar();
        } else if (teclas.matches(datos, "tui.select.confirm")) {
            const pregunta = this.campo.getValue().trim();
            if (pregunta !== "") {
                this.opciones.enviar(pregunta);
            }
        } else {
            this.campo.handleInput(datos);
        }
    }

    handleMouse(_evento: TuiMouseEvent): TuiMouseEventResult {
        return { handled: true };
    }
}
