const LOGO_URL = 'https://static.guim.co.uk/sys-images/Guardian/Pix/pictures/2010/03/01/poweredbyguardianBLACK.png';

export default function GuardianAttribution() {
  return (
    <a
      className="guardian-attribution"
      href="https://www.theguardian.com/"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Powered by The Guardian"
    >
      <img src={LOGO_URL} alt="Powered by The Guardian" loading="lazy" />
    </a>
  );
}
