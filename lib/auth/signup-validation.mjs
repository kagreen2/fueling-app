// Keep this module dependency-free so the same rules can be used server-side.
// Frontend checks are UX/defense-in-depth, not protection against direct API calls.
export const SIGNUP_NAME_MIN_LENGTH = 2
export const SIGNUP_NAME_MAX_LENGTH = 100

const unsafeCharacters = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u
const allowedCharacters = /^[\p{L}\p{M}\p{Zs}'’ʼ.\-‐‑]+$/u
const urlOrEmail = /(?:[a-z][a-z\d+.-]*:\/\/|www\s*\.|@|[<>]|https?\s*:)/iu
const emojiCharacters = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3\ufe0f]/u
// Require whole labels, not initials, and allow customary dotted name prefixes.
const domainPattern = /(?:^|[^\p{L}\p{M}])([\p{L}\p{N}][\p{L}\p{M}\p{N}-]{1,}(?:\.[\p{L}]{2,})+)(?=$|[^\p{L}\p{M}])/giu
const namePrefixes = /^(?:st|ste|dr|mr|mrs|ms|prof|sr|sra)\./iu

export function validateSignupName(value) {
  const invalid = error => ({ valid: false, name: '', error })
  if (typeof value !== 'string') return invalid('Please enter your full name.')

  // Check BEFORE trimming/collapsing: tabs, line breaks and invisible/bidi
  // controls must not be silently converted into an acceptable name.
  if (unsafeCharacters.test(value)) {
    return invalid('Please remove invisible characters or line breaks from your name.')
  }

  const name = value.normalize('NFC').replace(/\p{Zs}+/gu, ' ').trim()
  const length = [...name].length
  if (length < SIGNUP_NAME_MIN_LENGTH) return invalid('Please enter a name with at least 2 characters.')
  if (length > SIGNUP_NAME_MAX_LENGTH) return invalid('Please keep your name to 100 characters or fewer.')

  const hasDomain = [...name.matchAll(domainPattern)].some(match =>
    !namePrefixes.test(match[1]) || match[1].split('.').length > 2
  )
  if (urlOrEmail.test(name) || hasDomain) {
    return invalid('Please enter your name, not a website, email address or promotional message.')
  }

  if (emojiCharacters.test(name) || !allowedCharacters.test(name) || /^\p{M}/u.test(name) || (name.match(/\p{L}/gu) || []).length < 2) {
    return invalid('Use letters, spaces, apostrophes, hyphens or periods in your name; no numbers, symbols or emoji.')
  }

  return { valid: true, name, error: '' }
}

export function validateSignupInput({ fullName, website = '' }) {
  if (typeof website !== 'string' || website.length > 0) {
    return { valid: false, name: '', error: 'Unable to submit this form. Please reload the page and try again.' }
  }
  return validateSignupName(fullName)
}
