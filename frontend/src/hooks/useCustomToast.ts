import { useLocalization } from "@fluent/react"
import { toast } from "sonner"

const useCustomToast = () => {
  const { l10n } = useLocalization()
  const showSuccessToast = (description: string) => {
    toast.success(l10n.getString("ui-success"), {
      description,
    })
  }

  const showErrorToast = (description?: string) => {
    toast.error(l10n.getString("ui-error-toast"), {
      description: description ?? l10n.getString("ui-unknown-error"),
    })
  }

  return { showSuccessToast, showErrorToast }
}

export default useCustomToast
