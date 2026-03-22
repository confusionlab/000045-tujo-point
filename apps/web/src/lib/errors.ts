import { ConvexError } from "convex/values";

const UNCAUGHT_ERROR_PATTERN = /Uncaught Error:\s*([^\n]+)/;
const DEFAULT_ERROR_MESSAGE = "Action failed.";

export function getUserFacingErrorMessage(
  error: unknown,
  fallback = DEFAULT_ERROR_MESSAGE,
) {
  if (error instanceof ConvexError) {
    return normalizeErrorMessage(error.data, fallback);
  }

  if (error instanceof Error) {
    return normalizeErrorMessage(error.message, fallback);
  }

  if (typeof error === "string") {
    return normalizeErrorMessage(error, fallback);
  }

  return fallback;
}

function normalizeErrorMessage(rawMessage: unknown, fallback: string) {
  if (typeof rawMessage !== "string") {
    return fallback;
  }

  const trimmed = rawMessage.trim();
  if (!trimmed) {
    return fallback;
  }

  const uncaughtErrorMatch = trimmed.match(UNCAUGHT_ERROR_PATTERN);
  const firstLine = (uncaughtErrorMatch?.[1] ?? trimmed.split("\n")[0]).trim();

  if (/^[a-z0-9]+(?:_[a-z0-9]+)+$/i.test(firstLine)) {
    return firstLine.replaceAll("_", " ");
  }

  return firstLine;
}
