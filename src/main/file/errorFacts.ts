import { SaveFailedError } from './atomicSave'
import { errorCode } from './fsPort'

// What may be logged about an error (SPEC.md 8.1). Never its message: refusals name
// students ("Jo Citizen already has a locker."), and JavaScript quotes the data it was
// reading in some of its own messages.

export type LogDetail = Record<string, string | number | boolean>

/** Codes the system or Node gives (ENOSPC, ERR_WORKER_OUT_OF_MEMORY), and nothing else. */
const SYSTEM_CODE = /^(E[A-Z]{2,20}|ERR_[A-Z_]{2,60})$/

/** The kind of error, its system code, and the step of a save it stopped. */
export function errorFacts(error: unknown): LogDetail {
  const code = errorCode(error)
  return {
    error:
      error instanceof Error && /^[A-Za-z]{1,40}$/.test(error.name) ? error.name : typeof error,
    ...(code !== undefined && SYSTEM_CODE.test(code) ? { code } : {}),
    ...(error instanceof SaveFailedError ? { step: error.step } : {})
  }
}

/** A fault in the app itself, not a refusal written for the person using it. */
export function isAppFault(error: unknown): error is Error {
  return (
    error instanceof TypeError ||
    error instanceof RangeError ||
    error instanceof ReferenceError ||
    error instanceof SyntaxError
  )
}

/** Where an error happened: the lines of its stack, without its message. */
export function stackOnly(error: Error): string {
  return (error.stack ?? '')
    .replace(error.message, '')
    .split('\n')
    .filter((line) => /^\s+at /.test(line))
    .join('\n')
}

/** Why a save failed, in plain words, naming a full disk or missing permission. */
export function saveFailedMessage(error: SaveFailedError): string {
  if (error.code === 'ENOSPC' || error.code === 'EDQUOT')
    return 'Disk full: the new version could not be written. Free up some space where the school’s file is kept.'
  // At the last step these codes mean another program is holding the file, and the
  // message already says so.
  if (
    error.code === 'EROFS' ||
    (error.step !== 'rename' && /^(EACCES|EPERM)$/.test(error.code ?? ''))
  )
    return `No permission: ${error.step === 'write' ? 'the new version could not be written' : 'the file could not be read before saving'}. Ask your IT team to check that you can change files in the school’s folder.`
  return error.message
}
