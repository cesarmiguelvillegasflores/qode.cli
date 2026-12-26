// Cómo se escriben las cantidades en la barra superior y en el resumen al cerrar.

export function formatearCosto(costo: number) {
    return `$${costo.toFixed(costo < 10 ? 3 : 2)}`;
}

/** «42 tok/s», o «– tok/s» si aún no se ha medido. */
export function formatearVelocidad(velocidad: number | null) {
    return `${velocidad === null ? "–" : Math.max(1, Math.round(velocidad))} tok/s`;
}

/** «45m», «2h13m» o «3d4h», redondeando hacia arriba al minuto. */
export function formatearTiempo(ms: number) {
    const minutos = Math.max(0, Math.ceil(ms / 60_000));
    if (minutos < 60) return `${minutos}m`;
    const horas = Math.floor(minutos / 60);
    if (horas < 24) return `${horas}h${String(minutos % 60).padStart(2, "0")}m`;
    return `${Math.floor(horas / 24)}d${horas % 24}h`;
}

/** Lo que tardó algo ya acabado: «8s», «2m03s» o, desde la hora, «2h13m». */
export function formatearDuracion(ms: number) {
    const segundos = Math.max(0, Math.round(ms / 1000));
    if (segundos < 60) return `${segundos}s`;
    if (segundos < 3600) return `${Math.floor(segundos / 60)}m${String(segundos % 60).padStart(2, "0")}s`;
    return formatearTiempo(ms);
}

/** «950», «9.3k», «182k» o «1.2M». */
export function formatearTokens(tokens: number) {
    if (tokens < 1000) return String(tokens);
    // Desde 999 500, en miles se redondearía a «1000k».
    const enMiles = tokens < 999_500;
    const valor = tokens / (enMiles ? 1000 : 1_000_000);
    const redondeado = valor < 9.95 ? valor.toFixed(1).replace(/\.0$/, "") : String(Math.round(valor));
    return redondeado + (enMiles ? "k" : "M");
}
