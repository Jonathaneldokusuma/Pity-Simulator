/** The site mark: a pity gauge filling around a star. */
export default function PityLogo() {
  return (
    <svg className="logo-mark" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="15" fill="none" stroke="currentColor" strokeOpacity="0.22" strokeWidth="5" />
      <path d="M20 5a15 15 0 1 1-14.3 10.4" fill="none" stroke="var(--glow)" strokeWidth="5" strokeLinecap="round" />
      <path d="M20 13l1.9 5.1L27 20l-5.1 1.9L20 27l-1.9-5.1L13 20l5.1-1.9z" fill="currentColor" />
    </svg>
  )
}
