import type { PromotionMerchantOption } from "@frak-labs/backend-elysia/orchestration/schemas";
import { Badge } from "@frak-labs/design-system/components/Badge";
import { Input } from "@frak-labs/design-system/components/Input";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { brandList } from "../internal.css";
import { CheckboxRow } from "./ui";

/** A searchable multi-select over the brands a promotion can boost. */
export function BrandPicker({
    brands,
    selected,
    onChange,
}: {
    brands: PromotionMerchantOption[];
    selected: string[];
    onChange: (merchantIds: string[]) => void;
}) {
    const { t } = useTranslation();
    const [search, setSearch] = useState("");
    const countId = useId();
    const needle = search.trim().toLowerCase();
    const visible = brands.filter(
        ({ name, domain }) =>
            name.toLowerCase().includes(needle) ||
            domain.toLowerCase().includes(needle)
    );

    return (
        <Stack space="s">
            <Input
                label={t("internal.promotions.form.brandSearch")}
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
            />
            <Text id={countId} variant="caption" color="secondary">
                {t("internal.promotions.form.brandsSelected", {
                    count: selected.length,
                })}
            </Text>
            <Stack space="none" role="group" aria-labelledby={countId}>
                <div className={brandList}>
                    {visible.length === 0 && (
                        <Text variant="bodySmall" color="secondary">
                            {t("internal.promotions.form.brandsEmpty")}
                        </Text>
                    )}
                    {visible.map((brand) => (
                        <CheckboxRow
                            key={brand.id}
                            label={brand.name}
                            detail={brand.domain}
                            checked={selected.includes(brand.id)}
                            onChange={(checked) =>
                                onChange(
                                    checked
                                        ? [...selected, brand.id]
                                        : selected.filter(
                                              (id) => id !== brand.id
                                          )
                                )
                            }
                        >
                            {brand.explorer && (
                                <Badge size="small" variant="info">
                                    {t("internal.promotions.form.explorer")}
                                </Badge>
                            )}
                        </CheckboxRow>
                    ))}
                </div>
            </Stack>
        </Stack>
    );
}
