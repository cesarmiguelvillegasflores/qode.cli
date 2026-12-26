import type { Api, Model } from "@earendil-works/pi-ai";
import { clampLevel, modelKey } from "../../shared/profiles.ts";
import type { Profile, Role } from "../../shared/profiles.ts";
import type { Level } from "../../shared/model.ts";

// The recommended profiles, made from the models of the account. Price is the only measure of how
// capable a model is that pi gives, so they are a starting point to edit.

export const KINDS = ["quality", "balanced", "saving"] as const;
export type Kind = (typeof KINDS)[number];

// The least an agent needs to work on a project.
const MIN_CONTEXT = 128_000;
// Dollars per million tokens of output: above it, not a model for an agent that works in a loop.
const MAX_PRICE = 100;

// An aggregator names its models "vendor/id".
const vendorOf = (id: string) => (id.includes("/") ? id.slice(0, id.indexOf("/")).replace(/^~/, "") : "");

// "claude-opus-5-6" and "claude-opus-4-8" are two versions of "claude-opus".
const familyOf = (id: string) => id.toLowerCase().replace(/-\d{8}/g, "").replace(/[-.]?\d+(\.\d+)*/g, "");

// Without the dates, which are long numbers.
const versionOf = (id: string) => (id.match(/\d+/g) ?? []).filter((n) => n.length < 6).map(Number);

function isNewer(a: string, b: string) {
    const [x, y] = [versionOf(a), versionOf(b)];
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
        const difference = (x[i] ?? -1) - (y[i] ?? -1);
        if (difference !== 0) {
            return difference > 0;
        }
    }
    // The same version: the name without a date.
    return a.length < b.length;
}

/**
 * The latest model of each family of the provider in use, from the cheapest to the most
 * expensive. Only that provider: it is the account the user chose to work with.
 */
export function candidates(models: readonly Model<Api>[], current: Pick<Model<Api>, "provider" | "id">) {
    const vendor = vendorOf(current.id);
    const latest = new Map<string, Model<Api>>();
    for (const model of models) {
        const { id, cost } = model;
        if (
            model.provider !== current.provider ||
            vendorOf(id) !== vendor ||
            // Aliases and variants of another model.
            id.startsWith("~") ||
            id.includes(":") ||
            !model.reasoning ||
            !(cost.output > 0 && cost.output <= MAX_PRICE) ||
            model.contextWindow < MIN_CONTEXT
        ) {
            continue;
        }
        const family = familyOf(id);
        const other = latest.get(family);
        if (!other || isNewer(id, other.id)) {
            latest.set(family, model);
        }
    }
    return [...latest.values()].sort((a, b) => a.cost.output - b.cost.output || a.id.localeCompare(b.id));
}

type Tier = "best" | "strong" | "mid" | "cheap";

const PLANS: Record<Kind, Record<Role, [Tier, Level]>> = {
    quality: {
        main: ["best", "high"],
        explorer: ["mid", "medium"],
        writer: ["strong", "high"],
        verifier: ["strong", "high"],
        review: ["strong", "high"],
    },
    balanced: {
        main: ["strong", "medium"],
        explorer: ["cheap", "low"],
        writer: ["mid", "medium"],
        verifier: ["mid", "medium"],
        review: ["mid", "medium"],
    },
    saving: {
        main: ["mid", "low"],
        explorer: ["cheap", "low"],
        writer: ["mid", "low"],
        verifier: ["cheap", "low"],
        review: ["cheap", "low"],
    },
};

/** A profile from `candidates()`, or undefined if there are not two to choose between. */
export function recommend(kind: Kind, sorted: readonly Model<Api>[]): Profile | undefined {
    const count = sorted.length;
    if (count < 2) {
        return undefined;
    }
    const at: Record<Tier, number> = {
        cheap: 0,
        mid: 1,
        strong: Math.max(1, count - 2),
        best: count - 1,
    };
    return Object.fromEntries(
        Object.entries(PLANS[kind]).map(([role, [tier, level]]) => {
            const model = sorted[at[tier]]!;
            return [role, { model: modelKey(model), thinking: clampLevel(model, level) }];
        }),
    );
}
