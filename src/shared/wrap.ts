// Varias extensiones cambian a la vez los mismos métodos de un componente de Pi
// (el contenedor del editor, por ejemplo). Cada una pone su capa, que recibe lo
// que había debajo; la última en ponerse queda por fuera. Como las capas se
// recuerdan aparte, se pueden quitar en cualquier orden.

type Fn = (...args: any[]) => unknown;
type Layer = (next: Fn) => Fn;

interface Stack {
    // El método propio del objeto, si no lo heredaba.
    own: PropertyDescriptor | undefined;
    base: Fn;
    layers: Layer[];
}

const stacks = new WeakMap<object, Map<PropertyKey, Stack>>();

// Devuelve cómo quitar la capa. Si el objeto no tiene el método, debajo hay
// una función que no hace nada.
export function wrapMethod<T extends object, K extends keyof T>(
    obj: T,
    method: K,
    layer: (next: NonNullable<T[K]>) => NonNullable<T[K]>,
): () => void {
    const ofObject = stacks.get(obj) ?? new Map<PropertyKey, Stack>();
    stacks.set(obj, ofObject);
    let stack = ofObject.get(method);
    if (!stack) {
        const original = obj[method] as Fn | undefined;
        stack = {
            own: Object.getOwnPropertyDescriptor(obj, method),
            base: (...args) =>
                original ? Reflect.apply(original, obj, args) : undefined,
            layers: [],
        };
        ofObject.set(method, stack);
    }
    const { layers, base, own } = stack;
    const newOne = layer as unknown as Layer;

    function compose() {
        if (layers.length > 0) {
            Object.defineProperty(obj, method, {
                configurable: true,
                enumerable: true,
                writable: true,
                value: layers.reduce((next, another) => another(next), base),
            });
            return;
        }
        ofObject.delete(method);
        if (own) {
            Object.defineProperty(obj, method, own);
        } else {
            Reflect.deleteProperty(obj, method);
        }
    }

    layers.push(newOne);
    compose();
    return () => {
        const index = layers.indexOf(newOne);
        if (index >= 0) {
            layers.splice(index, 1);
            compose();
        }
    };
}
