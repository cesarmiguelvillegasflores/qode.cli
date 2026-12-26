// How amounts are written in the top bar and in the summary on closing.

export function formatCost(cost: number) {
    return `$${cost.toFixed(cost < 10 ? 3 : 2)}`;
}

/** "42 tok/s", or "– tok/s" if not measured yet. */
export function formatSpeed(speed: number | null) {
    return `${speed === null ? "–" : Math.max(1, Math.round(speed))} tok/s`;
}

/** "45m", "2h13m" or "3d4h", rounding up to the minute. */
export function formatTime(ms: number) {
    const minutes = Math.max(0, Math.ceil(ms / 60_000));
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h${String(minutes % 60).padStart(2, "0")}m`;
    return `${Math.floor(hours / 24)}d${hours % 24}h`;
}

/** How long something already finished took: "8s", "2m03s" or, from an hour, "2h13m". */
export function formatDuration(ms: number) {
    const seconds = Math.max(0, Math.round(ms / 1000));
    if (seconds < 60) return `${seconds}s`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m${String(seconds % 60).padStart(2, "0")}s`;
    return formatTime(ms);
}

/** "950", "9.3k", "182k" or "1.2M". */
export function formatTokens(tokens: number) {
    if (tokens < 1000) return String(tokens);
    // From 999,500, in thousands it would round to "1000k".
    const inThousands = tokens < 999_500;
    const value = tokens / (inThousands ? 1000 : 1_000_000);
    const rounded = value < 9.95 ? value.toFixed(1).replace(/\.0$/, "") : String(Math.round(value));
    return rounded + (inThousands ? "k" : "M");
}
