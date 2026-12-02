export type HogQLQueryPayload = {
    kind: "HogQLQuery";
    query: string;
    variables: Record<
        string,
        { variableId: string; code_name: string; value: unknown }
    >;
};

export type RemoteEndpoint = {
    name: string;
    description: string | null;
    query: Partial<HogQLQueryPayload> | null;
    data_freshness_seconds: number;
    is_active: boolean;
    is_materialized: boolean;
    materialization?: { enabled?: boolean } | null;
};

export type WantedEndpoint = {
    name: string;
    description: string;
    query: HogQLQueryPayload;
    data_freshness_seconds: number;
    is_active: boolean;
    is_materialized: boolean;
};

/** Fields of `wanted` that differ from `remote`, by their PATCH name. */
export function changedFields(
    remote: RemoteEndpoint,
    wanted: WantedEndpoint
): (keyof WantedEndpoint)[] {
    const changed: (keyof WantedEndpoint)[] = [];
    const remoteCodeNames = Object.values(remote.query?.variables ?? {})
        .map((v) => v.code_name)
        .sort();
    const wantedCodeNames = Object.values(wanted.query.variables)
        .map((v) => v.code_name)
        .sort();
    if (
        remote.query?.query !== wanted.query.query ||
        remoteCodeNames.join() !== wantedCodeNames.join()
    ) {
        changed.push("query");
    }
    for (const field of [
        "description",
        "data_freshness_seconds",
        "is_active",
    ] as const) {
        if (remote[field] !== wanted[field]) changed.push(field);
    }
    // `is_materialized` stays false until the first materialization run; `materialization.enabled` is the setting.
    const remoteMaterialized =
        remote.materialization?.enabled ?? remote.is_materialized;
    if (remoteMaterialized !== wanted.is_materialized) {
        changed.push("is_materialized");
    }
    return changed;
}
