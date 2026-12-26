import type { Marker } from "../marker.ts";

export interface Status {
    parent: number;
    // Como lo cuente el sistema. Con el número, distingue a un proceso de cualquier otro.
    start: number;
    // En milisegundos desde 1970.
    from: number;
    isPaused: boolean;
    // Ya acabó, pero su padre aún no lo ha recogido.
    finished: boolean;
    // Lo comparten un comando y lo que lanza. Solo donde hace falta para reconocerlos.
    group?: number;
}

export type Statuses = Map<number, Status>;

export type Signal = "SIGSTOP" | "SIGCONT" | "SIGTERM" | "SIGKILL";

/** Lo que cada sistema operativo hace a su manera. */
export interface System {
    /** Todos los procesos, por su número. */
    statuses(): Promise<Statuses>;
    /** Lo mismo, y la marca de los que la tienen a la vista. */
    marked(): Promise<{ statuses: Statuses; markers: Map<number, Marker> }>;
    /** El programa y sus argumentos. Faltan los que acaban de terminar. */
    orderList(pids: readonly number[]): Promise<Map<number, string[]>>;
    /** false si no lo permite. Que ya no esté no es un fallo. */
    announce(pid: number, signalFlag: Signal): Promise<boolean>;
}

/** Las señales de Linux y macOS. */
export async function announceWithSignal(pid: number, signalFlag: NodeJS.Signals) {
    try {
        process.kill(pid, signalFlag);
        return true;
    } catch (error) {
        return (error as NodeJS.ErrnoException).code === "ESRCH";
    }
}
