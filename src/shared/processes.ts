// Los procesos en segundo plano: lo que sigue en marcha después de que acabe el
// comando que lo lanzó, como un servidor local. Los busca la extensión `procesos` y
// los dibuja `lateral`. Se hablan por `pi.events`.

export interface ProcessInfo {
    pid: number;
    // Cuándo empezó, como lo cuenta el sistema: con el número, lo distingue de cualquier otro.
    start: number;
    command: string;
    // Cuándo empezó, en milisegundos desde 1970.
    from: number;
    isPaused: boolean;
    // El de bash_background que lo lanzó, si fue este qode.
    job?: number;
}

// La lista cambió; vacía si no hay.
export const PROCESSES_EVENT = "qode:processes-changed";
export interface ProcessesNotice {
    processes: readonly ProcessInfo[];
}

// Abrir el panel para administrarlos, con ese elegido (extensión `procesos`).
export const SHOW_PROCESSES_EVENT = "qode:show-processes";
export interface ShowProcessesNotice {
    pid?: number;
}
