import type { Mode } from "../../shared/mode.ts";

// Qué quiere hacer el agente, para decidir si puede.
export type Classroom =
    | "read"
    // Leer un archivo con claves o contraseñas (.env, id_rsa…).
    | "secrets"
    | "edit"
    // Dentro del proyecto, pero con claves o capaz de ejecutar código (.git, .pi).
    | "editSensitive"
    // Fuera del proyecto, o donde no se pudo comprobar.
    | "editOutside"
    | "readCommand"
    | "command"
    // Nombra un archivo con claves y no es de solo lectura.
    | "secretsCommand"
    | "dangerousCommand"
    // De un servidor MCP o de otra extensión: no se sabe qué hace.
    | "other";

export type Decision =
    | "allow"
    // Vale el permiso para toda la sesión, y se ofrece.
    | "ask"
    | "always-ask"
    | "block";

const TABLE: Record<Classroom, Record<Mode, Decision>> = {
    read: { plan: "allow", manual: "allow", auto: "allow" },
    secrets: { plan: "always-ask", manual: "always-ask", auto: "always-ask" },
    edit: { plan: "block", manual: "ask", auto: "allow" },
    editSensitive: { plan: "block", manual: "always-ask", auto: "always-ask" },
    editOutside: { plan: "block", manual: "always-ask", auto: "always-ask" },
    readCommand: { plan: "allow", manual: "allow", auto: "allow" },
    command: { plan: "block", manual: "ask", auto: "ask" },
    secretsCommand: { plan: "block", manual: "always-ask", auto: "always-ask" },
    dangerousCommand: { plan: "block", manual: "always-ask", auto: "always-ask" },
    other: { plan: "always-ask", manual: "ask", auto: "ask" },
};

export function decide(classroom: Classroom, mode: Mode): Decision {
    return TABLE[classroom][mode];
}
