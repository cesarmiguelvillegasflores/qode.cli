// Mientras null enseña una lección, los paneles centrados (el menú de
// comandos, el de atajos y los de Pi) se corren a la derecha para dejarle
// sitio a su izquierda. Lo fija la ayuda y lo leen los demás al abrir su
// panel, como el idioma.

let reserva = 0;

// Columnas que necesita null a la izquierda de los paneles; 0 para ninguna.
export function reservarIzquierda(columnas: number) {
    reserva = Math.max(0, columnas);
}

// Para una vista a pantalla completa, que no se puede correr.
export function columnasReservadas() {
    return reserva;
}

// El `offsetX` de un panel centrado de `ancho` columnas: lo mínimo para dejar
// la reserva a su izquierda, sin salirse por la derecha.
export function desplazamientoX(ancho: number, columnas: number) {
    const izquierda = Math.floor((columnas - ancho) / 2);
    if (reserva === 0 || izquierda >= reserva) {
        return 0;
    }
    return Math.max(0, Math.min(reserva - izquierda, columnas - ancho - izquierda));
}
