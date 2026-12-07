// @vitest-environment node
// core/packages/core/tests/int/keepFieldErrors.int.spec.ts — the field a validation error names survives in the REST
// answer even when the engine's `instanceof` formatting does not recognise the error.
import config from '../fixtures/app/src/payload.config.js'
import { ValidationError } from 'payload'
import { describe, expect, it } from 'vitest'

import { keepFieldErrors } from '../../src/hooks/keepFieldErrors.js'

type Args = Parameters<typeof keepFieldErrors>[0]
const run = (error: unknown, result: unknown) => keepFieldErrors({ context: {}, error, req: {}, result } as unknown as Args)

/** A validation error as another copy of the engine's classes throws it: the same data, a class this copy does not know. */
const foreign = (message: string, errors: unknown) => Object.assign(new Error(message), { data: { collection: 'users', errors }, isPublic: true, status: 400 })

const SUMMARY = 'The following field is invalid: currentPassword'
const FIELD = { message: 'The current password is not correct.', path: 'currentPassword' }

describe('keepFieldErrors', () => {
  it('restores the fields when the engine answered with the summary alone', () => {
    const answer = run(foreign(SUMMARY, [FIELD]), { errors: [{ message: SUMMARY }] })
    expect(answer).toEqual({ response: { errors: [{ data: { collection: 'users', errors: [FIELD] }, message: SUMMARY, name: 'ValidationError' }] } })
  })

  it('leaves alone an answer that already names its fields', () => {
    const error = new ValidationError({ collection: 'users', errors: [FIELD] })
    expect(run(error, { errors: [{ data: error.data, message: error.message, name: error.name }] })).toBeUndefined()
  })

  it('never brings back what the engine chose to hide', () => {
    expect(run(foreign(SUMMARY, [FIELD]), { errors: [{ message: 'Something went wrong.' }] })).toBeUndefined()
  })

  it('does nothing for an error without fields, with malformed fields, or with no REST answer', () => {
    expect(run(Object.assign(new Error('Forbidden'), { status: 403 }), { errors: [{ message: 'Forbidden' }] })).toBeUndefined()
    expect(run(foreign(SUMMARY, []), { errors: [{ message: SUMMARY }] })).toBeUndefined()
    expect(run(foreign(SUMMARY, [{ message: 7, path: 'x' }]), { errors: [{ message: SUMMARY }] })).toBeUndefined()
    expect(run(foreign(SUMMARY, 'nope'), { errors: [{ message: SUMMARY }] })).toBeUndefined()
    expect(run(foreign(SUMMARY, [FIELD]), undefined)).toBeUndefined()
  })

  it('is registered for every route of the built config', async () => {
    const built = await config
    expect(built.hooks?.afterError?.map((hook) => hook.name)).toContain('keepFieldErrors')
  })
})
