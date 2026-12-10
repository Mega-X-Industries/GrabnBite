export type UserFacingError = {
  title: string;
  message: string;
  actionLabel?: string;
};

type ErrorWithDetails = Error & {
  status?: number;
  response?: { status?: number; data?: unknown };
  data?: unknown;
};

function getServerValidationMessages(data: any): string[] {
  if (!data || typeof data !== "object" || !data.errors || typeof data.errors !== "object") {
    return [];
  }

  return Object.entries(data.errors).flatMap(([field, rawMessages]) => {
    const messages = Array.isArray(rawMessages) ? rawMessages : [rawMessages];
    return messages
      .filter((message): message is string => typeof message === "string" && message.trim().length > 0)
      .map((message) => {
        const readableField = field
          .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
          .replace(/[._]/g, " ")
          .replace(/^\\w/, (character) => character.toUpperCase());
        return readableField && readableField !== "$"
          ? `${readableField}: ${message.trim()}`
          : message.trim();
      });
  });
}

function getSafeServerMessage(error: ErrorWithDetails): string | null {
  const data = error.data ?? error.response?.data;
  if (typeof data === "string" && data.trim()) return data.trim();

  const validationMessages = getServerValidationMessages(data);
  if (validationMessages.length) return validationMessages.join("\\n");

  if (data && typeof data === "object") {
    const responseData = data as Record<string, unknown>;
    const detail = typeof responseData.detail === "string" ? responseData.detail.trim() : "";
    const message = typeof responseData.message === "string" ? responseData.message.trim() : "";
    const title = typeof responseData.title === "string" ? responseData.title.trim() : "";
    // ProblemDetails.detail is intended for clients. Prefer it to the generic title.
    const candidate = detail || message || title;
    if (candidate && !candidate.toLowerCase().includes("exception")) return candidate;
  }

  return null;
}

export function getUserFacingError(error: unknown, fallback: UserFacingError): UserFacingError {
  const candidate = error as ErrorWithDetails | null;
  const status = candidate?.status ?? candidate?.response?.status;
  const technicalMessage = candidate?.message?.toLowerCase() ?? "";

  if (
    technicalMessage.includes("network request failed") ||
    technicalMessage.includes("failed to fetch") ||
    technicalMessage.includes("networkerror") ||
    technicalMessage.includes("timeout")
  ) {
    return {
      title: "Connection problem",
      message: "We couldn't connect to GrabnBite. Please check your internet connection and try again.",
      actionLabel: "Try again",
    };
  }
  if (status === 401) return { title: "Please sign in again", message: "Your session may have expired. Please sign in again to continue." };
  if (status === 403) return { title: "You can't complete this action", message: "Your account doesn't currently have permission to do this. If you think this is a mistake, please contact GrabnBite support." };
  if (status === 404) return { title: "We couldn't find that", message: "The information you requested is no longer available. Please refresh the screen and try again.", actionLabel: "Try again" };

  if (status === 400 || status === 409 || status === 422) {
    const serverMessage = candidate ? getSafeServerMessage(candidate) : null;
    if (serverMessage) {
      return {
        title: status === 409 ? "This application has changed" : "Please check your application details",
        message: serverMessage,
      };
    }
    return {
      title: status === 409 ? "This application has changed" : "We couldn't save your application",
      message: fallback.message,
    };
  }

  if (status === 408 || status === 429 || (status !== undefined && status >= 500)) {
    return {
      title: "GrabnBite is having trouble",
      message: "We couldn't complete your request right now. The problem is on our side. Please wait a moment and try again.",
      actionLabel: "Try again",
    };
  }

  return fallback;
}

/** Log only safe metadata; never dump request bodies, response payloads, or credentials. */
export function logAppError(context: string, error: unknown): void {
  const candidate = error as { name?: unknown; status?: unknown; response?: { status?: unknown } } | null;
  const name = typeof candidate?.name === "string" ? candidate.name : "UnknownError";
  const status = candidate?.status ?? candidate?.response?.status;
  console.error(`[GrabnBite] ${context}`, { name, status: typeof status === "number" ? status : undefined });
}
