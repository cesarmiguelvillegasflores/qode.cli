// Varias extensiones cambian a la vez los mismos métodos de un componente de Pi
// (el contenedor del editor, por ejemplo). Cada una pone su capa, que recibe lo
// que había debajo; la última en ponerse queda por fuera. Como las capas se
// recuerdan aparte, se pueden quitar en cualquier orden.

type Funcion = (...argumentos: any[]) => unknown;
type Capa = (siguiente: Funcion) => Funcion;

interface Pila {
    // El método propio del objeto, si no lo heredaba.
    propio: PropertyDescriptor | undefined;
    base: Funcion;
    capas: Capa[];
}

const pilas = new WeakMap<object, Map<PropertyKey, Pila>>();

// Devuelve cómo quitar la capa. Si el objeto no tiene el método, debajo hay
// una función que no hace nada.
export function envolver<T extends object, K extends keyof T>(
    objeto: T,
    metodo: K,
    capa: (siguiente: NonNullable<T[K]>) => NonNullable<T[K]>,
): () => void {
    const delObjeto = pilas.get(objeto) ?? new Map<PropertyKey, Pila>();
    pilas.set(objeto, delObjeto);
    let pila = delObjeto.get(metodo);
    if (!pila) {
        const original = objeto[metodo] as Funcion | undefined;
        pila = {
            propio: Object.getOwnPropertyDescriptor(objeto, metodo),
            base: (...argumentos) =>
                original ? Reflect.apply(original, objeto, argumentos) : undefined,
            capas: [],
        };
        delObjeto.set(metodo, pila);
    }
    const { capas, base, propio } = pila;
    const nueva = capa as unknown as Capa;

    function componer() {
        if (capas.length > 0) {
            Object.defineProperty(objeto, metodo, {
                configurable: true,
                enumerable: true,
                writable: true,
                value: capas.reduce((siguiente, otra) => otra(siguiente), base),
            });
            return;
        }
        delObjeto.delete(metodo);
        if (propio) {
            Object.defineProperty(objeto, metodo, propio);
        } else {
            Reflect.deleteProperty(objeto, metodo);
        }
    }

    capas.push(nueva);
    componer();
    return () => {
        const indice = capas.indexOf(nueva);
        if (indice >= 0) {
            capas.splice(indice, 1);
            componer();
        }
    };
}
