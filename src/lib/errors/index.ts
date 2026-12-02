/**
 * Barrel for the application error model.
 *
 * Import from `@/lib/errors` (or a specific module) — never reach into these
 * files from route handlers directly, so the error vocabulary stays stable.
 */
export { AppError, appErrors, getErrorCode, toAppError } from "./app-error";
export {
  DEFAULT_HTTP_STATUS,
  DEFAULT_MESSAGES,
  ERROR_CODES,
  type ErrorCode,
} from "./error-codes";
