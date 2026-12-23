import { getSelectListTheme } from "@earendil-works/pi-coding-agent";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { SelectList, truncateToWidth } from "@earendil-works/pi-tui";
import type { Component, SelectItem } from "@earendil-works/pi-tui";
import { textos } from "./textos.ts";

const FILAS_VISIBLES = 12;

// Lista de temas para `ctx.ui.custom()`: avisa al moverse para la vista
// previa, y termina con el tema elegido o undefined si se cancela.
export function crearSelector(
    temas: SelectItem[],
    actual: string,
    temaActivo: () => Theme,
    alMover: (nombre: string) => void,
    terminar: (nombre: string | undefined) => void,
): Component {
    const lista = new SelectList(temas, FILAS_VISIBLES, getSelectListTheme());
    lista.setSelectedIndex(
        Math.max(
            0,
            temas.findIndex(({ value }) => value === actual),
        ),
    );
    lista.onSelectionChange = ({ value }) => alMover(value);
    lista.onSelect = ({ value }) => terminar(value);
    lista.onCancel = () => terminar(undefined);

    return {
        // La vista previa cambia el tema mientras la lista está abierta: se
        // usa el activo en cada fotograma, no el de cuando se abrió.
        render: (ancho) => {
            const theme = temaActivo();
            return [
                theme.fg("accent", theme.bold(textos().titulo)),
                "",
                ...lista.render(ancho),
                "",
                theme.fg("dim", textos().ayuda),
            ].map((linea) => truncateToWidth(linea, ancho));
        },
        handleInput: (datos) => lista.handleInput(datos),
        invalidate: () => lista.invalidate(),
    };
}
