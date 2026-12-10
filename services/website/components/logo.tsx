/** Symbol in the current text color; set `text-primary` for the brand blue. */
export function LogoMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 256 256" className={className} fill="currentColor" aria-hidden>
      <path d="M40 36H88V132C88 150.78 103.22 166 122 166H216V212H122C76.71 212 40 176.18 40 132Z" />
      <path d="M120 52H200V132H152V98H120Z" />
    </svg>
  )
}

/** Horizontal logo from the logo kit (wordmark is vector, never typed text). */
export function LogoHorizontal({ className = "" }: { className?: string }) {
  return (
    <picture>
      <source media="(prefers-color-scheme: dark)" srcSet="/images/justai-logo-horizontal-dark.svg" />
      <img src="/images/justai-logo-horizontal.svg" alt="JustAI" className={className} />
    </picture>
  )
}
