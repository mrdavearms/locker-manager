import type { LogoFacts } from './logo'
import type { LockType } from './locks'

export interface AreaView {
  id: string
  name: string
  description: string | null
  colour: string | null
  sortOrder: number
  defaultYearLevels: string[]
  banks: BankView[]
}

export interface BankView {
  id: string
  areaId: string
  name: string
  sortOrder: number
  rows: number | null
  columns: number | null
  notes: string | null
  lockerCount: number
}

export interface LockerView {
  id: string
  number: string
  bankId: string
  row: number | null
  column: number | null
  tier: 'top' | 'middle' | 'bottom' | null
  capacity: number
  accessible: boolean
  status: 'in_service' | 'out_of_service' | 'reserved'
  outOfServiceReason: string | null
  notes: string | null
  /** The lock on it now, never one that was replaced. */
  lockId: string | null
  lockSerial: string | null
  lockType: LockType | null
  /** How many numbers its code has, and how far each dial goes. null for a lock with no code. */
  lockDials: number | null
  lockPositionsPerDial: number | null
  codeStatus: string | null
  /** Current holders (names only; codes never cross here). */
  holders: { studentId: string; name: string; group: string | null }[]
}

export interface SchoolProfile {
  name: string
  shortName: string | null
  colourPrimary: string | null
  colourAccent: string | null
  colourStripes: string[]
  address: string | null
  hasLogo: boolean
  hasMonoLogo: boolean
  logoDataUrl: string | null
  monoLogoDataUrl: string | null
  /** What the app learnt about the logo when it was chosen; null for older files. */
  logoFacts: LogoFacts | null
}
