export function CarePageHero({ eyebrow, title, description, icon: Icon, action, children }) {
  return (
    <header className="care-page-hero">
      <div className="care-hero-copy">
        <span className="care-hero-eyebrow">{Icon && <Icon size={16} aria-hidden="true" />}{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
        {action && <div className="care-hero-action">{action}</div>}
      </div>
      {children && <div className="care-hero-note">{children}</div>}
    </header>
  );
}
