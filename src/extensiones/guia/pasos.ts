import type { ClavePaso } from "./textos.ts";

// El guion del recorrido: qué se señala y en qué orden. Lo que dice la mascota
// está en textos.ts.
export interface Paso {
    // La zona que explica el paso (ver src/comun/zonas.ts). Sin zona, la
    // mascota habla en el centro de la pantalla.
    zona?: string;
    // La mascota se posa sobre la zona en vez de enmarcarla: así sale del
    // dibujo del inicio y vuelve a él al terminar.
    posar?: boolean;
    texto: ClavePaso;
}

export const PASOS: Paso[] = [
    { zona: "mascota", posar: true, texto: "saludo" },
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
    { zona: "mascota", posar: true, texto: "despedida" },
];

// El índice del paso siguiente (`direccion` 1) o anterior (-1) cuya zona está
// en pantalla, o undefined si no queda ninguno en esa dirección. Un paso que
// se posa se muestra aunque falte su zona: la mascota habla en el centro.
export function otroPaso(
    pasos: readonly Pick<Paso, "zona" | "posar">[],
    desde: number,
    direccion: 1 | -1,
    hayZona: (id: string) => boolean,
): number | undefined {
    for (let i = desde + direccion; i >= 0 && i < pasos.length; i += direccion) {
        const { zona, posar } = pasos[i]!;
        if (zona === undefined || posar || hayZona(zona)) {
            return i;
        }
    }
    return undefined;
}
