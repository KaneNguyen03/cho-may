import { Suspense, type ReactNode } from 'react'

type VisitorsProps<Own> = {
  read: () => Promise<Own | undefined>
  address?: Promise<unknown>
  children: (theirs: Own | undefined, asked?: unknown) => ReactNode
}

async function Theirs<Own>({ read, address, children }: VisitorsProps<Own>) {
  const [theirs, asked] = await Promise.all([read(), address])
  return children(theirs, asked ?? {})
}

/**
 * A page of the catalogue. The template's stands in at once: it is the part written ahead of any visit, the same for everybody, and knows nothing of the address's query.
 * Then, for this request alone, the page as it was asked for takes its place: from the visitor's own sandbox if they have one, from the template if not.
 * The stand-in is marked, so that a test, or a script, can tell when the page has settled.
 */
export function Visitors<Own>(props: VisitorsProps<Own>) {
  return (
    <Suspense
      fallback={
        <div data-standing-in="" className="contents">
          {props.children(undefined)}
        </div>
      }
    >
      <Theirs {...props} />
    </Suspense>
  )
}
