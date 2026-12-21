/** Shared by the server preview and interactive deck; never waits for motion. */
export function HeroTitle() {
  return (
    <h2 className="hero-title">
      <span className="hero-title__line">David Hoang is a</span>
      <span className="hero-title__line">
        Designer and{' '}
        <a
          href="/investing"
          className="role-link link-highlighter"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Investor — Investing (opens in new tab)"
        >
          Investor
        </a>
        .
      </span>
    </h2>
  );
}
