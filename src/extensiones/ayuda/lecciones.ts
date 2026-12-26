import type { Estado, Pantalla } from "./estado.ts";
import type { IdTema } from "./textos.ts";
import { textosLecciones } from "./textos-lecciones.ts";

// Lo que se sabe del usuario y que cambia lo que dice null.
export interface Info {
    modelo?: string;
    proveedor?: string;
    // Si el modelo deja elegir cuánto piensa.
    razona: boolean;
    // Los comandos de las skills («skill:nombre») y de las plantillas.
    skills: string[];
    plantillas: string[];
    // La última herramienta que usó el agente (o que pide permiso).
    herramienta?: string;
    // Las teclas de Pi, que el usuario puede cambiar.
    teclas: { modelo: string };
}

export interface PasoLeccion {
    texto: (info: Info, estado: Estado) => string;
    // Lo que señala: una zona (src/comun/zonas.ts). Si termina en «:», la
    // primera cuyo id empieza así, como «comando:skill:».
    zona?: string;
    // Cuándo está hecho, según lo que se ve y lo que ya hizo el usuario. Sin
    // condición, el paso es de explicar y sigue con Enter.
    hecho?: (estado: Estado) => boolean;
    // Si tiene sentido al llegar a él: un paso que cuenta lo que pasó tras
    // algo que el usuario se saltó, no se muestra.
    si?: (estado: Estado) => boolean;
    // Las pantallas en las que tiene sentido lo que dice (por defecto, el
    // chat). En otra, null comenta esa pantalla (reacciones.ts).
    en?: readonly Pantalla[];
}

export interface Leccion {
    // Necesita al agente, y por tanto un modelo.
    necesitaModelo: boolean;
    pasos: PasoLeccion[];
}

type Textos = ReturnType<typeof textosLecciones>;
type Valor = string | ((info: Info, estado: Estado) => string);

// Un paso que dice `elegir(textos)`, en el idioma de cuando se dibuja.
function paso(elegir: (t: Textos) => Valor, resto: Omit<PasoLeccion, "texto"> = {}): PasoLeccion {
    return {
        texto: (info, estado) => {
            const valor = elegir(textosLecciones());
            return typeof valor === "function" ? valor(info, estado) : valor;
        },
        ...resto,
    };
}

const cierre = paso((t) => t.cierre);

// Mientras se ve una pantalla, el paso que la explica; al cerrarla, está hecho.
const mientras = (pantalla: Pantalla) => ({
    hecho: (e: Estado) => e.pantalla !== pantalla,
    en: [pantalla],
});

// El guion de cada tema. Termina siempre en el cierre.
export function crearLeccion(tema: IdTema, info: Info): Leccion {
    const sin = (pasos: PasoLeccion[]): Leccion => ({ necesitaModelo: false, pasos: [...pasos, cierre] });
    const con = (pasos: PasoLeccion[]): Leccion => ({ necesitaModelo: true, pasos: [...pasos, cierre] });
    switch (tema) {
        case "agente":
            return con([
                paso((t) => t.agente.que),
                paso((t) => t.agente.chat, { zona: "editor", hecho: (e) => e.historial.envio() }),
                // Si se lo saltó; si luego escribe, sigue con lo que hace el
                // agente, que va detrás.
                paso((t) => t.agente.sinEscribir, { si: (e) => !e.historial.envio() }),
                paso((t) => t.agente.mira, {
                    si: (e) => e.historial.envio(),
                    hecho: (e) => e.historial.respuestaTrasEnvio(),
                }),
            ]);
        case "modelo":
            return sin([
                paso((t) => t.modelo.que),
                paso((t) => t.modelo.barra, { zona: "modelo" }),
                paso((t) => t.modelo.cambiar, {
                    zona: "modelo",
                    hecho: (e) => e.historial.vio("modelos") || e.historial.hubo("modelo"),
                }),
                paso((t) => t.modelo.elegir, mientras("modelos")),
                paso((t) => t.modelo.cambiado, { zona: "modelo" }),
            ]);
        case "proveedor":
            return sin([
                paso((t) => t.proveedor.que),
                paso((t) => t.proveedor.barra, { zona: "modelo" }),
                paso((t) => t.proveedor.login, { zona: "editor", hecho: (e) => e.historial.vio("login") }),
                paso((t) => t.proveedor.enLogin, mientras("login")),
                paso((t) => t.proveedor.claves),
            ]);
        case "contexto":
            return sin([
                paso((t) => t.contexto.que),
                paso((t) => t.contexto.barra, { zona: "contexto" }),
                paso((t) => t.contexto.session, { zona: "editor", hecho: (e) => e.historial.envio("/session") }),
                paso((t) => t.contexto.consejo),
            ]);
        case "razonamiento":
            if (!info.razona) {
                return sin([
                    paso((t) => t.razonamiento.que),
                    paso((t) => t.razonamiento.sinNiveles, { zona: "modelo" }),
                ]);
            }
            return sin([
                paso((t) => t.razonamiento.que),
                paso((t) => t.razonamiento.barra, { zona: "razonamiento" }),
                paso((t) => t.razonamiento.cambiar, {
                    zona: "razonamiento",
                    hecho: (e) => e.historial.hubo("razonamiento") && e.pantalla === "chat",
                }),
                paso((t) => t.razonamiento.color, { zona: "razonamiento" }),
            ]);
        case "herramientas":
            return con([
                paso((t) => t.herramientas.que),
                paso((t) => t.herramientas.carpeta, { zona: "carpeta" }),
                paso((t) => t.herramientas.modos, { zona: "modo" }),
                // En auto no preguntaría, y en plan no podría crear el archivo.
                paso((t) => t.herramientas.manual, { zona: "modo", hecho: (e) => e.modo === "manual" }),
                paso((t) => t.herramientas.pedir, { zona: "editor", hecho: (e) => e.historial.envio() }),
                // Si el agente responde sin pedir permiso, no hay nada que explicar.
                paso((t) => t.herramientas.espera, {
                    si: (e) => e.historial.envio(),
                    hecho: (e) => e.historial.vio("permiso") || e.historial.respuestaTrasEnvio(),
                }),
                paso((t) => t.herramientas.permiso, mientras("permiso")),
                paso((t) => t.herramientas.fin),
            ]);
        case "flujo":
            return sin([
                paso((t) => t.flujo.que),
                paso((t) => t.flujo.pequena),
                paso((t) => t.flujo.grande),
                paso((t) => t.flujo.cierre),
                paso((t) => t.flujo.apagar, { zona: "editor" }),
            ]);
        case "sesiones":
            return sin([
                paso((t) => t.sesiones.que),
                paso((t) => t.sesiones.session, { zona: "editor", hecho: (e) => e.historial.envio("/session") }),
                paso((t) => t.sesiones.mas),
            ]);
        case "compactar":
            return sin([
                paso((t) => t.compactar.que),
                paso((t) => t.compactar.barra, { zona: "contexto" }),
                paso((t) => t.compactar.manual, { zona: "editor" }),
            ]);
        case "comandos":
            return sin([
                paso((t) => t.comandos.que),
                paso((t) => t.comandos.barra, {
                    zona: "editor",
                    hecho: (e) => e.chat.startsWith("/") || e.historial.vio("comandos"),
                }),
                paso((t) => t.comandos.menu, { zona: "editor", hecho: (e) => e.historial.vio("comandos") }),
                paso((t) => t.comandos.elegir, { zona: "menu", ...mientras("comandos") }),
                paso((t) => t.comandos.atajos),
            ]);
        case "skills":
            if (info.skills.length === 0) {
                return sin([paso((t) => t.skills.que), paso((t) => t.skills.sin)]);
            }
            return con([
                paso((t) => t.skills.que),
                paso((t) => t.skills.abrir, {
                    zona: "editor",
                    hecho: (e) => e.historial.vio("comandos") || e.chat.startsWith("/skill:"),
                }),
                // Con el menú abierto señala la skill elegida; si se cerró sin
                // elegir, pide abrirlo otra vez.
                paso((t) => t.skills.aqui, {
                    zona: "comando:skill:",
                    hecho: (e) => e.chat.startsWith("/skill:") || e.historial.envio("/skill:"),
                    en: ["comandos", "chat"],
                }),
                paso((t) => t.skills.escribir, { zona: "editor", hecho: (e) => e.historial.envio("/skill:") }),
                paso((t) => t.skills.sinUsar, { si: (e) => !e.historial.envio("/skill:") }),
                paso((t) => t.skills.trabaja, {
                    si: (e) => e.historial.envio("/skill:"),
                    hecho: (e) => e.historial.respuestaTrasEnvio("/skill:"),
                }),
            ]);
        case "mcp":
            return sin([
                paso((t) => t.mcp.que),
                paso((t) => t.mcp.ver, {
                    zona: "editor",
                    hecho: (e) => e.historial.vio("mcp") || e.historial.envio("/mcp"),
                }),
                paso((t) => t.mcp.menu, mientras("mcp")),
                // Sin servidores, /mcp solo avisa y no abre ninguna lista.
                paso((t) => (_i, e) => {
                    const antes = e.historial.vio("mcp") ? "" : e.historial.envio("/mcp") ? t.mcp.vacio : t.mcp.mirar;
                    return antes === "" ? t.mcp.anadir : `${antes} ${t.mcp.anadir}`;
                }),
            ]);
        case "plantillas":
            return sin([
                paso((t) => t.plantillas.que),
                info.plantillas.length > 0
                    ? paso((t) => t.plantillas.ver, { zona: "editor", hecho: (e) => e.chat.startsWith("/") })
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
