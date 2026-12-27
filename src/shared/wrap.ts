// Several extensions change the same methods of a pi component at once (the editor's container,
// for example). Each puts its layer, which receives what was below; the last one to be put
// stays outermost. Since the layers are remembered apart, they can be removed in any order.

type Fn = (...args: any[]) => unknown;
type Layer = (next: Fn) => Fn;

interface Stack {
    // The object's own method, if it did not inherit it.
    own: PropertyDescriptor | undefined;
    base: Fn;
    layers: Layer[];
}

const stacks = new WeakMap<object, Map<PropertyKey, Stack>>();

// Returns how to remove the layer. If the object does not have the method, below there is a
// function that does nothing.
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
