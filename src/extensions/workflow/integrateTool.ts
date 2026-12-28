import { defineTool } from "@earendil-works/pi-coding-agent";
import { Container } from "@earendil-works/pi-tui";
import { Type } from "typebox";
import type { Run } from "../../shared/git.ts";
import { INTEGRATE_WORK_TOOL } from "../../shared/work.ts";
import { isName, readText } from "./documents.ts";
import { listBranches } from "./integrate.ts";
import { productionBranch } from "./release.ts";
import { branchOf, readRepository } from "./worktree.ts";

// Integrating when the user asks for it in the conversation. The tool only says what was asked:
// qode asks and runs git itself, once the turn ends (`finish.ts`, `release.ts`).

export type Integration = { kind: "works"; names: string[]; into?: string } | { kind: "release" };

export function integrateWorkTool({ run, integrate }: { run: Run; integrate: (integration: Integration) => void }) {
    return defineTool({
        name: INTEGRATE_WORK_TOOL,
        label: "Integrate work",
        description:
            "When the user asks to integrate the branches of tasks, or to pass dev to main: qode asks them " +
            "what it needs and runs git itself. Never merge those branches yourself.",
        promptSnippet: "Integrate the branch of a task, or pass dev to main, when the user asks",
        promptGuidelines: [
            `When the user asks to integrate the branch of a task or of a worktree, or to pass dev to main, use ` +
                `${INTEGRATE_WORK_TOOL}: do not run that merge with bash`,
        ],
        parameters: Type.Object({
            tasks: Type.Optional(
                Type.Array(Type.String({ description: "Name of a task document" }), {
                    description: "The tasks whose branches to integrate. Leave out for every one with a worktree",
                }),
            ),
            into: Type.Optional(Type.String({ description: "The branch the user named to integrate into. Leave out for dev" })),
            release: Type.Optional(Type.Boolean({ description: "True to pass dev to main instead: what goes to production" })),
        }),
        defaultActive: false,
        executionMode: "sequential",
        async execute(_id, { tasks, into, release }, _signal, _update, ctx) {
            if (!ctx.hasUI) {
                throw new Error("Integrating needs the user: there is no interface.");
            }
            const repository = await readRepository(run, ctx.cwd);
            if (!repository) {
                throw new Error("This folder is not a git repository.");
            }
            const branches = await listBranches(run, repository.root);
            let integration: Integration;
            if (release) {
                if (!productionBranch(branches)) {
                    throw new Error("Passing to production needs the branches dev and main.");
                }
                integration = { kind: "release" };
            } else {
                // Those with a document in the worktree of their branch.
                const available = repository.copies.flatMap(({ path, branch }) => {
                    const name = branch?.startsWith(branchOf("")) ? branch.slice(branchOf("").length) : undefined;
                    return isName(name) && readText(path, name) !== undefined ? [name] : [];
                });
                const names = tasks?.length ? tasks : available;
                const unknown = names.filter((name) => !available.includes(name));
                if (unknown.length > 0 || names.length === 0) {
                    throw new Error(
                        (unknown.length > 0 ? `No task with its own worktree is named ${unknown.join(", ")}. ` : "") +
                            (available.length > 0 ? `There are: ${available.join(", ")}.` : "No task has a worktree now."),
                    );
                }
                if (into !== undefined && !branches.includes(into)) {
                    throw new Error(`There is no branch ${into}. There are: ${branches.join(", ")}.`);
                }
                integration = { kind: "works", names, ...(into !== undefined && { into }) };
            }
            integrate(integration);
            return {
                content: [
                    {
                        type: "text" as const,
                        text: "qode asks the user and integrates when this turn ends: stop now. What happens is left in the conversation.",
                    },
                ],
                details: undefined,
                terminate: true,
            };
        },
        renderCall: () => new Container(),
        renderResult: () => new Container(),
    });
}
