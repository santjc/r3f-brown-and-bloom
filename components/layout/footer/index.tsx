import Logo from "@/components/basement.svg"
import { Link } from "@/components/ui/link"

export function Footer() {
  return (
    <footer className="flex items-center justify-center p-safe font-mono uppercase">
      <Link href="https://basement.studio/" className="link">
        <Logo className="w-148 text-secondary" />
      </Link>
    </footer>
  )
}
