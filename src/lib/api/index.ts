/**
 * Barrel for the API response helpers.
 *
 * Route handlers use `ok`, `fail` and `handleRouteError`; client components
 * can type their fetch against the `ApiResponse<T>` union.
 */
export {
  errorPayload,
  failure,
  fail,
  handleRouteError,
  ok,
} from "./response";
export type { ApiErrorBody, ApiFailure, ApiResponse, ApiSuccess } from "./response";
