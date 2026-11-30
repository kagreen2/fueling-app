export const SIGNUP_NAME_MIN_LENGTH: 2
export const SIGNUP_NAME_MAX_LENGTH: 100

export type SignupNameValidation =
  | { valid: true; name: string; error: '' }
  | { valid: false; name: ''; error: string }

export function validateSignupName(value: unknown): SignupNameValidation
export function validateSignupInput(input: { fullName: unknown; website?: unknown }): SignupNameValidation
