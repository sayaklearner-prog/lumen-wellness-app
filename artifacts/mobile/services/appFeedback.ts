export type FeedbackTone = "success" | "info" | "warn" | "error";

export interface FeedbackButton {
  text?: string;
  style?: "default" | "cancel" | "destructive";
  onPress?: () => void;
}

export interface ToastPayload {
  id: number;
  title: string;
  message?: string;
  tone: FeedbackTone;
  durationMs: number;
}

export interface DialogPayload {
  id: number;
  title: string;
  message?: string;
  buttons: FeedbackButton[];
}

type FeedbackSubscriber = (event: {
  toast?: ToastPayload;
  dialog?: DialogPayload;
}) => void;

const subscribers = new Set<FeedbackSubscriber>();
let nextId = 1;

function inferTone(title: string, message?: string): FeedbackTone {
  const combined = `${title} ${message || ""}`.toLowerCase();
  if (
    combined.includes("error") ||
    combined.includes("failed") ||
    combined.includes("invalid") ||
    combined.includes("missing") ||
    combined.includes("required")
  ) {
    return combined.includes("error") || combined.includes("failed") ? "error" : "warn";
  }
  if (
    combined.includes("notice") ||
    combined.includes("permission") ||
    combined.includes("empty")
  ) {
    return "warn";
  }
  if (
    combined.includes("logged") ||
    combined.includes("saved") ||
    combined.includes("activated") ||
    combined.includes("active") ||
    combined.includes("success") ||
    combined.includes("synced") ||
    combined.includes("complete") ||
    combined.includes("calibrated") ||
    combined.includes("created")
  ) {
    return "success";
  }
  return "info";
}

function emitFeedback(event: { toast?: ToastPayload; dialog?: DialogPayload }): boolean {
  if (subscribers.size === 0) return false;
  subscribers.forEach((cb) => cb(event));
  return true;
}

export function subscribeFeedback(cb: FeedbackSubscriber): () => void {
  subscribers.add(cb);
  return () => {
    subscribers.delete(cb);
  };
}

export function showToast(
  titleOrOptions:
    | string
    | { title: string; message?: string; tone?: FeedbackTone; durationMs?: number },
  message?: string,
  tone?: FeedbackTone,
  durationMs = 3200
): void {
  const opts =
    typeof titleOrOptions === "string"
      ? {
          title: titleOrOptions,
          message,
          tone: tone || inferTone(titleOrOptions, message),
          durationMs,
        }
      : {
          title: titleOrOptions.title,
          message: titleOrOptions.message,
          tone: titleOrOptions.tone || inferTone(titleOrOptions.title, titleOrOptions.message),
          durationMs: titleOrOptions.durationMs ?? 3200,
        };

  emitFeedback({
    toast: {
      id: nextId++,
      ...opts,
    },
  });
}

export function showConfirm(options: {
  title: string;
  message?: string;
  confirmText?: string;
  cancelText?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel?: () => void;
}): void {
  emitFeedback({
    dialog: {
      id: nextId++,
      title: options.title,
      message: options.message,
      buttons: [
        {
          text: options.cancelText || "Cancel",
          style: "cancel",
          onPress: options.onCancel,
        },
        {
          text: options.confirmText || "Confirm",
          style: options.destructive ? "destructive" : "default",
          onPress: options.onConfirm,
        },
      ],
    },
  });
}

/**
 * Drop-in replacement for React Native's Alert.alert() that works cleanly on
 * Android Capacitor WebView, Web, iOS, and Native Android.
 */
export function showAlert(
  title: string,
  message?: string,
  buttons?: FeedbackButton[]
): void {
  const list = Array.isArray(buttons) ? buttons.filter(Boolean) : [];
  const hasActionCallback = list.some((b) => typeof b.onPress === "function");

  if (list.length >= 2 || hasActionCallback || (message && message.length > 130)) {
    emitFeedback({
      dialog: {
        id: nextId++,
        title,
        message,
        buttons:
          list.length > 0
            ? list
            : [{ text: "Done", style: "default" }],
      },
    });
    return;
  }

  showToast(title, message, inferTone(title, message));
}
