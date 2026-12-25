// Los procesos en segundo plano: lo que sigue en marcha después de que acabe el
// comando que lo lanzó, como un servidor local. Los busca la extensión `procesos` y
// los dibuja `lateral`. Se hablan por `pi.events`.

export interface Proceso {
    pid: number;
    comando: string;
    // Cuándo empezó, en milisegundos desde 1970.
    desde: number;
}

// La lista cambió; vacía si no hay.
export const EVENTO_PROCESOS = "qode:procesos";
export interface AvisoProcesos {
    procesos: readonly Proceso[];
}
