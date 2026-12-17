import { DnsCheckRepository } from "../../infrastructure/dns/DnsCheckRepository";
import { MerchantAdminRepository } from "./repositories/MerchantAdminRepository";
import { MerchantOwnershipTransferRepository } from "./repositories/MerchantOwnershipTransferRepository";
import { MerchantRepository } from "./repositories/MerchantRepository";
import { SdkActivityRepository } from "./repositories/SdkActivityRepository";
import { MerchantAuthorizationService } from "./services/MerchantAuthorizationService";
import { MerchantRegistrationService } from "./services/MerchantRegistrationService";
import { MerchantResolveService } from "./services/MerchantResolveService";
import { OwnershipTransferService } from "./services/OwnershipTransferService";
import { SdkActivityService } from "./services/SdkActivityService";

const dnsCheckRepository = new DnsCheckRepository();
const merchantRepository = new MerchantRepository();
const merchantAdminRepository = new MerchantAdminRepository();
const merchantOwnershipTransferRepository =
    new MerchantOwnershipTransferRepository();
const sdkActivityRepository = new SdkActivityRepository();

const merchantAuthorizationService = new MerchantAuthorizationService(
    merchantRepository,
    merchantAdminRepository
);
const merchantRegistrationService = new MerchantRegistrationService(
    merchantRepository,
    dnsCheckRepository
);
const ownershipTransferService = new OwnershipTransferService(
    merchantRepository,
    merchantOwnershipTransferRepository
);
const merchantResolveService = new MerchantResolveService(merchantRepository);
const sdkActivityService = new SdkActivityService(sdkActivityRepository);

export namespace MerchantContext {
    export const repositories = {
        merchant: merchantRepository,
        merchantAdmin: merchantAdminRepository,
        merchantOwnershipTransfer: merchantOwnershipTransferRepository,
        dnsCheck: dnsCheckRepository,
        sdkActivity: sdkActivityRepository,
    };

    export const services = {
        authorization: merchantAuthorizationService,
        registration: merchantRegistrationService,
        ownershipTransfer: ownershipTransferService,
        resolve: merchantResolveService,
        sdkActivity: sdkActivityService,
    };
}
