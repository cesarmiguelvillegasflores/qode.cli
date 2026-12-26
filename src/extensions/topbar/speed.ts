// Con menos, el dato no es fiable: la respuesta llegó casi de golpe.
const MIN_MS = 250;

// Lo que interesa de un mensaje terminado.
export interface Reply {
    stopReason?: string;
    usage?: { output?: number };
}

// Los tokens por segundo a los que escribió el modelo su última respuesta. El
// reloj empieza con lo primero que escribe, así que no cuenta lo que tarda en
// leer el mensaje. Una respuesta cortada, con error o que llega de golpe deja
// la medida anterior.
export function createSpeedometer(now: () => number = () => performance.now()) {
    let from: number | undefined;
    let speed: number | null = null;
    return {
        get speed() {
            return speed;
        },
        start() {
            from = undefined;
        },
        write() {
            from ??= now();
        },
        terminate({ stopReason, usage }: Reply) {
            const ms = from === undefined ? 0 : now() - from;
            const tokens = usage?.output ?? 0;
            from = undefined;
            if (stopReason !== "error" && stopReason !== "aborted" && ms >= MIN_MS && tokens > 0) {
                speed = tokens / (ms / 1000);
            }
        },
        // Con otro modelo, la medida ya no vale.
        forget() {
            from = undefined;
            speed = null;
        },
    };
}
