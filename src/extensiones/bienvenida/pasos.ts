import type { ClavePaso } from "./textos.ts";

// El guion de la bienvenida: qué se señala y en qué orden. Lo que dice null
// está en textos.ts.
export interface Paso {
    // La zona que explica el paso (ver src/comun/zonas.ts).
    zona: string;
    // Se muestra aunque falte su zona: entonces null habla en el centro.
    siempre?: boolean;
    // Solo si esta otra zona no está en pantalla: explica desde `zona` algo que
    // no se ve. Si puede aparecer mientras tanto (el uso), va justo antes
    // del paso que sí la señala, para seguir con él.
    falta?: string;
    // Solo con un modelo conectado (true) o sin él (false).
    conModelo?: boolean;
    // Se señala sin marco (el logo, que ya destaca solo).
    sinMarco?: boolean;
    // null y el globo van debajo de esta otra zona, para no taparla
    // (el resumen, justo bajo el logo), aunque tengan que tapar lo de abajo.
    debajoDe?: string;
    texto: ClavePaso;
}

// Lo que hay en la pantalla en este momento.
export interface Situacion {
    hayZona: (id: string) => boolean;
    hayModelo: boolean;
}

export const PASOS: Paso[] = [
    {
        zona: "logo",
        siempre: true,
        sinMarco: true,
        debajoDe: "resumen",
        texto: "saludo",
    },
    // La barra superior, de izquierda a derecha.
    { zona: "qode", texto: "barra" },
    { zona: "carpeta", texto: "carpeta" },
    { zona: "rama", texto: "rama" },
    { zona: "modelo", conModelo: true, texto: "modelo" },
    // Solo en modelos que saben razonar.
    { zona: "razonamiento", texto: "razonamiento" },
    // Sin modelo, la barra no muestra lo consumido.
    { zona: "modelo", conModelo: false, texto: "sinModelo" },
    { zona: "contexto", texto: "contexto" },
    // En una terminal estrecha la barra quita la velocidad, el costo y el uso; y el uso
    // depende de que el proveedor informe de él.
    { zona: "contexto", falta: "costo", texto: "costoOculto" },
    { zona: "costo", texto: "costo" },
    { zona: "contexto", falta: "velocidad", texto: "velocidadOculta" },
    { zona: "velocidad", texto: "velocidad" },
    { zona: "contexto", falta: "uso", texto: "usoOculto" },
    { zona: "uso", texto: "uso" },
    // Los paneles de la derecha, si caben.
    { zona: "estado", texto: "estado" },
    { zona: "sesion", texto: "sesion" },
    { zona: "integraciones", texto: "integraciones" },
    { zona: "cambios", texto: "cambios" },
    // Su panel solo está mientras hay pasos.
    { zona: "cambios", falta: "tareas", texto: "tareasOcultas" },
    { zona: "tareas", texto: "tareas" },
    // La tarjeta del inicio.
    { zona: "datos", texto: "datos" },
    { zona: "atajo:commands", texto: "comandos" },
    { zona: "atajo:stop", texto: "parar" },
    { zona: "atajo:help", texto: "ayuda" },
    { zona: "atajo:exit", texto: "salir" },
    // Abajo.
    { zona: "editor", texto: "editor" },
    { zona: "modo", texto: "modo" },
    // Sin la tarjeta a la vista (terminal pequeña, o con conversación), los
    // atajos se cuentan desde el chat, que es donde se pulsan.
    { zona: "editor", falta: "atajo:commands", texto: "atajosOcultos" },
    {
        zona: "logo",
        siempre: true,
        sinMarco: true,
        debajoDe: "resumen",
        texto: "despedida",
    },
];

export type Condicion = Pick<Paso, "zona" | "siempre" | "falta" | "conModelo">;

export function seMuestra(paso: Condicion, { hayZona, hayModelo }: Situacion) {
    return (
        (paso.siempre || hayZona(paso.zona)) &&
        (paso.falta === undefined || !hayZona(paso.falta)) &&
        (paso.conModelo === undefined || paso.conModelo === hayModelo)
    );
}

// El índice del paso siguiente (`direccion` 1) o anterior (-1) que se muestra
// en esta situación, o undefined si no queda ninguno en esa dirección.
export function otroPaso(
    pasos: readonly Condicion[],
    desde: number,
    direccion: 1 | -1,
    situacion: Situacion,
): number | undefined {
    for (let i = desde + direccion; i >= 0 && i < pasos.length; i += direccion) {
        if (seMuestra(pasos[i]!, situacion)) {
            return i;
        }
    }
    return undefined;
}
