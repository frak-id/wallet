import { useTranslation } from "react-i18next";

type UploadDropZoneContentProps = { disabled?: boolean };

export function UploadDropZoneContent({
    disabled,
}: UploadDropZoneContentProps) {
    const { t } = useTranslation();
    return (
        <s-stack alignItems="center" gap="small-200">
            <s-button disabled={disabled || undefined}>
                {t("appearance.upload.addFiles")}
            </s-button>
            <s-text color="subdued">
                {t("appearance.upload.acceptedFormats")}
            </s-text>
        </s-stack>
    );
}
