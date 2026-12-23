import type { Espera, PasoLeccion } from "./lecciones.ts";

// Lo que pasa mientras dura una lección y puede terminar un paso.
export type Senal =
    | { tipo: "seguir" }
    | { tipo: "enviado"; texto: string }
    | { tipo: "editor"; texto: string }
    | { tipo: "menu"; abierto: boolean }
    | { tipo: "evento"; nombre: "modelo" | "razonamiento" | "permiso" | "permiso-resuelto" | "respuesta" };

export function cumple(espera: Espera, senal: Senal): boolean {
    if (espera === "seguir") {
        return senal.tipo === "seguir";
    }
    if (espera === "menu-abierto" || espera === "menu-cerrado") {
        return senal.tipo === "menu" && senal.abierto === (espera === "menu-abierto");
    }
    if (typeof espera === "string") {
        return senal.tipo === "evento" && senal.nombre === espera;
    }
    if ("enviado" in espera) {
        return senal.tipo === "enviado" && senal.texto.trimStart().startsWith(espera.enviado);
    }
    // Escribirlo y enviarlo a la vez también vale.
    return (
        (senal.tipo === "editor" || senal.tipo === "enviado") &&
        senal.texto.trimStart().startsWith(espera.editor)
    );
}

// Por dónde va una lección. No sabe nada de la pantalla: recibe señales y
// dice si avanzó.
export class Guion {
    readonly pasos: readonly PasoLeccion[];
    private indice = 0;

    constructor(pasos: readonly PasoLeccion[]) {
        this.pasos = pasos;
    }

    get numero() {
        return this.indice;
    }

    get paso(): PasoLeccion | undefined {
        return this.pasos[this.indice];
    }

    get terminado() {
        return this.indice >= this.pasos.length;
    }

    get esperaSeguir() {
        return (this.paso?.espera ?? "seguir") === "seguir";
    }

    // Avanza si la señal termina el paso, o retrocede si lo deshace. Un envío
    // puede terminar varios pasos seguidos: escribir «/skill:x haz algo» y
    // enviarlo cumple a la vez «escríbelo» y «envíalo».
    senal(senal: Senal): boolean {
        const paso = this.paso;
        if (!paso) {
            return false;
        }
        if (cumple(paso.espera ?? "seguir", senal)) {
            this.indice++;
            if (senal.tipo === "enviado") {
                this.senal(senal);
            }
            return true;
        }
        if (paso.retroceder && cumple(paso.retroceder, senal) && this.indice > 0) {
            this.indice--;
            return true;
        }
        return false;
    }

    // Pasa al siguiente sin esperar.
    saltar() {
        if (!this.terminado) {
            this.indice++;
        }
    }

    atras() {
        if (this.indice > 0) {
            this.indice--;
        }
    }
}
