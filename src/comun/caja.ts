import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";

const MARCA = "■";

/**
 * El borde de arriba de una caja (╭─ ■ TÍTULO ──── dato ─╮), con el título y, en la
 * esquina derecha, un dato o un atajo. Los dos van pintados, y el dato se quita si no
 * cabe.
 */
export function bordeConTitulo(
    theme: Theme,
    borde: (texto: string) => string,
    ancho: number,
    titulo: string,
    dato?: string,
) {
    const cabecera = ` ${theme.fg("accent", MARCA)} ${titulo} `;
    const libre = ancho - 4 - visibleWidth(cabecera);
    if (libre < 0) {
        return borde(`╭${"─".repeat(Math.max(0, ancho - 2))}╮`);
    }
    const esquina = dato === undefined || visibleWidth(dato) + 2 > libre ? "" : ` ${dato} `;
    return `${borde("╭─")}${cabecera}${borde("─".repeat(libre - visibleWidth(esquina)))}${esquina}${borde("─╮")}`;
}
