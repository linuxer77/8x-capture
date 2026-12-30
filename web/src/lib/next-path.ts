export const AFTER_SIGN_IN = "/account";

/** Only a path on this site. The API applies the same rule for GitHub. */
export function safeNext(value: string | string[] | undefined): string {
  if (typeof value !== "string" || !/^\/(?!\/)[\x21-\x5b\x5d-\x7e]*$/.test(value)) {
    return AFTER_SIGN_IN;
  }
  return value.length <= 512 ? value : AFTER_SIGN_IN;
}

export function withNext(path: string, next: string): string {
  return next === AFTER_SIGN_IN ? path : `${path}?next=${encodeURIComponent(next)}`;
}
