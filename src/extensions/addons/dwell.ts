// How long the user stays on a row before what it is missing is asked for.
const DELAY = 300;

export type Load = (signal: AbortSignal) => Promise<void>;

// Loads what the row the user stops on is missing, so going through a list asks for nothing.
// `on` is told each time a row is drawn; `load` never fails.
export function createDwell<T extends { id: string }>(missing: (item: T) => Load | undefined, arrived: () => void) {
    let current: string | undefined;
    let leaving = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    let stopped = false;
    const leave = () => {
        clearTimeout(timer);
        leaving.abort();
    };
    return {
        on(item: T) {
            if (stopped || item.id === current) {
                return;
            }
            leave();
            current = item.id;
            const load = missing(item);
            if (!load) {
                return;
            }
            const { signal } = (leaving = new AbortController());
            timer = setTimeout(() => {
                void load(signal).then(() => {
                    if (!signal.aborted) {
                        arrived();
                    }
                });
            }, DELAY);
        },
        stop() {
            stopped = true;
            leave();
        },
    };
}
