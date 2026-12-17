export function CreationSection({ number, title, description, children, className = '' }) {
  return <section className={`creation-section ${className}`} aria-label={title}>
    <header className="creation-section-heading"><span aria-hidden="true">{number}</span><div><h3>{title}</h3>{description && <p>{description}</p>}</div></header>
    <div className="creation-section-fields">{children}</div>
  </section>;
}
