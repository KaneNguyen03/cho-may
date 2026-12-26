import type { ReactNode } from 'react'

export type ListColumn = { label: string; wide?: boolean; end?: boolean }
type ListProps = { label: string; columns: ListColumn[]; rows: { key: string; cells: ReactNode[] }[] }

const name = 'text-xs font-semibold tracking-[0.12em] text-muted uppercase'

/**
 * A list that is a table on a desktop and a stack of cards on a phone. On a phone each cell shows the name of its column above it,
 * side by side, up to three in a line, and a wide column takes the full width of the card and needs no name. The roles are written out because a table that is laid out as a grid loses its own in some browsers.
 */
export function List({ label, columns, rows }: ListProps) {
  const sideBySide = Math.min(3, Math.max(1, columns.filter((column) => !column.wide).length))
  return (
    <table role="table" aria-label={label} className="block w-full border-t border-ink text-left lg:table lg:border-collapse">
      <thead role="rowgroup" className="sr-only lg:not-sr-only lg:table-header-group">
        <tr role="row">
          {columns.map((column) => (
            <th key={column.label} role="columnheader" scope="col" className={`bg-wash px-3 py-2 ${name} ${column.end ? 'lg:text-right' : ''}`}>
              {column.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup" className="block divide-y divide-line lg:table-row-group">
        {rows.map((row) => (
          <tr key={row.key} role="row" style={{ gridTemplateColumns: `repeat(${sideBySide}, minmax(0, 1fr))` }} className="grid gap-x-4 gap-y-3 py-4 lg:table-row">
            {row.cells.map((cell, at) => (
              <td
                key={columns[at].label}
                role="cell"
                className={`min-w-0 lg:table-cell lg:px-3 lg:py-3 lg:align-middle ${columns[at].wide ? 'col-span-full' : ''} ${columns[at].end ? 'lg:text-right' : ''}`}
              >
                {!columns[at].wide && (
                  <span aria-hidden="true" className={`block pb-0.5 lg:hidden ${name}`}>
                    {columns[at].label}
                  </span>
                )}
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
