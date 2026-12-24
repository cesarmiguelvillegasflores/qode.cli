import type { Modo } from "../../comun/modo.ts";

// Qué quiere hacer el agente, para decidir si puede.
export type Clase =
    | "lectura"
    // Leer un archivo con claves o contraseñas (.env, id_rsa…).
    | "claves"
    | "editar"
    // Dentro del proyecto, pero con claves o capaz de ejecutar código (.git, .pi).
    | "editarDelicado"
    // Fuera del proyecto, o donde no se pudo comprobar.
    | "editarFuera"
    | "comandoLectura"
    | "comando"
    // Nombra un archivo con claves y no es de solo lectura.
    | "comandoClaves"
    | "comandoPeligroso"
    // De un servidor MCP o de otra extensión: no se sabe qué hace.
    | "otra";

export type Decision =
    | "permitir"
    // Vale el permiso para toda la sesión, y se ofrece.
    | "preguntar"
    | "preguntar-siempre"
    | "bloquear";

const TABLA: Record<Clase, Record<Modo, Decision>> = {
    lectura: { plan: "permitir", manual: "permitir", auto: "permitir" },
    claves: { plan: "preguntar-siempre", manual: "preguntar-siempre", auto: "preguntar-siempre" },
    editar: { plan: "bloquear", manual: "preguntar", auto: "permitir" },
    editarDelicado: { plan: "bloquear", manual: "preguntar-siempre", auto: "preguntar-siempre" },
    editarFuera: { plan: "bloquear", manual: "preguntar-siempre", auto: "preguntar-siempre" },
    comandoLectura: { plan: "permitir", manual: "preguntar", auto: "preguntar" },
    comando: { plan: "bloquear", manual: "preguntar", auto: "preguntar" },
    comandoClaves: { plan: "bloquear", manual: "preguntar-siempre", auto: "preguntar-siempre" },
    comandoPeligroso: { plan: "bloquear", manual: "preguntar-siempre", auto: "preguntar-siempre" },
    otra: { plan: "preguntar-siempre", manual: "preguntar", auto: "preguntar" },
};

export function decidir(clase: Clase, modo: Modo): Decision {
    return TABLA[clase][modo];
}
