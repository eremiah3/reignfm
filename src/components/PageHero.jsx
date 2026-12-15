import Photo from './Photo';

export function Journey({ past, future, pastLabel = 'The roots', futureLabel = 'What comes next' }) {
  return (
    <section className="journey" aria-label="Our past and future">
      <article>
        <span>{pastLabel}</span>
        <p>{past}</p>
      </article>
      <article>
        <span>{futureLabel}</span>
        <p>{future}</p>
      </article>
    </section>
  );
}

export default function PageHero({ eyebrow, title, description, image, alt = '', children }) {
  return (
    <section className="page-hero">
      <Photo name={image} alt={alt} className="page-hero-photo" />
      <div className="page-hero-shade" aria-hidden="true" />
      <div className="page-hero-copy">
        <p className="page-hero-eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="page-hero-description">{description}</p>
        {children && <div className="page-hero-actions">{children}</div>}
      </div>
    </section>
  );
}
