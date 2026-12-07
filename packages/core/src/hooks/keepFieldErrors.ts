import type { Config } from 'payload'

type AfterErrorHook = NonNullable<NonNullable<Config['hooks']>['afterError']>[number]
type FieldError = { message: string; path: string }

const isFieldError = (value: unknown): value is FieldError =>
  typeof value === 'object' && value !== null && typeof (value as FieldError).message === 'string' && typeof (value as FieldError).path === 'string'

/**
 * Keeps the field a validation error names in the REST answer. The engine formats an error by `instanceof` against its
 * own classes, and a production build can hand the route and the code that threw their own copies of them (the engine
 * instance is created once, by whichever part of the app is asked first, and shared). The check then fails and the
 * answer is left with the summary alone («The following field is invalid: email»), so a form cannot say which field to
 * correct. This reads the fields from the error itself, whatever class it is, and answers in the engine's own shape.
 *
 * It only ever restores what the engine was already going to say: an error the engine hides («Something went wrong.»)
 * no longer carries the error's own message and is left alone, and so is an answer that already names its fields.
 */
export const keepFieldErrors: AfterErrorHook = ({ error, result }) => {
  const first = result?.errors?.[0] as { data?: unknown; message?: unknown } | undefined
  if (!first || first.data !== undefined || first.message !== error.message) return
  const data = (error as { data?: { errors?: unknown } }).data
  if (!data || !Array.isArray(data.errors) || data.errors.length === 0 || !data.errors.every(isFieldError)) return
  return { response: { errors: [{ data, message: error.message, name: 'ValidationError' }] } }
}
