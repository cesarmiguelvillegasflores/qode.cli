import { visibleWidth } from "@earendil-works/pi-tui";
import type { Papel } from "../../shared/roles.ts";
import { recortar } from "../../shared/text.ts";
import { LOGO } from "./logo.ts";
import { ANCHO_PET, PET } from "../../shared/pet.ts";
import type { Zona } from "../../shared/zones.ts";

export interface Atajo {
    // Lo señala en las zonas: la acción que se ve cambia con el idioma.
    id: string;
    tecla: string;
    accion: string;
}

// Una fila de la columna izquierda del resumen: la versión, la carpeta…
export interface Dato {
    etiqueta: string;
    valor: string;
    // Por dónde se recorta el valor si no cabe: una ruta, por el principio.
    recorte?: "inicio" | "final";
    // Con el color de los datos, no el de los demás valores.
    destacado?: boolean;
}

// Cómo se dibuja la mascota: «sin-mascota» deja su hueco (mientras viaja hasta
// el chat) y «solo-logo» centra «qode.cli» solo (cuando ya está allí).
export type EstadoTarjeta = "completa" | "sin-mascota" | "solo-logo";

// La línea que invita a empezar, con la tecla resaltada.
export interface Invitacion {
    antes: string;
    tecla: string;
    despues: string;
}

export interface Datos {
    version: string;
    // La columna izquierda del resumen; los atajos van en la derecha.
    info: Dato[];
    atajos: Atajo[];
    mascota?: EstadoTarjeta;
    // Solo en la portada; después su sitio queda vacío, para que la tarjeta
    // no se mueva.
    invitacion?: Invitacion;
}

type Color = "accent" | "muted" | Exclude<Papel, "costo">;
export type Pintar = (color: Color, texto: string) => string;

// La mascota a la izquierda del logo.
const SEPARACION = 4;
const ARTE = juntar(PET, LOGO, SEPARACION);
// La misma disposición con el hueco de la mascota.
const ARTE_SIN_MASCOTA = juntar(
    PET.map((linea) => " ".repeat(visibleWidth(linea))),
    LOGO,
    SEPARACION,
);

// La línea entre el dibujo y el resumen, la que hay antes de la invitación y la
// suya, y una línea de aire arriba y otra abajo: Pi deja una vacía sobre el
// editor. Las filas del resumen se suman.
const LINEAS_FIJAS = 5;

// Espacios tras la etiqueta más larga, tras la tecla más larga y entre las
// dos columnas del resumen.
const TRAS_ETIQUETA = 2;
const TRAS_TECLA = 3;
const ENTRE_COLUMNAS = 6;

function anchoDe(lineas: string[]) {
    return Math.max(0, ...lineas.map(visibleWidth));
}

// Pone un bloque al lado del otro, centrados en vertical entre sí.
function juntar(izquierda: string[], derecha: string[], separacion: number) {
    const alto = Math.max(izquierda.length, derecha.length);
    const anchoIzquierda = anchoDe(izquierda);
    const anchoDerecha = anchoDe(derecha);
    const fila = (bloque: string[], i: number) =>
        bloque[i - Math.floor((alto - bloque.length) / 2)] ?? "";
    return Array.from({ length: alto }, (_, i) => {
        const a = fila(izquierda, i);
        const b = fila(derecha, i);
        return (
            a +
            " ".repeat(anchoIzquierda - visibleWidth(a) + separacion) +
            b +
            " ".repeat(anchoDerecha - visibleWidth(b))
        );
    });
}

function filasDe(datos: Datos) {
    return Math.max(datos.info.length, datos.atajos.length);
}

// El resumen en dos columnas: a la izquierda cada dato con su etiqueta y a la
// derecha cada atajo con su tecla. Todas las filas miden lo mismo, para que al
// centrarlas queden alineadas, y nunca más que `ancho`: los valores se
// recortan, y si ni así cabe, se quitan los atajos. `zonas` da la fila y la
// columna de los datos y de cada atajo dentro del bloque.
function resumen(datos: Datos, ancho: number, pintar: Pintar) {
    const anchoEtiqueta = anchoDe(datos.info.map(({ etiqueta }) => etiqueta)) + TRAS_ETIQUETA;
    const anchoTecla = anchoDe(datos.atajos.map(({ tecla }) => tecla)) + TRAS_TECLA;
    const anchoAtajos = anchoDe(datos.atajos.map(({ accion }) => accion)) + anchoTecla;
    const conAtajos =
        datos.atajos.length > 0 && anchoEtiqueta + 1 + ENTRE_COLUMNAS + anchoAtajos <= ancho;
    const derecha = conAtajos ? ENTRE_COLUMNAS + anchoAtajos : 0;

    const sitio = Math.max(0, ancho - anchoEtiqueta - derecha);
    const valores = datos.info.map(({ valor, recorte }) => recortar(valor, sitio, recorte ?? "final"));
    // La tarjeta solo se dibuja con sitio para el dibujo, más ancho que las
    // etiquetas.
    const izquierda = anchoEtiqueta + anchoDe(valores);

    const lineas: string[] = [];
    const pintadas: string[] = [];
    // Los datos de la izquierda, juntos: la bienvenida los explica de una vez.
    const zonas: Zona[] = [
        { id: "datos", fila: 0, col: 0, ancho: izquierda, alto: datos.info.length },
    ];
    for (let i = 0; i < filasDe(datos); i++) {
        const dato = datos.info[i];
        let linea = "";
        let pintada = "";
        if (dato) {
            const hueco = " ".repeat(anchoEtiqueta - visibleWidth(dato.etiqueta));
            linea = dato.etiqueta + hueco + valores[i];
            pintada =
                pintar("etiqueta", dato.etiqueta) +
                hueco +
                pintar(dato.destacado ? "dato" : "valor", valores[i]!);
        }
        const relleno = " ".repeat(izquierda - visibleWidth(linea));
        linea += relleno;
        pintada += relleno;

        const atajo = datos.atajos[i];
        if (conAtajos) {
            const separacion = " ".repeat(ENTRE_COLUMNAS);
            const hueco = atajo ? " ".repeat(anchoTecla - visibleWidth(atajo.tecla)) : "";
            const texto = atajo ? atajo.tecla + hueco + atajo.accion : "";
            const resto = " ".repeat(anchoAtajos - visibleWidth(texto));
            if (atajo) {
                zonas.push({
                    id: `atajo:${atajo.id}`,
                    fila: i,
                    col: izquierda + ENTRE_COLUMNAS,
                    ancho: visibleWidth(texto),
                    alto: 1,
                });
            }
            linea += separacion + texto + resto;
            pintada +=
                separacion +
                (atajo ? pintar("accent", atajo.tecla) + hueco + pintar("valor", atajo.accion) : "") +
                resto;
        }
        lineas.push(linea);
        pintadas.push(pintada);
    }
    return { lineas, pintadas, zonas };
}

function margenCentrado(texto: string, ancho: number) {
    return Math.floor((ancho - visibleWidth(texto)) / 2);
}

function centrar(texto: string, ancho: number) {
    const izquierda = margenCentrado(texto, ancho);
    const derecha = ancho - visibleWidth(texto) - izquierda;
    return " ".repeat(izquierda) + texto + " ".repeat(derecha);
}

// La invitación centrada; si no cabe, recortada y sin resaltar.
function invitar({ antes, tecla, despues }: Invitacion, ancho: number, pintar: Pintar) {
    const texto = antes + tecla + despues;
    return visibleWidth(texto) > ancho
        ? pintar("muted", recortar(texto, ancho, "final"))
        : centrar(pintar("muted", antes) + pintar("accent", tecla) + pintar("muted", despues), ancho);
}

// Centrado en horizontal y en vertical. Pi falla si una línea supera el ancho
// de la terminal. `alto` son las líneas libres entre la barra superior y el
// editor: el resultado no las supera y deja arriba la mitad de las que sobran.
// Las zonas (la mascota, el logo, el resumen, sus datos y cada atajo) tienen la fila dentro de esas
// líneas, y no dependen de si la mascota está o no: si cabe se decide siempre
// con la tarjeta completa.
function componer(datos: Datos, ancho: number, alto: number, pintar: Pintar) {
    if (anchoDe(ARTE) > ancho || ARTE.length + LINEAS_FIJAS + filasDe(datos) > alto) {
        const contenido = [
            centrar(
                pintar("logo", recortar(`qode.cli v${datos.version}`, ancho, "final")),
                ancho,
            ),
            ...(datos.invitacion && alto >= 4 ? ["", invitar(datos.invitacion, ancho, pintar)] : []),
        ];
        return { lineas: conAire(contenido, alto), zonas: [] };
    }

    const { lineas, pintadas, zonas: partes } = resumen(datos, ancho, pintar);
    const estado = datos.mascota ?? "completa";
    // Todas las líneas de cada dibujo miden lo mismo: al centrarlas no se
    // desalinean. Los tres miden lo mismo de alto, así que el pie no se mueve.
    const arte =
        estado === "completa" ? ARTE : estado === "sin-mascota" ? ARTE_SIN_MASCOTA : LOGO;
    const contenido = [
        ...arte.map((l) => centrar(pintar("logo", l), ancho)),
        "",
        ...pintadas.map((pintada) => centrar(pintada, ancho)),
        "",
        datos.invitacion ? invitar(datos.invitacion, ancho, pintar) : "",
    ];
    const arriba = aireArriba(contenido, alto);
    const izquierdaResumen = margenCentrado(lineas[0] ?? "", ancho);
    const filaResumen = arriba + ARTE.length + 1;
    const zonas: Zona[] = [
        // Donde está la mascota en la tarjeta completa: de donde sale.
        {
            id: "mascota",
            fila: arriba + Math.floor((ARTE.length - PET.length) / 2),
            col: margenCentrado(ARTE[0] ?? "", ancho),
            ancho: ANCHO_PET,
            alto: PET.length,
        },
        // Donde queda «qode.cli» solo y centrado.
        {
            id: "logo",
            fila: arriba + Math.floor((ARTE.length - LOGO.length) / 2),
            col: margenCentrado(LOGO[0] ?? "", ancho),
            ancho: anchoDe(LOGO),
            alto: LOGO.length,
        },
        // El resumen entero: la bienvenida pone la mascota debajo, sin taparlo.
        {
            id: "resumen",
            fila: filaResumen,
            col: izquierdaResumen,
            ancho: anchoDe(lineas),
            alto: lineas.length,
        },
        ...partes.map((zona) => ({
            ...zona,
            fila: zona.fila + filaResumen,
            col: zona.col + izquierdaResumen,
        })),
    ];
    return { lineas: conAire(contenido, alto), zonas };
}

function aireArriba(contenido: string[], alto: number) {
    return Math.max(0, Math.floor((alto - contenido.length) / 2));
}

function conAire(contenido: string[], alto: number) {
    return [...Array<string>(aireArriba(contenido, alto)).fill(""), ...contenido];
}

export function dibujarTarjeta(
    datos: Datos,
    ancho: number,
    alto: number,
    pintar: Pintar,
) {
    return componer(datos, ancho, alto, pintar).lineas;
}

export function zonasDeTarjeta(datos: Datos, ancho: number, alto: number) {
    return componer(datos, ancho, alto, (_color, texto) => texto).zonas;
}
