import { Language } from './enums';

/** Arabic is the default; English only when the client explicitly asks. */
export function resolveLanguage(header?: string): Language {
  if (!header) return Language.AR;
  const first = header.split(',')[0]?.trim().toLowerCase() ?? '';
  return first.startsWith('en') ? Language.EN : Language.AR;
}
