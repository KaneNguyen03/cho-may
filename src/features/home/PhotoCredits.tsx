import { Fragment } from 'react'
import type { Dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import { ccBy } from './photos'

const link = 'underline underline-offset-2 hover:text-ink'

export function PhotoCredits({ text }: { text: Dictionary['shell'] }) {
  return (
    <>
      {text.photos}{' '}
      {ccBy.map((credit, index) => (
        <Fragment key={credit.photo}>
          {index > 0 && '; '}
          {fill(text.photoBy, { subject: text[credit.photo] })}{' '}
          <a href={credit.source} className={link}>
            {credit.author}
          </a>{' '}
          (
          <a href={credit.licenceUrl} className={link}>
            {credit.licence}
          </a>
          {'askedByAuthor' in credit && (
            <>
              ,{' '}
              <a href={credit.askedByAuthor.site} className={link}>
                {new URL(credit.askedByAuthor.site).hostname}
              </a>
              ,{' '}
              <a href={credit.askedByAuthor.originalPost} className={link}>
                {text.originalPost}
              </a>
            </>
          )}
          )
        </Fragment>
      ))}
      .
    </>
  )
}
