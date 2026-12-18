import Image from 'next/image'

export default function HomePage() {
  return (
    <>
      <header className="border-b border-line">
        <div className="mx-auto max-w-290 px-5 pt-2 pb-3.5 lg:px-8 lg:py-4">
          <p className="flex min-h-12 items-center font-serif text-[30px]/none font-semibold tracking-[-0.01em] text-pine italic lg:text-[36px]/none">
            Chợ Mây
          </p>
        </div>
      </header>
      <main className="mx-auto grid max-w-290 gap-6.5 px-5 pt-8 pb-9 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-x-18 lg:px-8 lg:pt-16 lg:pb-18">
        <h1 className="font-serif text-[40px]/[1.1] font-semibold tracking-[-0.02em] text-balance lg:text-[68px]/[1.04]">
          Chợ đang dựng sạp, <em className="font-medium text-pine">mời bạn quay lại sau</em>
        </h1>
        <Image
          src="/hero-cho.jpg"
          alt="Sạp chợ bày ớt đỏ, ớt xanh và chanh trên những chiếc đĩa và mẹt lá"
          width={1280}
          height={853}
          preload
          className="aspect-[1/1.08] w-full rounded-t-full rounded-b-md object-cover sm:aspect-[16/11] lg:aspect-[4/5]"
        />
      </main>
    </>
  )
}
