import { memo, type ReactNode } from 'react'
import { cn } from '@renderer/lib/cn'

export interface Column<Row> {
  key: string
  header: ReactNode
  cell: (row: Row) => ReactNode
  /** Marks after the cell, outside the button in the first column and so not in its name. */
  beside?: (row: Row) => ReactNode
  /** Extra classes for this column's cells, such as tabular-nums. */
  className?: string
  /** Left out while the table is narrow, such as beside an open panel. */
  wideOnly?: boolean
}

const padding = 'px-4 @max-md:px-3'
const wide = '@max-md:hidden'

interface RowProps<Row> {
  row: Row
  id: string
  columns: readonly Column<Row>[]
  selected: boolean
  onSelect: ((id: string) => void) | undefined
  idAttribute: `data-${string}` | undefined
}

function RowInner<Row>({
  row,
  id,
  columns,
  selected,
  onSelect,
  idAttribute
}: RowProps<Row>): React.JSX.Element {
  return (
    <tr
      onClick={onSelect && (() => onSelect(id))}
      className={cn(
        'border-t border-line',
        onSelect && 'cursor-pointer hover:bg-surface-muted',
        selected && 'bg-selected hover:bg-selected'
      )}
    >
      {columns.map((c, i) => (
        <td key={c.key} className={cn(padding, 'py-1', c.wideOnly && wide, c.className)}>
          {i === 0 && onSelect ? (
            // The keyboard's way in: its click reaches the row's handler. The margin keeps
            // it clear of the header when it scrolls into view.
            <button
              type="button"
              aria-current={selected || undefined}
              className="min-h-6 scroll-mt-12 text-left"
              {...(idAttribute && { [idAttribute]: id })}
            >
              {c.cell(row)}
            </button>
          ) : (
            c.cell(row)
          )}
          {c.beside?.(row)}
        </td>
      ))}
    </tr>
  )
}

// Choosing a row redraws two rows, not all of them, if columns and onSelect are stable.
const TableRow = memo(RowInner) as typeof RowInner

/**
 * A compact table with a header that stays put. With onSelect, the first column
 * becomes the button that chooses the row, so its cell must hold no controls.
 * Put it inside an @container box, which is what "narrow" is measured against.
 */
export function DataTable<Row>({
  label,
  columns,
  rows,
  rowKey,
  selectedKey,
  onSelect,
  idAttribute,
  empty,
  testId
}: {
  /** Names the table for screen readers. */
  label: string
  columns: readonly Column<Row>[]
  rows: readonly Row[]
  rowKey: (row: Row) => string
  selectedKey?: string | null
  onSelect?: (key: string) => void
  /** Puts the row's key on its button, such as data-student-id, so it can be found again. */
  idAttribute?: `data-${string}`
  /** Shown in place of the table when there are no rows. */
  empty?: ReactNode
  testId?: string
}): React.JSX.Element {
  if (rows.length === 0 && empty) return <>{empty}</>
  return (
    <table aria-label={label} data-testid={testId} className="w-full text-sm">
      <thead className="text-left text-ink-muted">
        <tr>
          {columns.map((c) => (
            <th
              key={c.key}
              className={cn(
                'sticky top-0 bg-surface-muted py-2 font-semibold',
                padding,
                c.wideOnly && wide
              )}
            >
              {c.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const id = rowKey(row)
          return (
            <TableRow
              key={id}
              id={id}
              row={row}
              columns={columns}
              selected={id === selectedKey}
              onSelect={onSelect}
              idAttribute={idAttribute}
            />
          )
        })}
      </tbody>
    </table>
  )
}
