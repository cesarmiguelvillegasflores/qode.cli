import type { Api, Model } from "@earendil-works/pi-ai";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import { realModel } from "../../shared/model.ts";
import type { Level } from "../../shared/model.ts";
import {
    KINDS,
    PROFILE_EVENT,
    PROFILE_ENTRY,
    ROLES,
    candidates,
    clampLevel,
    effectiveProfile,
    findModel,
    levelsOf,
    modelKey,
    projectOf,
    readProfiles,
    saveProfiles,
} from "../../shared/profiles.ts";
import type { Choice, Kind, Profile, ProfileNotice, Role, Saved } from "../../shared/profiles.ts";
import { settingsPath } from "../../shared/settings.ts";
import { escapeLine } from "../../shared/text.ts";
import { pick } from "./pick.ts";
import type { Option } from "./pick.ts";
import { nameOf, recommend } from "./recommend.ts";
import { texts } from "./texts.ts";

const COMMAND = "qode:profiles";
// The arguments with which the user chooses the model when starting qode.
const CHOOSING = ["--model", "--models", "--provider", "--thinking"];

type Action = `role:${Role}` | `kind:${Kind}` | "default" | "forget" | "pin" | "unpin" | "reset";

// Which model each role uses, with /qode:profiles. The main agent's is set here; the subagents
// read theirs when they are sent.
export function profiles(pi: ExtensionAPI) {
    const path = settingsPath();

    async function current(ctx: ExtensionContext) {
        const project = await projectOf((command, args, options) => pi.exec(command, args, options), ctx.cwd);
        const saved = readProfiles(path);
        return { project, saved, ...effectiveProfile(ctx.sessionManager.getBranch(), saved, project) };
    }

    async function applyMain(ctx: ExtensionContext, choice: Choice | undefined) {
        if (choice?.model) {
            const model =
                findModel(ctx.modelRegistry, choice.model) ??
                (choice.fallback ? findModel(ctx.modelRegistry, choice.fallback) : undefined);
            if (!model || modelKey(model) !== choice.model) {
                const instead = model ? modelKey(model) : (ctx.model?.id ?? "");
                ctx.ui.notify(
                    texts().missing(texts().roles.main, escapeLine(choice.model), escapeLine(instead)),
                    "warning",
                );
            }
            if (model && (!ctx.model || modelKey(ctx.model) !== modelKey(model))) {
                await pi.setModel(model);
            }
        }
        if (choice?.thinking) {
            pi.setThinkingLevel(choice.thinking);
        }
    }

    async function announce(ctx: ExtensionContext) {
        const { profile, source } = await current(ctx);
        const name = nameOf(profile, ctx.modelRegistry.getAvailable());
        pi.events.emit(PROFILE_EVENT, { name, source } satisfies ProfileNotice);
    }

    // The profile of this conversation from now on.
    function use(profile: Profile) {
        pi.appendEntry(PROFILE_ENTRY, profile);
    }

    // What the table shows of the main agent, which may have changed with /model.
    function shown(ctx: ExtensionContext, profile: Profile): Profile {
        const model = realModel(ctx);
        return profile.main?.model && model
            ? { ...profile, main: { ...profile.main, model: modelKey(model), thinking: pi.getThinkingLevel() } }
            : profile;
    }

    // "claude-opus-5-6", with its provider only if it is not the main one's.
    function short(ctx: ExtensionContext, key: string) {
        const own = `${ctx.model?.provider}/`;
        return escapeLine(key.startsWith(own) ? key.slice(own.length) : key);
    }

    // What a role does without a model of its own.
    function inherited(ctx: ExtensionContext, role: Role) {
        if (role !== "guard") {
            return texts().sameAsMain;
        }
        const model = candidates(ctx.modelRegistry.getAvailable(), ctx.model!)[0] ?? ctx.model!;
        return `${texts().automatic} (${escapeLine(model.id)})`;
    }

    function describe(ctx: ExtensionContext, role: Role, choice: Choice = {}) {
        const t = texts();
        const facts =
            role === "main"
                ? [escapeLine(ctx.model?.id ?? ""), pi.getThinkingLevel()]
                : [
                      choice.model
                          ? short(ctx, choice.model) +
                            (findModel(ctx.modelRegistry, choice.model) ? "" : ` (${t.unavailable})`)
                          : inherited(ctx, role),
                      choice.thinking,
                  ];
        if (choice.fallback) {
            facts.push(`${t.backupHint}: ${short(ctx, choice.fallback)}`);
        }
        return facts.filter(Boolean).join(" · ");
    }

    function mainItems(ctx: ExtensionContext, sorted: Model<Api>[], state: Awaited<ReturnType<typeof current>>) {
        const t = texts();
        const { profile, source, saved, project } = state;
        const heading = t.heading(t.from[source]);
        const items: Option<Action>[] = ROLES.map((role) => ({
            group: heading,
            title: t.roles[role],
            detail: describe(ctx, role, profile[role]),
            value: `role:${role}`,
        }));
        for (const kind of KINDS) {
            const recommended = recommend(kind, sorted);
            if (recommended) {
                const models = [...new Set(Object.values(recommended).map((choice) => short(ctx, choice.model!)))];
                items.push({
                    group: t.recommended(escapeLine(ctx.model?.provider ?? "")),
                    title: t.kinds[kind],
                    detail: models.join(" · "),
                    value: `kind:${kind}`,
                });
            }
        }
        const keep = (value: Action, title: string) => items.push({ group: t.keep, title, value });
        keep("default", t.saveDefault);
        keep("pin", t.pin);
        if (Object.hasOwn(saved.projects, project)) {
            keep("unpin", t.unpin);
        }
        if (saved.default) {
            keep("forget", t.forget);
        }
        keep("reset", t.reset);
        return items;
    }

    function save(ctx: ExtensionContext, saved: Saved, message: string) {
        try {
            saveProfiles(path, saved);
            ctx.ui.notify(message, "info");
        } catch (error) {
            const reason = error instanceof Error ? error.message : String(error);
            ctx.ui.notify(texts().unsaved(escapeLine(reason)), "warning");
        }
    }

    // Every model the account can use, with the main agent's provider first.
    function modelItems(ctx: ExtensionContext, none: string): Option<string>[] {
        const own = ctx.model?.provider;
        const models = [...ctx.modelRegistry.getAvailable()].sort(
            (a, b) =>
                Number(b.provider === own) - Number(a.provider === own) ||
                a.provider.localeCompare(b.provider) ||
                a.id.localeCompare(b.id),
        );
        return [
            { group: "", title: none, value: "" },
            ...models.map((model) => ({
                group: escapeLine(model.provider),
                title: escapeLine(model.id),
                detail: model.cost.output > 0 ? texts().price(String(model.cost.input), String(model.cost.output)) : "",
                value: modelKey(model),
            })),
        ];
    }

    async function chooseLevel(ctx: ExtensionContext, role: Role, choice: Choice) {
        const model = (choice.model ? findModel(ctx.modelRegistry, choice.model) : undefined) ?? ctx.model;
        if (!model) {
            return undefined;
        }
        const t = texts();
        const group = `${t.roles[role]} · ${t.thinking}`;
        const items: Option<string>[] = levelsOf(model).map((level) => ({ group, title: level, value: level }));
        if (role !== "main") {
            items.unshift({ group, title: role === "guard" ? t.automatic : t.sameAsMain, value: "" });
        }
        const selected = role === "main" ? pi.getThinkingLevel() : (choice.thinking ?? "");
        return pick(ctx, items, selected);
    }

    async function editRole(ctx: ExtensionContext, role: Role) {
        let selected = "model";
        for (;;) {
            const t = texts();
            const { profile } = await current(ctx);
            const choice: Choice = { ...shown(ctx, profile)[role] };
            const main = role === "main";
            const group = t.roles[role];
            const modelName = main
                ? escapeLine(ctx.model?.id ?? "")
                : choice.model
                  ? short(ctx, choice.model)
                  : inherited(ctx, role);
            const field = await pick(
                ctx,
                [
                    { group, title: t.model, detail: modelName, value: "model" },
                    {
                        group,
                        title: t.thinking,
                        detail: main
                            ? pi.getThinkingLevel()
                            : (choice.thinking ?? (role === "guard" ? t.automatic : t.sameAsMain)),
                        value: "thinking",
                    },
                    {
                        group,
                        title: t.backup,
                        detail: choice.fallback ? short(ctx, choice.fallback) : t.noBackup,
                        value: "fallback",
                    },
                ],
                selected,
            );
            if (!field) {
                return;
            }
            selected = field;

            if (field === "thinking") {
                const level = await chooseLevel(ctx, role, choice);
                if (level === undefined) {
                    continue;
                }
                if (level) {
                    choice.thinking = level as Level;
                } else {
                    delete choice.thinking;
                }
            } else {
                const key = field as "model" | "fallback";
                const none =
                    key === "fallback"
                        ? t.noBackup
                        : main
                          ? t.unchanged
                          : role === "guard"
                            ? t.automatic
                            : t.sameAsMain;
                const chosen = await pick(
                    ctx,
                    modelItems(ctx, none),
                    main && key === "model" && ctx.model ? modelKey(ctx.model) : (choice[key] ?? ""),
                );
                if (chosen === undefined) {
                    continue;
                }
                if (chosen) {
                    choice[key] = chosen;
                } else {
                    delete choice[key];
                }
                // A level the new model does not have becomes the nearest one.
                const model = key === "model" && chosen ? findModel(ctx.modelRegistry, chosen) : undefined;
                if (model && choice.thinking) {
                    choice.thinking = clampLevel(model, choice.thinking);
                }
            }

            const edited: Profile = { ...profile, [role]: choice };
            if (Object.keys(choice).length === 0) {
                delete edited[role];
            }
            use(edited);
            // Only what was changed: the main model may have been chosen with /model since.
            if (main && field !== "fallback") {
                await applyMain(ctx, choice);
            }
        }
    }

    async function open(ctx: ExtensionContext) {
        if (ctx.mode !== "tui") {
            ctx.ui.notify(texts().interactiveOnly, "warning");
            return;
        }
        if (!realModel(ctx)) {
            ctx.ui.notify(texts().noModel, "info");
            return;
        }
        let selected: Action = "role:main";
        for (;;) {
            // After each change.
            await announce(ctx);
            const state = await current(ctx);
            const sorted = candidates(ctx.modelRegistry.getAvailable(), ctx.model!);
            const action: Action | undefined = await pick(ctx, mainItems(ctx, sorted, state), selected);
            if (!action) {
                return;
            }
            selected = action;
            const { saved, project, profile } = state;
            if (action.startsWith("role:")) {
                await editRole(ctx, action.slice("role:".length) as Role);
            } else if (action.startsWith("kind:")) {
                const recommended = recommend(action.slice("kind:".length) as Kind, sorted);
                if (!recommended) {
                    ctx.ui.notify(texts().noData, "info");
                    continue;
                }
                use(recommended);
                await applyMain(ctx, recommended.main);
            } else if (action === "reset") {
                use({});
            } else if (action === "default") {
                save(ctx, { ...saved, default: shown(ctx, profile) }, texts().savedDefault);
            } else if (action === "pin") {
                const projects = { ...saved.projects, [project]: shown(ctx, profile) };
                save(ctx, { ...saved, projects }, texts().pinned);
            } else if (action === "unpin") {
                const projects = { ...saved.projects };
                delete projects[project];
                save(ctx, { ...saved, projects }, texts().unpinned);
            } else {
                save(ctx, { projects: saved.projects }, texts().forgotten);
            }
        }
    }

    // A new conversation starts with the profile's main model, unless one was asked for when
    // starting qode. One that is resumed keeps its own.
    pi.on("session_start", async ({ reason }, ctx) => {
        const isNew =
            (reason === "startup" || reason === "new") &&
            !ctx.sessionManager.getBranch().some((entry) => entry.type === "message");
        const asked = reason === "startup" && process.argv.some((arg) => CHOOSING.includes(arg));
        if (isNew && !asked) {
            await applyMain(ctx, (await current(ctx)).profile.main);
        }
        await announce(ctx);
    });
    // Another branch of the conversation may have its own.
    pi.on("session_tree", async (_e, ctx) => announce(ctx));

    // Once pi has given up retrying, the main agent moves to its backup model.
    pi.on("agent_settled", async ({ aborted }, ctx) => {
        const last = ctx.sessionManager
            .getBranch()
            .findLast((entry) => entry.type === "message" && entry.message.role === "assistant");
        const failed =
            !aborted && last?.type === "message" && last.message.role === "assistant" && last.message.stopReason === "error";
        if (!failed) {
            return;
        }
        const key = (await current(ctx)).profile.main?.fallback;
        const model = key ? findModel(ctx.modelRegistry, key) : undefined;
        if (model && (!ctx.model || modelKey(ctx.model) !== key) && (await pi.setModel(model))) {
            ctx.ui.notify(texts().switched(escapeLine(key!)), "warning");
        }
    });

    function register() {
        pi.registerCommand(COMMAND, {
            description: texts().command,
            handler: async (_args, ctx) => {
                try {
                    await open(ctx);
                } catch (error) {
                    ctx.ui.notify(escapeLine(error instanceof Error ? error.message : String(error)), "error");
                }
            },
        });
    }
    register();
    pi.events.on(LANGUAGE_EVENT, register);
}
