import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataFileSession } from '../../../src/main/file/session'
import { registerRpc, type Handlers } from '../../../src/main/rpc/registry'

// A refusal ("That locker is already full.") and a fault in the app used to look the same
// in the log, and the person saw the fault's raw text.

type Answer = { ok: boolean; message?: string; value?: unknown }

const h = vi.hoisted(() => ({
  handle: undefined as unknown as (e: unknown, method: unknown, raw: unknown) => Promise<unknown>,
  lines: [] as { level: string; args: unknown[] }[]
}))

vi.mock('electron', () => ({
  ipcMain: {
    handle: (_channel: string, fn: typeof h.handle) => {
      h.handle = fn
    }
  }
}))
vi.mock('electron-log/main', () => {
  const add =
    (level: string) =>
    (...args: unknown[]) =>
      h.lines.push({ level, args })
  return { default: { info: add('info'), warn: add('warn'), error: add('error') } }
})

const NAME = 'SYNTHETIC-Jane O’Example'

function call(thrown: unknown): Promise<Answer> {
  const run = function lockerCountsHandler(): never {
    throw thrown
  }
  const handlers = { 'problems.list': { kind: 'read', run } } as unknown as Handlers
  const session = { read: (fn: (db: unknown) => unknown) => fn({}) } as unknown as DataFileSession
  registerRpc(() => session, handlers)
  return h.handle({}, 'problems.list', {}) as Promise<Answer>
}

const logged = (): string => JSON.stringify(h.lines)

beforeEach(() => {
  h.lines.length = 0
})

describe('errors from a data request', () => {
  it('a refusal shows its own message, and only its kind is logged', async () => {
    expect(await call(new Error(`${NAME} already has a locker.`))).toEqual({
      ok: false,
      message: `${NAME} already has a locker.`
    })
    expect(h.lines).toEqual([
      { level: 'info', args: ['rpc problems.list refused', { error: 'Error' }] }
    ])
  })

  it('an error code is logged with a refusal', async () => {
    await call(Object.assign(new Error('x'), { code: 'EACCES' }))
    expect(h.lines[0]?.args[1]).toEqual({ error: 'Error', code: 'EACCES' })
  })

  for (const Kind of [TypeError, RangeError, ReferenceError, SyntaxError])
    it(`a ${Kind.name} is logged with its stack, and the person sees a general message`, async () => {
      const r = await call(new Kind(`cannot read "${NAME}"\n    at ${NAME}`))
      expect(r.ok).toBe(false)
      expect(r.message).toMatch(/went wrong/)
      expect(r.message).not.toMatch(/cannot read/)
      expect(h.lines[0]?.level).toBe('error')
      expect(logged()).toContain(Kind.name)
      expect(logged()).toMatch(/registry\.test\.ts:\d+/)
      // JavaScript quotes the data in some of these messages, so the message stays out.
      expect(logged()).not.toContain('Jane')
    })

  it('the text JSON.parse quotes from a student record is not logged', async () => {
    let thrown: unknown
    try {
      JSON.parse(NAME)
    } catch (error) {
      thrown = error
    }
    expect(String(thrown)).toContain('SYNTHETIC')
    await call(thrown)
    expect(logged()).not.toContain('SYNTHETIC')
  })
})
