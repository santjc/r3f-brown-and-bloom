"use client"

interface HeaderProps {
  title?: string | null
}

export function Header({ title }: HeaderProps) {
  return (
    <nav className="sticky top-0 z-2 flex flex-col font-mono uppercase">
      <div className="inline-flex px-safe py-safe">
        {title ? <h1>{title}</h1> : null}
      </div>
    </nav>
  )
}
