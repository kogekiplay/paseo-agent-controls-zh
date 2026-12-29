const RETAINED_ENGLISH = new Set(`
  acp ai android antigravity anthropic api bitbucket ci claude cli cmd codex cookie cpu ctrl enter esc forgejo
  gemini git gitea github gitlab html http https hub intel ios issue json liberapay localhost markdown mcp mr navigator
  npm openai paseo patreon paypal polar pr px qr rosetta shell ssh ssl tailnet tailscale tcp tls tokens ultra ultracode
  uri url vim vpn
`.trim().split(/\s+/));

export function interpolations(text: string): string[] {
  return (text.match(/\{\{[^{}]+\}\}/g) ?? []).sort();
}

export function hasMatchingInterpolations(hostText: string, overrideText: string): boolean {
  const hostTokens = interpolations(hostText);
  const overrideTokens = interpolations(overrideText);
  if (hostTokens.length !== overrideTokens.length) return false;
  for (let i = 0; i < hostTokens.length; i += 1) {
    if (hostTokens[i] !== overrideTokens[i]) return false;
  }
  return true;
}

export function englishWords(text: string): string[] {
  // Ignore placeholders, code, variables and product or protocol terms.
  const copy = text
    .replace(/\{\{[^{}]+\}\}|`[^`]*`|\$[A-Z_]+/g, "")
    .toLowerCase()
    .replace(/\b(?:app store|apple silicon|buy me a coffee|google play|ko-fi|open collective|owner\/slug|requestpermission|test plan|web notification api)\b|设计\s*token\b/g, "");
  return (copy.match(/[a-z]+/g) ?? []).filter((word) => !RETAINED_ENGLISH.has(word));
}

/**
 * Only apply a built-in zh-CN override when the host string still contains
 * untranslated English words improved by the override and both strings carry
 * the exact same i18next interpolation placeholders.
 */
export function shouldApplyI18nOverride(hostText: string, overrideText: string): boolean {
  if (hostText === overrideText) return false;
  if (!hasMatchingInterpolations(hostText, overrideText)) return false;
  const hostWords = englishWords(hostText);
  if (hostWords.length === 0) return false;
  const remainingWords = new Set(englishWords(overrideText));
  return hostWords.some((word) => !remainingWords.has(word));
}
