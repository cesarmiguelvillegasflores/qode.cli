import { delimiter } from "node:path";

// Lo que lanza un comando hereda sus variables de entorno, aunque se separe de él
// con «&», nohup o setsid: así se reconoce después.

// Qué qode lo lanzó y en qué proyecto. La hereda todo lo que ejecuta qode.
const VARIABLE = "QODE_PROCESO";
// Distinguen un comando de lo que Pi ejecuta por su cuenta, como lo que copia al
// portapapeles. La primera la pone Pi en los del agente; la otra, qode en los de «!».
const DEL_AGENTE = "PI_SESSION_ID";
const DEL_USUARIO = "QODE_COMANDO";

export interface Marca {
    // El qode que lo lanzó.
    qode: number;
    proyecto: string;
}

/** Marca lo que se ejecute desde ahora. */
export function marcar(entorno: NodeJS.ProcessEnv, { qode, proyecto }: Marca) {
    // Sin espacios ni letras raras: macOS enseña las variables en una sola línea.
    entorno[VARIABLE] = `${qode}:${encodeURIComponent(proyecto)}`;
}

/**
 * Las variables de un comando de «!». Tienen que llegarle al propio shell: puestas dentro
 * con `export`, un bucle en segundo plano, que es ese shell, quedaba sin reconocer.
 * `programas` es la carpeta de los que descarga Pi, que él también añade.
 */
export function entornoDelUsuario(entorno: NodeJS.ProcessEnv, programas: string): NodeJS.ProcessEnv {
    // En Windows se llama «Path».
    const PATH = Object.keys(entorno).find((nombre) => nombre.toUpperCase() === "PATH") ?? "PATH";
    const carpetas = (entorno[PATH] ?? "").split(delimiter).filter(Boolean);
    const todas = carpetas.includes(programas) ? carpetas : [programas, ...carpetas];
    return { ...entorno, [PATH]: todas.join(delimiter), [DEL_USUARIO]: "1" };
}

/** La marca de un comando, según sus variables, separadas por el carácter 0. */
export function leerMarca(entorno: string): Marca | undefined {
    const variables = new Map(
        entorno.split("\0").map((variable) => {
            const igual = variable.indexOf("=");
            return [variable.slice(0, igual), variable.slice(igual + 1)];
        }),
    );
    const [, qode, proyecto] = /^(\d+):(.+)$/s.exec(variables.get(VARIABLE) ?? "") ?? [];
    const esComando = variables.has(DEL_AGENTE) || variables.has(DEL_USUARIO);
    return qode && proyecto && esComando ? { qode: Number(qode), proyecto: descifrar(proyecto) } : undefined;
}

function descifrar(proyecto: string) {
    try {
        return decodeURIComponent(proyecto);
    } catch {
        // No la puso así este qode.
        return proyecto;
    }
}
