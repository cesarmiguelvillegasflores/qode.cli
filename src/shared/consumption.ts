import type { SessionEntry } from "@earendil-works/pi-coding-agent";

interface Usage {
    input?: number;
    output?: number;
    cacheRead?: number;
    cacheWrite?: number;
    cost?: { total?: number };
}

export interface SessionConsumption {
    cost: number;
    // Tokens sent, including those the provider read from or saved in its cache.
    entry: number;
    output: number;
}

function usageOf(entry: SessionEntry): Usage | undefined {
    switch (entry.type) {
        case "usage":
        case "compaction":
        case "branch_summary":
            return entry.usage;
        case "message":
            return (entry.message as { usage?: Usage }).usage;
        default:
            return undefined;
    }
}

/**
 * Adds up what was spent in the whole session, also on abandoned branches, as pi does: the
 * model's replies, tool results that made their own calls, the summaries on compacting or
 * switching branches and the usage entries other extensions add.
 */
export function sessionConsumption(entries: readonly SessionEntry[]): SessionConsumption {
    const total = { cost: 0, entry: 0, output: 0 };
    for (const entry of entries) {
        const usage = usageOf(entry);
        total.cost += usage?.cost?.total ?? 0;
        total.entry += (usage?.input ?? 0) + (usage?.cacheRead ?? 0) + (usage?.cacheWrite ?? 0);
        total.output += usage?.output ?? 0;
    }
    return total;
}
