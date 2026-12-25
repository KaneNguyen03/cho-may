import { notFound } from 'next/navigation'

export function generateStaticParams() {
  return [{ rest: ['404'] }]
}

export default async function UnknownAddress({ params }: PageProps<'/[locale]/[...rest]'>) {
  await params
  notFound()
}
