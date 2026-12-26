import type { Marca } from "../marker.ts";

export interface Estado {
    padre: number;
    // Como lo cuente el sistema. Con el número, distingue a un proceso de cualquier otro.
    inicio: number;
    // En milisegundos desde 1970.
    desde: number;
    pausado: boolean;
    // Ya acabó, pero su padre aún no lo ha recogido.
    acabado: boolean;
    // Lo comparten un comando y lo que lanza. Solo donde hace falta para reconocerlos.
    grupo?: number;
}

export type Estados = Map<number, Estado>;

export type Senal = "SIGSTOP" | "SIGCONT" | "SIGTERM" | "SIGKILL";

/** Lo que cada sistema operativo hace a su manera. */
export interface Sistema {
    /** Todos los procesos, por su número. */
    estados(): Promise<Estados>;
    /** Lo mismo, y la marca de los que la tienen a la vista. */
    marcados(): Promise<{ estados: Estados; marcas: Map<number, Marca> }>;
    /** El programa y sus argumentos. Faltan los que acaban de terminar. */
    ordenes(pids: readonly number[]): Promise<Map<number, string[]>>;
    /** false si no lo permite. Que ya no esté no es un fallo. */
    avisar(pid: number, senal: Senal): Promise<boolean>;
}

/** Las señales de Linux y macOS. */
export async function avisarConSenal(pid: number, senal: NodeJS.Signals) {
    try {
        process.kill(pid, senal);
        return true;
    } catch (error) {
        return (error as NodeJS.ErrnoException).code === "ESRCH";
    }
}
