type CheckoutStepsProps = { label: string; steps: string[]; current: number }

const step =
  '-mb-px flex flex-1 items-center gap-2 border-b-2 border-transparent py-2.5 text-muted data-done:text-pine aria-[current=step]:border-pine aria-[current=step]:font-semibold aria-[current=step]:text-ink'

export function CheckoutSteps({ label, steps, current }: CheckoutStepsProps) {
  return (
    <ol aria-label={label} className="flex gap-3 border-b border-line text-sm">
      {steps.map((name, index) => (
        <li key={name} aria-current={index === current ? 'step' : undefined} data-done={index < current || undefined} className={step}>
          <span aria-hidden="true" className="font-serif text-xl/none font-semibold italic">
            {index + 1}
          </span>
          {name}
        </li>
      ))}
    </ol>
  )
}
