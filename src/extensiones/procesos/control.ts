import { setTimeout as esperar } from "node:timers/promises";
import type { Proceso } from "../../comun/procesos.ts";
import { leerEstados } from "./lista.ts";

// Lo que se le deja para cerrar bien antes de matarlo.
const PLAZO = 3000;
const CADA = 100;
// Al parar un árbol pueden nacer hijos que no estaban en la primera lectura.
const PASADAS = 3;

type Quien = Pick<Proceso, "pid" | "inicio">;

/**
 * Un proceso con todo lo que lanzó, de arriba abajo. Vacío si ya no está: otro puede
 * tener ahora su número, pero no su momento de inicio.
 */
async function leerArbol({ pid, inicio }: Quien): Promise<Quien[]> {
    const estados = await leerEstados();
    if (estados.get(pid)?.inicio !== inicio) {
        return [];
    }
    const arbol: Quien[] = [{ pid, inicio }];
    // Crece mientras se recorre.
    for (const { pid: padre } of arbol) {
        for (const [hijo, estado] of estados) {
            if (estado.padre === padre && !arbol.some((uno) => uno.pid === hijo)) {
                arbol.push({ pid: hijo, inicio: estado.inicio });
            }
        }
    }
    return arbol;
}

// false si el sistema no lo permite. Que ya no esté no es un fallo.
function avisar({ pid }: Quien, senal: NodeJS.Signals) {
    try {
        process.kill(pid, senal);
        return true;
    } catch (error) {
        return (error as NodeJS.ErrnoException).code === "ESRCH";
    }
}

/** Lo congela donde está: conserva la memoria y los puertos, pero no avanza. */
export async function pausar(proceso: Quien) {
    const parados = new Set<number>();
    let bien = true;
    for (let pasada = 0; pasada < PASADAS; pasada++) {
        const nuevos = (await leerArbol(proceso)).filter(({ pid }) => !parados.has(pid));
        if (nuevos.length === 0) {
            break;
        }
        for (const uno of nuevos) {
            parados.add(uno.pid);
            bien = avisar(uno, "SIGSTOP") && bien;
        }
    }
    return bien;
}

/** Sigue por donde iba. */
export async function reanudar(proceso: Quien) {
    // Los hijos primero, para que quien los espera los encuentre en marcha.
    const arbol = (await leerArbol(proceso)).reverse();
    return arbol.map((uno) => avisar(uno, "SIGCONT")).every(Boolean);
}

/** Le pide que se cierre y, si no lo hace a tiempo, lo mata. Devuelve si ya no queda nada. */
export async function terminar(proceso: Quien, plazo = PLAZO) {
    const arbol = await leerArbol(proceso);
    for (const uno of arbol) {
        avisar(uno, "SIGTERM");
        // En pausa no se entera hasta que sigue.
        avisar(uno, "SIGCONT");
    }
    if ((await esperarA(arbol, plazo)).length === 0) {
        return true;
    }
    (await quedan(arbol)).forEach((uno) => avisar(uno, "SIGKILL"));
    return (await esperarA(arbol, PLAZO)).length === 0;
}

async function quedan(arbol: readonly Quien[]) {
    const estados = await leerEstados();
    return arbol.filter(({ pid, inicio }) => {
        const estado = estados.get(pid);
        // Un zombi ya acabó: solo falta que su padre lo recoja.
        return estado?.inicio === inicio && estado.letra !== "Z";
    });
}

async function esperarA(arbol: readonly Quien[], plazo: number) {
    const fin = Date.now() + plazo;
    let vivos = await quedan(arbol);
    while (vivos.length > 0 && Date.now() < fin) {
        await esperar(CADA);
        vivos = await quedan(arbol);
    }
    return vivos;
}
