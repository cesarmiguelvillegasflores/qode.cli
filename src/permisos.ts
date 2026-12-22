import type { ExtensionFactory } from "@earendil-works/pi-coding-agent";

export type Confirmar = (
    pregunta: string,
    signal?: AbortSignal,
) => Promise<boolean>;

const SIN_CONFIRMACION = new Set(["read", "grep", "find", "ls"]);

export function permisos(confirmar: Confirmar): ExtensionFactory {
    return (pi) => {
        pi.on("tool_call", async (e, ctx) => {
            if (SIN_CONFIRMACION.has(e.toolName)) {
                return;
            }

            console.log(JSON.stringify(e.input, null, 2));

            if (!(await confirmar(`Allow ${e.toolName}? (y/n) `, ctx.signal))) {
                return { block: true, reason: "The user did not allow it" };
            }
        });
    };
}
