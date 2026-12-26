import { Suspense, type ReactNode } from 'react'

type VisitorsProps<Own> = { template: ReactNode; read: () => Promise<Own | undefined>; own: (theirs: Own) => ReactNode }

async function Theirs<Own>({ template, read, own }: VisitorsProps<Own>) {
  const theirs = await read()
  return theirs ? own(theirs) : template
}

/**
 * A page of the catalogue. The template's stands in at once: it is the part written ahead of any visit, the same for everybody.
 * Then, for this request alone, a visitor who has a sandbox gets the page of their own sandbox in its place, and everybody else the template's again.
 * The stand-in is marked, so that a test, or a script, can tell when the page has settled.
 */
export function Visitors<Own>(props: VisitorsProps<Own>) {
  return (
    <Suspense
      fallback={
        <div data-standing-in="" className="contents">
          {props.template}
        </div>
      }
    >
      <Theirs {...props} />
    </Suspense>
  )
}
