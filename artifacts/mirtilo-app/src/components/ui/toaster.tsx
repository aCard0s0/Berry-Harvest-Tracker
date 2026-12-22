import { CircleAlert, CircleCheck } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "@/components/ui/toast"

export function Toaster() {
  const { toasts } = useToast()

  return (
    <ToastProvider>
      {toasts.map(function ({ id, title, description, action, ...props }) {
        return (
          <Toast key={id} {...props}>
            <span
              aria-hidden
              className={`anim-pop shrink-0 flex items-center justify-center w-9 h-9 rounded-full ${
                props.variant === "destructive" ? "bg-white/20" : "bg-success/15 text-success"
              }`}
            >
              {props.variant === "destructive" ? <CircleAlert className="w-5 h-5" /> : <CircleCheck className="w-5 h-5" />}
            </span>
            <div className="grid gap-0.5 flex-1 min-w-0 !ml-3">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && (
                <ToastDescription>{description}</ToastDescription>
              )}
            </div>
            {action}
            <ToastClose />
          </Toast>
        )
      })}
      <ToastViewport />
    </ToastProvider>
  )
}
