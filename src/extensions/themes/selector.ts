import { getSelectListTheme } from "@earendil-works/pi-coding-agent";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { SelectList, truncateToWidth } from "@earendil-works/pi-tui";
import type { Component, SelectItem } from "@earendil-works/pi-tui";
import { texts } from "./texts.ts";

const VISIBLE_ROWS = 12;

// Lista de temas para `ctx.ui.custom()`: avisa al moverse para la vista
// previa, y termina con el tema elegido o undefined si se cancela.
export function createSelector(
    themes: SelectItem[],
    current: string,
    activeTheme: () => Theme,
    onMove: (name: string) => void,
    terminate: (name: string | undefined) => void,
): Component {
    const list = new SelectList(themes, VISIBLE_ROWS, getSelectListTheme());
    list.setSelectedIndex(
        Math.max(
            0,
            themes.findIndex(({ value }) => value === current),
        ),
    );
    list.onSelectionChange = ({ value }) => onMove(value);
    list.onSelect = ({ value }) => terminate(value);
    list.onCancel = () => terminate(undefined);

    return {
        // La vista previa cambia el tema mientras la lista está abierta: se
        // usa el activo en cada fotograma, no el de cuando se abrió.
        render: (width) => {
            const theme = activeTheme();
            return [
                theme.fg("accent", theme.bold(texts().title)),
                "",
                ...list.render(width),
                "",
                theme.fg("dim", texts().help),
            ].map((line) => truncateToWidth(line, width));
        },
        handleInput: (data) => list.handleInput(data),
        invalidate: () => list.invalidate(),
    };
}
