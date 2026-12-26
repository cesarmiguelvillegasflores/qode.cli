// Mientras null enseña una lección, los paneles centrados (el menú de
// comandos, el de atajos y los de Pi) se corren a la derecha para dejarle
// sitio a su izquierda. Lo fija la ayuda y lo leen los demás al abrir su
// panel, como el idioma.

let reservation = 0;

// Columnas que necesita null a la izquierda de los paneles; 0 para ninguna.
export function reserveLeft(columnCount: number) {
    reservation = Math.max(0, columnCount);
}

// Para una vista a pantalla completa, que no se puede correr.
export function reservedColumns() {
    return reservation;
}

// El `offsetX` de un panel centrado de `ancho` columnas: lo mínimo para dejar
// la reserva a su izquierda, sin salirse por la derecha.
export function scrollX(width: number, columnCount: number) {
    const left = Math.floor((columnCount - width) / 2);
    if (reservation === 0 || left >= reservation) {
        return 0;
    }
    return Math.max(0, Math.min(reservation - left, columnCount - width - left));
}
