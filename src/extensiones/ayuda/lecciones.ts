import type { IdTema } from "./textos.ts";
import { textosLecciones } from "./textos-lecciones.ts";

// Lo que se sabe del usuario y que cambia lo que dice null.
export interface Info {
    modelo?: string;
    proveedor?: string;
    // Los comandos de las skills («skill:nombre») y de las plantillas.
    skills: string[];
    plantillas: string[];
    // La última herramienta que usó el agente durante la lección.
    herramienta?: string;
    // Las teclas de Pi, que el usuario puede cambiar.
    teclas: { modelo: string; razonamiento: string };
}

// Lo que termina un paso.
export type Espera =
    // Enter o → con el chat vacío.
    | "seguir"
    // El usuario envía un mensaje o comando que empieza así ("" = cualquiera).
    | { enviado: string }
    // El texto del chat empieza así, por ejemplo tras Tab en el menú.
    | { editor: string }
    | "menu-abierto"
    | "menu-cerrado"
    // Cambia el modelo o el nivel de razonamiento.
    | "modelo"
    | "razonamiento"
    // La extensión de permisos pregunta, o el usuario responde.
    | "permiso"
    | "permiso-resuelto"
    // El agente termina de responder.
    | "respuesta";

export interface PasoLeccion {
    texto: (info: Info) => string;
    // Lo que señala: una zona (src/comun/zonas.ts). Si termina en «:», la
    // primera cuyo id empieza así, como «comando:skill:».
    zona?: string;
    espera?: Espera;
    // Si pasa esto, vuelve al paso anterior: por ejemplo, si se cierra el
    // menú en el que había que elegir.
    retroceder?: Espera;
}

export interface Leccion {
    // Necesita al agente, y por tanto un modelo.
    necesitaModelo: boolean;
    pasos: PasoLeccion[];
}

type Textos = ReturnType<typeof textosLecciones>;
type Valor = string | ((info: Info) => string);

// Un paso que dice `elegir(textos)`, en el idioma de cuando se dibuja.
function paso(
    elegir: (t: Textos) => Valor,
    resto: Omit<PasoLeccion, "texto"> = {},
): PasoLeccion {
    return {
        texto: (info) => {
            const valor = elegir(textosLecciones());
            return typeof valor === "function" ? valor(info) : valor;
        },
        ...resto,
    };
}

const cierre = paso((t) => t.cierre);

// El guion de cada tema. Termina siempre en el cierre.
export function crearLeccion(tema: IdTema, info: Info): Leccion {
    const sin = (pasos: PasoLeccion[]): Leccion => ({ necesitaModelo: false, pasos: [...pasos, cierre] });
    const con = (pasos: PasoLeccion[]): Leccion => ({ necesitaModelo: true, pasos: [...pasos, cierre] });
    switch (tema) {
        case "agente":
            return con([
                paso((t) => t.agente.que),
                paso((t) => t.agente.chat, { zona: "editor", espera: { enviado: "" } }),
                paso((t) => t.agente.mira, { espera: "respuesta" }),
            ]);
        case "modelo":
            return sin([
                paso((t) => t.modelo.que),
                paso((t) => t.modelo.barra, { zona: "modelo" }),
                paso((t) => t.modelo.cambiar, { zona: "modelo", espera: "menu-abierto" }),
                paso((t) => t.modelo.elegir, { espera: "menu-cerrado" }),
                paso((t) => t.modelo.cambiado, { zona: "modelo" }),
            ]);
        case "proveedor":
            return sin([
                paso((t) => t.proveedor.que),
                paso((t) => t.proveedor.barra, { zona: "modelo" }),
                paso((t) => t.proveedor.login, { zona: "editor", espera: { enviado: "/login" } }),
                paso((t) => t.proveedor.menu, { espera: "menu-cerrado" }),
                paso((t) => t.proveedor.claves),
            ]);
        case "contexto":
            return sin([
                paso((t) => t.contexto.que),
                paso((t) => t.contexto.pie, { zona: "pie" }),
                paso((t) => t.contexto.session, { zona: "editor", espera: { enviado: "/session" } }),
                paso((t) => t.contexto.consejo),
            ]);
        case "razonamiento":
            return sin([
                paso((t) => t.razonamiento.que),
                paso((t) => t.razonamiento.barra, { zona: "modelo" }),
                paso((t) => t.razonamiento.cambiar, { zona: "modelo", espera: "razonamiento" }),
                paso((t) => t.razonamiento.borde, { zona: "editor" }),
            ]);
        case "herramientas":
            return con([
                paso((t) => t.herramientas.que),
                paso((t) => t.herramientas.carpeta, { zona: "carpeta" }),
                paso((t) => t.herramientas.pedir, { zona: "editor", espera: { enviado: "" } }),
                paso((t) => t.herramientas.espera, { espera: "permiso" }),
                paso((t) => t.herramientas.permiso, { espera: "permiso-resuelto" }),
                paso((t) => t.herramientas.fin),
            ]);
        case "sesiones":
            return sin([
                paso((t) => t.sesiones.que),
                paso((t) => t.sesiones.session, { zona: "editor", espera: { enviado: "/session" } }),
                paso((t) => t.sesiones.mas),
            ]);
        case "compactar":
            return sin([
                paso((t) => t.compactar.que),
                paso((t) => t.compactar.pie, { zona: "pie" }),
                paso((t) => t.compactar.manual, { zona: "editor" }),
            ]);
        case "comandos":
            return sin([
                paso((t) => t.comandos.que),
                paso((t) => t.comandos.barra, { zona: "editor", espera: { editor: "/" } }),
                paso((t) => t.comandos.menu, { zona: "editor", espera: "menu-abierto" }),
                paso((t) => t.comandos.elegir, { zona: "menu", espera: "menu-cerrado" }),
                paso((t) => t.comandos.atajos),
            ]);
        case "skills":
            if (info.skills.length === 0) {
                return sin([paso((t) => t.skills.que), paso((t) => t.skills.sin)]);
            }
            return con([
                paso((t) => t.skills.que),
                paso((t) => t.skills.abrir, { zona: "editor", espera: "menu-abierto" }),
                paso((t) => t.skills.aqui, {
                    zona: "comando:skill:",
                    espera: { editor: "/skill:" },
                    retroceder: "menu-cerrado",
                }),
                paso((t) => t.skills.escribir, { zona: "editor", espera: { enviado: "/skill:" } }),
                paso((t) => t.skills.trabaja, { espera: "respuesta" }),
            ]);
        case "mcp":
            return sin([
                paso((t) => t.mcp.que),
                paso((t) => t.mcp.ver, { zona: "editor", espera: { enviado: "/mcp" } }),
                paso((t) => t.mcp.menu, { espera: "menu-cerrado" }),
                paso((t) => t.mcp.anadir),
            ]);
        case "plantillas":
            return sin([
                paso((t) => t.plantillas.que),
                info.plantillas.length > 0
                    ? paso((t) => t.plantillas.ver, { zona: "editor", espera: { editor: "/" } })
                    : paso((t) => t.plantillas.crear),
            ]);
        case "extensiones":
            return sin([
                paso((t) => t.extensiones.que),
                paso((t) => t.extensiones.barra, { zona: "qode" }),
                paso((t) => t.extensiones.donde),
            ]);
        case "archivos-contexto":
            return sin([
                paso((t) => t["archivos-contexto"].que),
                paso((t) => t["archivos-contexto"].lee),
                paso((t) => t["archivos-contexto"].crear, { zona: "editor" }),
            ]);
    }
}
