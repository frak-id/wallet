import { log } from "@backend-infrastructure";
import { LRUCache } from "lru-cache";
import type { SdkActivityRepository } from "../repositories/SdkActivityRepository";

const FAILED_WRITE_RETRY_MS = 60 * 1000;

export class SdkActivityService {
    private readonly recentlySeen = new LRUCache<string, true>({
        max: 10_000,
        ttl: 60 * 60 * 1000,
    });

    constructor(readonly repository: SdkActivityRepository) {}

    recordSeen(merchantId: string): void {
        if (this.recentlySeen.has(merchantId)) return;
        this.recentlySeen.set(merchantId, true);
        this.repository.recordSeen(merchantId, new Date()).catch((err) => {
            this.recentlySeen.set(merchantId, true, {
                ttl: FAILED_WRITE_RETRY_MS,
            });
            log.error({ err, merchantId }, "recording SDK activity failed");
        });
    }
}
