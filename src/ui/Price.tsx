type PriceProps = { locale: string; vnd: number; was?: { vnd: number; label: string } }

export function Price({ locale, vnd, was }: PriceProps) {
  const dong = (amount: number) => amount.toLocaleString(locale, { style: 'currency', currency: 'VND' })
  return (
    <span className="block">
      <span className={was ? 'font-bold' : 'font-semibold'}>{dong(vnd)}</span>
      {was && (
        <s className="block text-sm text-muted">
          <span className="sr-only">{was.label} </span>
          {dong(was.vnd)}
        </s>
      )}
    </span>
  )
}
