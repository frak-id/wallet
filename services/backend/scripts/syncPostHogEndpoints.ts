import { parseArgs } from "node:util";
import {
    POSTHOG_API_HOST,
    POSTHOG_PROJECTS,
} from "../../../packages/dev-tooling/src/posthog";
import {
    type PostHogEndpointDefinition,
    type PostHogEndpointVariable,
    postHogEndpointDefinitions,
} from "../src/infrastructure/integrations/posthog/endpoints/definitions";
import {
    changedFields,
    type HogQLQueryPayload,
    type RemoteEndpoint,
    type WantedEndpoint,
} from "./postHogEndpointDiff";

const USAGE = `Usage: POSTHOG_PERSONAL_API_KEY=phx_… bun scripts/syncPostHogEndpoints.ts --project <id> [--host ${POSTHOG_API_HOST}] [--apply]
Upserts the SQL variables and endpoints of src/infrastructure/integrations/posthog/endpoints/definitions.ts
into one PostHog project (prod ${POSTHOG_PROJECTS.production.id}, dev ${POSTHOG_PROJECTS.dev.id}). Dry-run unless --apply.
Key scopes: insight_variable:read/write, endpoint:read/write.`;

type RemoteVariable = {
    id: string;
    name: string;
    code_name: string | null;
    type: string;
};

const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
        project: { type: "string" },
        host: { type: "string", default: POSTHOG_API_HOST },
        apply: { type: "boolean", default: false },
    },
});
const apiKey = process.env.POSTHOG_PERSONAL_API_KEY;
if (!values.project || !apiKey) {
    console.error(USAGE);
    process.exit(1);
}
const apply = values.apply;
const projectBase = `${values.host.replace(/\/+$/, "")}/api/projects/${values.project}`;

async function request<T>(
    method: "GET" | "POST" | "PATCH",
    url: string,
    body?: unknown
): Promise<{ status: number; data: T }> {
    const response = await fetch(url, {
        method,
        headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok && response.status !== 404) {
        throw new Error(
            `${method} ${url} → ${response.status}: ${await response.text()}`
        );
    }
    return {
        status: response.status,
        data: (await response.json().catch(() => null)) as T,
    };
}

type RemoteVariablePage = { results: RemoteVariable[]; next: string | null };

async function listVariables(): Promise<RemoteVariable[]> {
    const variables: RemoteVariable[] = [];
    let next: string | null = `${projectBase}/insight_variables/`;
    while (next) {
        const page: RemoteVariablePage = (
            await request<RemoteVariablePage>("GET", next)
        ).data;
        variables.push(...page.results);
        next = page.next;
    }
    return variables;
}

function uniqueVariables(
    definitions: readonly PostHogEndpointDefinition[]
): PostHogEndpointVariable[] {
    const byCodeName = new Map<string, PostHogEndpointVariable>();
    for (const variable of definitions.flatMap((d) => d.variables)) {
        const known = byCodeName.get(variable.codeName);
        if (known && known.type !== variable.type) {
            throw new Error(
                `Variable ${variable.codeName} is declared as ${known.type} and ${variable.type}`
            );
        }
        byCodeName.set(variable.codeName, variable);
    }
    return [...byCodeName.values()];
}

/** Returns the variable id per code name; `<new:…>` placeholders in dry-run. */
async function syncVariables(
    wanted: PostHogEndpointVariable[]
): Promise<Map<string, string>> {
    const remote = await listVariables();
    const ids = new Map<string, string>();
    for (const variable of wanted) {
        const existing = remote.find((r) => r.code_name === variable.codeName);
        if (!existing) {
            console.log(
                `variable ${variable.codeName}: create (${variable.type})`
            );
            if (!apply) {
                ids.set(variable.codeName, `<new:${variable.codeName}>`);
                continue;
            }
            const { data } = await request<RemoteVariable>(
                "POST",
                `${projectBase}/insight_variables/`,
                {
                    name: variable.codeName,
                    type: variable.type,
                    default_value: variable.defaultValue,
                }
            );
            if (data.code_name !== variable.codeName) {
                throw new Error(
                    `Variable ${variable.codeName} was created with code_name ${data.code_name}`
                );
            }
            ids.set(variable.codeName, data.id);
            continue;
        }
        ids.set(variable.codeName, existing.id);
        if (existing.type === variable.type) {
            console.log(`variable ${variable.codeName}: up to date`);
            continue;
        }
        console.log(
            `variable ${variable.codeName}: type ${existing.type} → ${variable.type}`
        );
        if (apply) {
            await request(
                "PATCH",
                `${projectBase}/insight_variables/${existing.id}/`,
                { type: variable.type }
            );
        }
    }
    return ids;
}

function queryPayload(
    definition: PostHogEndpointDefinition,
    variableIds: Map<string, string>
): HogQLQueryPayload {
    const variables: HogQLQueryPayload["variables"] = {};
    for (const variable of definition.variables) {
        const variableId = variableIds.get(variable.codeName);
        if (!variableId) throw new Error(`No id for ${variable.codeName}`);
        variables[variableId] = {
            variableId,
            code_name: variable.codeName,
            value: variable.defaultValue,
        };
    }
    return { kind: "HogQLQuery", query: definition.query, variables };
}

async function syncEndpoint(
    definition: PostHogEndpointDefinition,
    variableIds: Map<string, string>
): Promise<void> {
    const wanted: WantedEndpoint = {
        name: definition.name,
        description: definition.description,
        query: queryPayload(definition, variableIds),
        data_freshness_seconds: definition.dataFreshnessSeconds,
        is_active: true,
        is_materialized: definition.isMaterialized,
    };
    const url = `${projectBase}/endpoints/${definition.name}/`;
    const { status, data } = await request<RemoteEndpoint>("GET", url);
    if (status === 404) {
        console.log(`endpoint ${definition.name}: create`);
        if (apply) {
            await request("POST", `${projectBase}/endpoints/`, wanted);
        }
        return;
    }
    const changed = changedFields(data, wanted);
    if (changed.length === 0) {
        console.log(`endpoint ${definition.name}: up to date`);
        return;
    }
    console.log(`endpoint ${definition.name}: update ${changed.join(", ")}`);
    if (apply) {
        const patch = Object.fromEntries(
            changed.map((field) => [field, wanted[field]])
        );
        await request("PATCH", url, patch);
    }
}

console.log(
    `${apply ? "Applying" : "Dry run (pass --apply to write)"} on ${projectBase}`
);
const variableIds = await syncVariables(
    uniqueVariables(postHogEndpointDefinitions)
);
for (const definition of postHogEndpointDefinitions) {
    await syncEndpoint(definition, variableIds);
}
