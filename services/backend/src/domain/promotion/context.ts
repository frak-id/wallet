import { PromotionRepository } from "./repositories/PromotionRepository";

const promotionRepository = new PromotionRepository();

export namespace PromotionContext {
    export const repositories = {
        promotion: promotionRepository,
    };
}
