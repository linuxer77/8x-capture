const tints = ["tint-blue", "tint-violet", "tint-magenta", "tint-coral"] as const;

/** The same name always gets the same colour. */
export function tintOf(name: string) {
  let sum = 0;
  for (const letter of name) sum = (sum * 15 + letter.codePointAt(0)!) % 6007;
  return tints[sum % tints.length];
}
