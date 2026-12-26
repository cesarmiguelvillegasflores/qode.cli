// Los procesos en segundo plano: lo que sigue en marcha después de que acabe el
// comando que lo lanzó, como un servidor local. Los busca la extensión `procesos` y
// los dibuja `lateral`. Se hablan por `pi.events`.

export interface Proceso {
    pid: number;
    // Cuándo empezó, como lo cuenta el sistema: con el número, lo distingue de cualquier otro.
    inicio: number;
    comando: string;
    // Cuándo empezó, en milisegundos desde 1970.
    desde: number;
    pausado: boolean;
    // El de bash_background que lo lanzó, si fue este qode.
    trabajo?: number;
}

// La lista cambió; vacía si no hay.
export const EVENTO_PROCESOS = "qode:procesos";
export interface AvisoProcesos {
    procesos: readonly Proceso[];
}

// Abrir el panel para administrarlos, con ese elegido (extensión `procesos`).
export const EVENTO_VER_PROCESOS = "qode:ver-procesos";
export interface AvisoVerProcesos {
    pid?: number;
}
