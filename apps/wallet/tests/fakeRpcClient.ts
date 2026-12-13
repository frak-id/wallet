import { createClient, http } from "viem";
import { arbitrumSepolia } from "viem/chains";

/** A viem client that batches reads like the app's, answered by `reply` per JSON-RPC id (and request). */
export function createFakeRpcClient(
    reply: (id: number, request: { params?: unknown[] }) => Response
) {
    return createClient({
        chain: arbitrumSepolia,
        batch: { multicall: true },
        transport: http("http://rpc.test", {
            retryCount: 0,
            fetchFn: async (_url, init) => {
                const request = JSON.parse(String(init?.body));
                return reply(request.id, request);
            },
        }),
    });
}
