import { t } from "@backend-utils";

/** Response of a mutation that creates or touches one record. */
export const IdSchema = t.Object({ id: t.String() });
