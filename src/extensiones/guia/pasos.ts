// El guion del recorrido: textos escritos de antemano, sin IA.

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
    texto: string;
}

export const PASOS: Paso[] = [
    {
        zona: "logo",
        siempre: true,
        sinMarco: true,
        debajoDe: "atajo:commands",
        texto:
            "Hi! I'm null, qode.cli's pet. qode.cli is a coding agent that lives in " +
            "your terminal: " +
            "you ask, and it reads, runs and edits the code of this project. " +
            "Let me show you around.",
    },
    {
        zona: "qode",
        texto: "This is the top bar. It always shows where you are and what is going on.",
    },
    {
        zona: "carpeta",
        texto:
            "The folder qode.cli works in. It reads files freely, but asks you before " +
            "changing them or running commands.",
    },
    { zona: "rama", texto: "The git branch you are on." },
    {
        zona: "cambio",
        texto:
            "The file you changed most recently and haven't committed, with its " +
            "added and removed lines.",
    },
    {
        zona: "modelo",
        texto: "The AI model that answers you, and how much it thinks before answering.",
    },
    {
        zona: "atajo:commands",
        texto: "Press Ctrl+P, or type / in the chat, to see every command, like /theme or /tour.",
    },
    {
        zona: "atajo:stop",
        texto: "Stops qode.cli while it's working, if it's going the wrong way.",
    },
    { zona: "atajo:model", texto: "Switches to another model." },
    { zona: "atajo:exit", texto: "Closes qode.cli." },
    {
        zona: "editor",
        texto:
            "This is the chat. Ask for what you need in plain words and press Enter " +
            "to send it.",
    },
    {
        zona: "logo",
        siempre: true,
        sinMarco: true,
        debajoDe: "atajo:commands",
        texto: "That's all for now! Type /tour whenever you want to see this again.",
    },
];

// El índice del paso siguiente (`direccion` 1) o anterior (-1) cuya zona está
// en pantalla, o undefined si no queda ninguno en esa dirección. Los pasos
// marcados con `siempre` se muestran aunque falte su zona.
export function otroPaso(
    pasos: Paso[],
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
