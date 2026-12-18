const dong = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' })

export function Price({ vnd, was }: { vnd: number; was?: { vnd: number; label: string } }) {
  return (
    <span className="block">
      <span className={was ? 'font-bold' : 'font-semibold'}>{dong.format(vnd)}</span>
      {was && (
        <s className="block text-sm text-muted">
          <span className="sr-only">{was.label} </span>
          {dong.format(was.vnd)}
        </s>
      )}
    </span>
  )
}
