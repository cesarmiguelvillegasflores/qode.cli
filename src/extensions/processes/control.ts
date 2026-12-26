import { setTimeout as esperar } from "node:timers/promises";
import type { Proceso } from "../../shared/processes.ts";
import type { Sistema } from "./platforms/types.ts";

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
async function leerArbol({ pid, inicio }: Quien, sistema: Sistema): Promise<Quien[]> {
    const estados = await sistema.estados();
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

/** Lo congela donde está: conserva la memoria y los puertos, pero no avanza. */
export async function pausar(proceso: Quien, sistema: Sistema) {
    const parados = new Set<number>();
    let bien = true;
    for (let pasada = 0; pasada < PASADAS; pasada++) {
        const nuevos = (await leerArbol(proceso, sistema)).filter(({ pid }) => !parados.has(pid));
        if (nuevos.length === 0) {
            break;
        }
        for (const uno of nuevos) {
            parados.add(uno.pid);
            bien = (await sistema.avisar(uno.pid, "SIGSTOP")) && bien;
        }
    }
    return bien;
}

/** Sigue por donde iba. */
export async function reanudar(proceso: Quien, sistema: Sistema) {
    // Los hijos primero, para que quien los espera los encuentre en marcha.
    const arbol = (await leerArbol(proceso, sistema)).reverse();
    const avisados = await Promise.all(arbol.map(({ pid }) => sistema.avisar(pid, "SIGCONT")));
    return avisados.every(Boolean);
}

/** Le pide que se cierre y, si no lo hace a tiempo, lo mata. Devuelve si ya no queda nada. */
export async function terminar(proceso: Quien, sistema: Sistema, plazo = PLAZO) {
    const arbol = await leerArbol(proceso, sistema);
    for (const { pid } of arbol) {
        await sistema.avisar(pid, "SIGTERM");
        // En pausa no se entera hasta que sigue.
        await sistema.avisar(pid, "SIGCONT");
    }
    if ((await esperarA(arbol, sistema, plazo)).length === 0) {
        return true;
    }
    await Promise.all((await quedan(arbol, sistema)).map(({ pid }) => sistema.avisar(pid, "SIGKILL")));
    return (await esperarA(arbol, sistema, PLAZO)).length === 0;
}

async function quedan(arbol: readonly Quien[], sistema: Sistema) {
    const estados = await sistema.estados();
    return arbol.filter(({ pid, inicio }) => {
        const estado = estados.get(pid);
        return estado?.inicio === inicio && !estado.acabado;
    });
}

async function esperarA(arbol: readonly Quien[], sistema: Sistema, plazo: number) {
    const fin = Date.now() + plazo;
    let vivos = await quedan(arbol, sistema);
    while (vivos.length > 0 && Date.now() < fin) {
        await esperar(CADA);
        vivos = await quedan(arbol, sistema);
    }
    return vivos;
}
