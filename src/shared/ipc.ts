import { z } from 'zod'
import { REGISTRATION_EMAIL } from './registration'

// The one contract shared by main, preload and renderer. Every payload that
// crosses the bridge is validated with these schemas in the main process.

export { channels } from './channels'

export const AppInfoSchema = z.object({
  name: z.string(),
  version: z.string(),
  /** Short Git commit the build was made from, for example "ae0f6f8". */
  commit: z.string(),
  /** When the build was made (ISO 8601). */
  builtAt: z.string(),
  platform: z.enum(['darwin', 'win32', 'linux']),
  arch: z.string(),
  packaged: z.boolean(),
  /** True when the running app carries a Developer ID signature (macOS) or an Authenticode one (Windows). */
  signed: z.boolean(),
  electron: z.string(),
  chromium: z.string(),
  node: z.string(),
  licence: z.string(),
  repoUrl: z.string().url(),
  releasesUrl: z.string().url()
})
export type AppInfo = z.infer<typeof AppInfoSchema>

/** How this install receives updates. */
export const UpdateModeSchema = z.enum([
  /** Download in the background and install on restart (Windows, and macOS where the app can replace itself). */
  'auto',
  /** Only tell the operator and open the download page (a Mac copy that cannot replace itself). */
  'manual-download',
  /** Development build: no updates. */
  'disabled'
])
export type UpdateMode = z.infer<typeof UpdateModeSchema>

export const UpdateStatusSchema = z.discriminatedUnion('state', [
  z.object({ state: z.literal('idle'), mode: UpdateModeSchema }),
  z.object({ state: z.literal('checking'), mode: UpdateModeSchema, manual: z.boolean() }),
  z.object({
    state: z.literal('up-to-date'),
    mode: UpdateModeSchema,
    version: z.string(),
    checkedAt: z.string()
  }),
  z.object({
    state: z.literal('available'),
    mode: UpdateModeSchema,
    version: z.string(),
    releaseNotes: z.string().optional(),
    releaseDate: z.string().optional(),
    downloadPageUrl: z.string().url(),
    /** Why this copy cannot install it by itself (shown with the download button). */
    manualReason: z.string().optional(),
    /** Found when the app started, before any file was opened: it installs straight away. */
    atStartup: z.boolean().optional()
  }),
  z.object({
    state: z.literal('downloading'),
    mode: UpdateModeSchema,
    version: z.string(),
    percent: z.number().min(0).max(100),
    atStartup: z.boolean().optional()
  }),
  z.object({
    state: z.literal('ready'),
    mode: UpdateModeSchema,
    version: z.string(),
    releaseNotes: z.string().optional(),
    atStartup: z.boolean().optional()
  }),
  z.object({
    state: z.literal('error'),
    mode: UpdateModeSchema,
    message: z.string(),
    /** True when the operator asked for the check, so the error should be shown. */
    manual: z.boolean(),
    /**
     * Automatic checks have failed for 30 days in a row (lastCheck.ts). The time an update
     * last reached this computer, or this copy first started.
     */
    staleSince: z.string().optional()
  })
])
export type UpdateStatus = z.infer<typeof UpdateStatusSchema>

export const OpenExternalSchema = z.object({ url: z.string().url() })

export const InstallResultSchema = z.object({
  started: z.boolean(),
  /** Plain-language reason when the install could not start now. */
  reason: z.string().optional()
})
export type InstallResult = z.infer<typeof InstallResultSchema>

// ------------------------------------------------------------ data file (M1)

export const OperatorSetSchema = z.object({ name: z.string().trim().min(1).max(80) })

export const OperatorInfoSchema = z.object({
  name: z.string().nullable(),
  suggested: z.string(),
  machine: z.string()
})
export type OperatorInfo = z.infer<typeof OperatorInfoSchema>

/** First-time help and small choices remembered on this computer (not in the school's file). */
export interface OnboardingInfo {
  tourSeen: boolean
  /** True when the getting-started list was hidden for the open file. */
  checklistHidden: boolean
  /** The printer nudge last chosen for labels on this computer. */
  printerNudge: string | null
}

export const OnboardingSetSchema = z.object({
  tourSeen: z.boolean().optional(),
  checklistHidden: z.boolean().optional(),
  printerNudge: z.string().max(80).nullable().optional()
})
export type OnboardingSet = z.infer<typeof OnboardingSetSchema>

export const FilePathSchema = z.object({
  path: z
    .string()
    .min(1)
    .refine((p) => /\.lockers$/i.test(p), 'Not a Locker Manager data file.')
})

export const NewFileSchema = z.object({ schoolName: z.string().trim().min(1).max(120) })

export const ResolveConflictSchema = z.object({ choice: z.enum(['keep_mine', 'keep_theirs']) })
export const MergeConflictSchema = z.object({ picks: z.array(z.number().int().min(0)).max(10_000) })

export const CopyNameSchema = z.object({
  name: z
    .string()
    .min(1)
    .refine((n) => !/[\\/]/.test(n) && /\.lockers$/i.test(n), 'Bad file name.')
})

export const ResolveCopySchema = CopyNameSchema.extend({
  choice: z.enum(['keep_current', 'use_copy', 'ignore'])
})

export const BackupRefSchema = z.object({
  source: z.enum(['shared', 'this_computer']),
  name: z
    .string()
    .min(1)
    .refine((n) => !/[\\/]/.test(n) && !n.startsWith('.'), 'Bad backup name.')
})

export const RenameSchoolSchema = z.object({ name: z.string().trim().min(1).max(120) })

export interface RecentFile {
  path: string
  fileName: string
  folder: string
  schoolName: string | null
  openedAt: string
  exists: boolean
}

/** Every file action answers with this: done, cancelled by the operator, or a plain message. */
export type ActionResult =
  | { ok: true }
  | {
      ok: false
      cancelled?: boolean
      message: string
      /** This copy must be registered before it can do that (registration 7.4). */
      needsRegistration?: boolean
    }

// ------------------------------------------------------------ registration

/** Where the key that registers this copy came from. Mirrors main's RegistrationSource. */
export type RegistrationSourceView = 'computer' | 'it' | 'file'

/** What the window is told about registration. Never carries the key itself. */
export interface RegistrationView {
  state: 'registered' | 'unregistered'
  school: string | null
  id: string | null
  email: string | null
  source: RegistrationSourceView | null
  /** False in a development copy, which counts as registered without a key. */
  enforced: boolean
}

export const RegistrationKeySchema = z.object({ key: z.string().min(1).max(5000) })

/** Exactly what `registrationMailto` makes: Dave's address, a subject and a body, nothing else (no cc, to or bcc). */
const REGISTRATION_MAILTO = new RegExp(
  `^mailto:${REGISTRATION_EMAIL.replace(/\./g, '\\.')}\\?subject=[^&]*&body=[^&]*$`
)

/** A filled-in email to Dave, made by main when the app cannot reach the registration service. */
export const RegistrationMailtoSchema = z.object({
  url: z
    .string()
    .max(10_000)
    .refine((u) => REGISTRATION_MAILTO.test(u), 'Not a registration email.')
})

export type EnterKeyResult = { ok: true; view: RegistrationView } | { ok: false; message: string }

/** Sent while letters are made: `done` of `total` steps (each chunk is checked, then made). */
export interface LettersProgress {
  done: number
  total: number
  stage: 'checking' | 'making'
}
