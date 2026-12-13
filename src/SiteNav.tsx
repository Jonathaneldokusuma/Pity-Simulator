import { Dices, Hammer, MessagesSquare, Users } from 'lucide-react'

type Section = 'sim' | 'builds' | 'teams' | 'forum'

const LINKS: { id: Section; label: string; href: string; icon: typeof Dices }[] = [
  { id: 'sim', label: 'Simulator', href: '#', icon: Dices },
  { id: 'builds', label: 'Builds', href: '#builds', icon: Hammer },
  { id: 'teams', label: 'Teams', href: '#teams', icon: Users },
  { id: 'forum', label: 'Forum', href: '#forum', icon: MessagesSquare },
]

/** Main sections of the site, shown in every top bar. */
export default function SiteNav({ active }: { active: Section }) {
  return (
    <nav className="site-nav" aria-label="Sections">
      {LINKS.map(({ id, label, href, icon: Icon }) => (
        <a key={id} href={href} className={active === id ? 'active' : ''} aria-current={active === id ? 'page' : undefined}>
          <Icon size={16} aria-hidden="true" />
          <span>{label}</span>
        </a>
      ))}
    </nav>
  )
}
