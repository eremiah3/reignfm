export default function AdSlot({
  children,
  brandName = 'Your brand',
  imageSrc = '/images/hero.png',
  imageAlt = 'Radio host wearing headphones in a studio',
}) {
  return (
    <aside className="ad-slot" aria-label="Example sponsored brand placement">
      {children || (
        <div className="ad-slot-placeholder">
          <div className="ad-slot-preview">
            <img src={imageSrc} alt={imageAlt} />
            <div className="ad-slot-preview-shade" aria-hidden="true" />
            <div className="ad-slot-brand">
              <span className="ad-slot-label">Partner spotlight</span>
              <strong>{brandName}</strong>
              <span>Featured on REIGNFM</span>
            </div>
          </div>
          <div className="ad-slot-caption">
            <strong>Your product, story or campaign</strong>
            <p>A dedicated space for your brand to connect with REIGNFM listeners.</p>
          </div>
        </div>
      )}
    </aside>
  );
}
