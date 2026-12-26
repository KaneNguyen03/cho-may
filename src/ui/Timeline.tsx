const dots = {
  done: 'border-pine bg-pine',
  current: 'border-ink bg-ochre',
  upcoming: 'border-line bg-paper',
  stopped: 'border-brick bg-brick',
}
const words = { done: '', current: 'font-semibold', upcoming: 'text-muted', stopped: 'font-semibold text-brick' }

export type TimelineStep = { label: string; note?: string; state: keyof typeof dots }

export function Timeline({ label, steps }: { label: string; steps: TimelineStep[] }) {
  return (
    <ol aria-label={label}>
      {steps.map((step) => (
        <li key={step.label} aria-current={step.state === 'current' ? 'step' : undefined} className="group grid grid-cols-[1rem_1fr] gap-3 pb-5 last:pb-0">
          <span aria-hidden="true" className="relative flex justify-center">
            <span className={`mt-1.5 size-3 rounded-full border-[1.5px] ${dots[step.state]}`} />
            <span className="absolute top-5.5 -bottom-4.5 w-px bg-line group-last:hidden" />
          </span>
          <span>
            <span className={`block ${words[step.state]}`}>{step.label}</span>
            {step.note && <span className="block text-sm text-muted">{step.note}</span>}
          </span>
        </li>
      ))}
    </ol>
  )
}
