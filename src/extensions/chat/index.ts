import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { Component, Container, EditorComponent, TUI, TuiMouseEvent } from "@earendil-works/pi-tui";
import { EVENTO_ACTIVIDAD } from "../../shared/activity.ts";
import type { AvisoActividad } from "../../shared/activity.ts";
import { envolver } from "../../shared/wrap.ts";
import { dibujoMini, trazoDe } from "../../shared/null/size.ts";
import { viajar } from "../../shared/null/travel.ts";
import { pintarCon } from "../../shared/roles.ts";
import { ANCHO_MINI } from "../../shared/pet.ts";
import {
    buscarContenedor,
    buscarDocumento,
    componenteConFoco,
    esEditor,
    filasBajoEditor,
    filasDesplazadas,
    obtenerTui,
    sinPreguntas,
} from "../../shared/tui.ts";
import { EVENTO_CHAT, EVENTO_NULL, EVENTO_ZONAS, claveDeZonas } from "../../shared/zones.ts";
import type { AvisoChat, AvisoNull, AvisoZonas, EstadoChat, Zona } from "../../shared/zones.ts";
import { Animacion } from "./animation.ts";
import { vestirBorde } from "./border.ts";
import { ponerCaja } from "./box.ts";
import { ponerPie, quitarCarpetaDelBorde } from "./footer.ts";
import { dibujarPose, pintarPose } from "./poses.ts";
import { efectoDe } from "./key.ts";
import { COL_MINI, FILAS_JUNTO_AL_CHAT, cabeObjeto, conNull, sangriaPara } from "./zone.ts";

// La zona de abajo: el chat, con bordes completos, y debajo una línea para el
// modo y los estados de otras extensiones, con null en miniatura a su izquierda.
// Al abrir qode sin conversación está escondida (la portada) hasta que el usuario
// pulsa Enter; entonces null viaja desde la tarjeta del inicio hasta su sitio.
export function chat(pi: ExtensionAPI) {
    let estado: EstadoChat = "abierto";
    // null no está flotando por la pantalla.
    let enCasa = true;
    let redibujar = () => {};
    let deshacer = () => {};
    let puedeAnimarse = () => false;
    const animacion = new Animacion(
        () => redibujar(),
        () => puedeAnimarse(),
    );
    let abrir = (_conEnter: boolean) => {};
    // Su dibujo en la tarjeta del inicio, de donde sale.
    let enTarjeta: Zona | undefined;

    pi.events.on(EVENTO_ZONAS, (datos) => {
        const { origen, zonas } = datos as AvisoZonas;
        if (origen === "inicio") {
            enTarjeta = zonas.find(({ id }) => id === "mascota");
        }
    });
    pi.events.on(EVENTO_NULL, (datos) => {
        enCasa = (datos as AvisoNull).lugar === "en-casa";
        redibujar();
    });

    pi.events.on(EVENTO_ACTIVIDAD, (datos) => animacion.poner((datos as AvisoActividad).actividad));

    function cambiar(nuevo: EstadoChat, conEnter = false) {
        estado = nuevo;
        pi.events.emit(EVENTO_CHAT, { estado, conEnter } satisfies AvisoChat);
        redibujar();
    }

    pi.on("session_start", (evento, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        const tui = obtenerTui(ctx);
        const contenedor = buscarContenedor(tui);
        if (!contenedor) {
            return;
        }
        redibujar = () => tui.requestRender();
        const responde = sinPreguntas(tui);
        // Mientras el agente espera una respuesta, no está trabajando.
        puedeAnimarse = () =>
            estado === "abierto" && enCasa && cabeObjeto(tui.terminal.columns) && responde();
        const anchoDelModo = ponerPie(ctx);
        const quitarZona = montar(tui, contenedor, ctx, anchoDelModo);
        let interrumpirViaje = () => {};
        deshacer = () => {
            interrumpirViaje();
            quitarZona();
        };

        const vacia = !ctx.sessionManager.getEntries().some(({ type }) => type === "message");
        // Lo que se escribió mientras Pi arrancaba no se puede esconder.
        const escrito = contenedor.children.some((hijo) => esEditor(hijo) && hijo.getText() !== "");
        const conPortada = evento.reason === "startup" && vacia && !escrito;
        cambiar(conPortada ? "portada" : "abierto");
        if (!conPortada) {
            return;
        }

        abrir = (conEnter) => {
            if (estado !== "portada") {
                return;
            }
            const desde = enTarjeta && {
                ...enTarjeta,
                fila: enTarjeta.fila - filasDesplazadas(tui),
            };
            cambiar("abriendo");
            // Sin la tarjeta (no cabe o se desplazó) o sin sitio junto al chat,
            // null no tiene de dónde salir o adónde ir.
            if (!desde || desde.fila <= 0 || sangriaPara(tui.terminal.columns) === 0) {
                cambiar("abierto", conEnter);
                return;
            }
            interrumpirViaje = viajar({
                tui,
                tema: () => ctx.ui.theme,
                desde,
                hasta: () => zonaNull(tui),
                alLlegar: () => cambiar("abierto", conEnter),
            });
        };
        // Pi quita estos oyentes con la sesión.
        ctx.ui.onTerminalInput((datos) => {
            // Con un diálogo abierto, las teclas son suyas.
            if (estado !== "portada" || !esEditor(componenteConFoco(tui))) {
                return undefined;
            }
            const efecto = efectoDe(datos);
            if (efecto !== "pasar") {
                abrir(efecto === "empezar");
            }
            return efecto === "empezar" ? { consume: true } : undefined;
        });
    });

    // Un mensaje que no se escribió aquí: `qode "una pregunta"`.
    pi.on("input", () => abrir(false));
    pi.on("agent_start", () => abrir(false));

    pi.on("session_shutdown", () => {
        deshacer();
        deshacer = () => {};
        animacion.cerrar();
        puedeAnimarse = () => false;
        abrir = () => {};
        redibujar = () => {};
    });

    // Cambia cómo se dibujan el contenedor del editor y lo que Pi pone debajo.
    // Va por fuera de lo que haga `paneles` con ese contenedor.
    function montar(
        tui: TUI,
        contenedor: Container,
        ctx: ExtensionContext,
        anchoDelModo: () => number,
    ) {
        const mini = dibujoMini(process.env);
        const trazo = trazoDe(process.env);
        const pintar = (texto: string) => pintarCon(tui, ctx.ui.theme, "logo", texto);
        const seVe = () => estado === "abierto" && enCasa;
        const escondido = () => estado === "portada";
        const sangriaDe = (ancho: number) =>
            sangriaPara(ancho, cabeObjeto(ancho) ? animacion.columnas : 0);
        const quitar: (() => void)[] = [];

        // null con lo que lleva, o quieto. Mientras el sitio del objeto se abre o se
        // cierra, se ve la parte que cabe.
        function filasDeNull(ancho: number): readonly string[] {
            if (!seVe()) {
                return [];
            }
            const objeto = cabeObjeto(ancho) ? animacion.columnas : 0;
            const { actividad } = animacion;
            return actividad && objeto > 0
                ? pintarPose(
                      dibujarPose(actividad, animacion.transcurrido),
                      ANCHO_MINI + objeto,
                      trazo,
                      pintar,
                      (texto) => ctx.ui.theme.fg("text", texto),
                  )
                : mini.map((fila) => pintar(fila) + " ".repeat(objeto));
        }
        let avisadas = "";

        function avisarZonas(ancho: number, alto: number) {
            const sangria = sangriaDe(ancho);
            const debajo = filasBajoEditor(tui, ancho) ?? 1;
            const filas = tui.terminal.rows;
            const comun = { col: sangria, ancho: ancho - sangria };
            const anchoModo = Math.min(anchoDelModo(), ancho - sangria);
            const zonas: Zona[] = [
                { id: "editor", fila: filas - debajo - alto, ...comun, alto, borde: "dentro" },
                ...(sangria > 0 ? [zonaNull(tui)] : []),
                // En el pie, que es la última fila.
                ...(anchoModo > 0
                    ? [{ id: "modo", fila: filas - 1, col: sangria, ancho: anchoModo, alto: 1 }]
                    : []),
            ];
            const clave = claveDeZonas(zonas);
            if (clave !== avisadas) {
                avisadas = clave;
                pi.events.emit(EVENTO_ZONAS, { origen: "chat", zonas } satisfies AvisoZonas);
            }
        }

        function correr(
            componente: Component,
            // Qué filas de null le tocan y junto a qué línea empiezan.
            trozo: (lineas: readonly string[], ancho: number) => { filas: [number, number?]; desde: number },
            alDibujar?: (ancho: number, alto: number) => void,
        ) {
            quitar.push(
                envolver(componente, "render", (dibujar) => (ancho) => {
                    const sangria = sangriaDe(ancho);
                    const lineas = dibujar(ancho - sangria);
                    alDibujar?.(ancho, lineas.length);
                    if (escondido()) {
                        // Las mismas filas: al aparecer, nada se mueve.
                        return lineas.map(() => "");
                    }
                    if (sangria === 0) {
                        return lineas;
                    }
                    const { filas, desde } = trozo(lineas, ancho);
                    return conNull(lineas, filasDeNull(ancho).slice(...filas), desde, sangria);
                }),
                envolver(componente, "handleMouse", (atender) => (evento: TuiMouseEvent) => {
                    const sangria = sangriaDe(evento.width);
                    return escondido() || evento.x < sangria
                        ? undefined
                        : atender({ ...evento, x: evento.x - sangria, width: evento.width - sangria });
                }),
            );
        }

        correr(
            contenedor,
            (lineas) => ({
                filas: [0, FILAS_JUNTO_AL_CHAT],
                desde: lineas.length - FILAS_JUNTO_AL_CHAT,
            }),
            avisarZonas,
        );
        const debajo = tui.children.slice(tui.children.indexOf(contenedor) + 1);
        debajo.forEach((componente, i) =>
            correr(componente, (_lineas, ancho) => ({
                filas: [FILAS_JUNTO_AL_CHAT],
                // Solo la primera línea que haya debajo del chat.
                desde: -debajo.slice(0, i).reduce((n, otro) => n + otro.render(ancho).length, 0),
            })),
        );

        // Lo que Pi escribe al arrancar (contexto, skills, avisos) va tras la
        // cabecera y desplazaría la tarjeta del inicio: se ve al abrir el chat.
        for (const parte of buscarDocumento(tui)?.children.slice(1) ?? []) {
            quitar.push(
                envolver(parte, "render", (dibujar) => (ancho) =>
                    escondido() ? [] : dibujar(ancho),
                ),
            );
        }

        // El editor de Pi y los que ponga después, como el de otra extensión.
        const vestidos = new Map<EditorComponent, () => void>();
        const vestir = (componente: Component) => {
            if (esEditor(componente) && !vestidos.has(componente)) {
                const quitarBorde = vestirBorde(componente, () => ctx.ui.theme);
                const quitarCaja = ponerCaja(componente);
                const devolverCarpeta = quitarCarpetaDelBorde(componente, ctx.cwd);
                vestidos.set(componente, () => {
                    devolverCarpeta();
                    quitarCaja();
                    quitarBorde();
                });
            }
        };
        contenedor.children.forEach(vestir);
        quitar.push(
            envolver(contenedor, "addChild", (agregar) => (componente) => {
                vestir(componente);
                agregar(componente);
            }),
        );

        return () => {
            for (const soltar of [...quitar, ...vestidos.values()]) {
                soltar();
            }
        };
    }
}

// Donde se dibuja la miniatura: null sale de ahí y ahí vuelve. Si el pie tiene
// más de una línea, sube con el chat.
function zonaNull(tui: TUI): Zona {
    const debajo = filasBajoEditor(tui, tui.terminal.columns) ?? 1;
    return {
        id: "null",
        fila: tui.terminal.rows - debajo - FILAS_JUNTO_AL_CHAT,
        col: COL_MINI,
        ancho: ANCHO_MINI,
        alto: FILAS_JUNTO_AL_CHAT + 1,
    };
}
