// Stub for the `server-only` package used in tests.
//
// `server-only` throws when imported outside a React Server Component bundle,
// which is exactly what a Vitest unit test is. The marker exists to prevent
// server code from leaking into the client bundle (a build-time concern); in
// tests it is safe to alias it to this no-op so server modules can be imported
// and unit-tested directly.
export {};
