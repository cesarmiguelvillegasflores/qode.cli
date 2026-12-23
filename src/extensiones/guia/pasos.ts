import type { ClavePaso } from "./textos.ts";

// El guion del recorrido: qué se señala y en qué orden. Lo que dice la mascota
// está en textos.ts.
export interface Paso {
    // La zona que explica el paso (ver src/comun/zonas.ts). Sin zona, la
    // mascota habla en el centro de la pantalla.
    zona?: string;
    // Se muestra aunque falte su zona: entonces la mascota habla en el centro.
    siempre?: boolean;
    // Se señala sin marco (el logo, que ya destaca solo).
    sinMarco?: boolean;
    // La mascota y el globo van debajo de esta otra zona, para no taparla
    // (los atajos, justo bajo el logo), aunque tengan que tapar lo de abajo.
    debajoDe?: string;
    texto: ClavePaso;
}

export const PASOS: Paso[] = [
    {
        zona: "logo",
        siempre: true,
        sinMarco: true,
        debajoDe: "atajo:commands",
        texto: "saludo",
    },
    { zona: "qode", texto: "barra" },
    { zona: "carpeta", texto: "carpeta" },
    { zona: "rama", texto: "rama" },
    { zona: "cambio", texto: "cambio" },
    { zona: "modelo", texto: "modelo" },
    { zona: "atajo:commands", texto: "comandos" },
    { zona: "atajo:stop", texto: "parar" },
    { zona: "atajo:model", texto: "cambiarModelo" },
    { zona: "atajo:exit", texto: "salir" },
    { zona: "editor", texto: "editor" },
    {
        zona: "logo",
        siempre: true,
        sinMarco: true,
        debajoDe: "atajo:commands",
        texto: "despedida",
    },
];

// El índice del paso siguiente (`direccion` 1) o anterior (-1) cuya zona está
// en pantalla, o undefined si no queda ninguno en esa dirección. Los pasos
// marcados con `siempre` se muestran aunque falte su zona.
export function otroPaso(
    pasos: readonly Pick<Paso, "zona" | "siempre">[],
    desde: number,
    direccion: 1 | -1,
    hayZona: (id: string) => boolean,
): number | undefined {
    for (let i = desde + direccion; i >= 0 && i < pasos.length; i += direccion) {
        const { zona, siempre } = pasos[i]!;
        if (zona === undefined || siempre || hayZona(zona)) {
            return i;
        }
    }
    return undefined;
}
