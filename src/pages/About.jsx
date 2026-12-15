import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import Photo from '../components/Photo';
import PageHero, { Journey } from '../components/PageHero';
import usePageMeta from '../hooks/usePageMeta';

const VALUES = [
  ['Music with room to explore', 'We bring familiar sounds together with artists and styles you may not have found yet, so discovery feels like a natural part of listening.'],
  ['A mix that keeps moving', 'The player is built around a continuous mix. Press play, settle into the sound and keep browsing without having to manage a playlist.'],
  ['A place for listener voices', 'Song requests, shout-outs and feedback are welcome. Submissions are reviewed before anything is shared publicly.'],
  ['Headlines with attribution', 'Our newsroom presents publisher headlines and credits. We do not reproduce full articles, and the original reporting stays with its publisher.'],
];

const PATHWAYS = [
  {
    number: '01',
    title: 'Tune in',
    description: 'Settle into a continuous mix made to carry you from a quiet morning into a full day.',
    to: '/listen',
    link: 'Listen now',
  },
  {
    number: '02',
    title: 'Find your next favourite',
    description: 'Explore artists and sounds beyond your usual rotation, at your own pace.',
    to: '/discover',
    link: 'Explore music',
  },
  {
    number: '03',
    title: 'Bring your voice',
    description: 'Send a song request, share a shout-out or tell us what would make listening better.',
    to: '/community',
    link: 'Join the community',
  },
];

export default function About() {
  usePageMeta('About | REIGNFM', 'The story, purpose and values behind REIGNFM, a digital radio and media brand.');
  return (
    <>
      <PageHero
        eyebrow="Who we are"
        title="About REIGNFM"
        description="REIGNFM is an online radio station delivering uplifting vibes, fresh tunes and a community-driven listening experience."
        image="about-hero"
        alt="A microphone and mixing desk in a recording studio"
      />
      <div className="page about-page">
        <section className="about-intro">
          <div className="about-intro-copy">
            <p className="about-kicker">Our story</p>
            <h2>Music is more than entertainment.</h2>
            <p>REIGNFM brings music, culture and community into one online listening experience. We pair a continuous mix with artist discovery and headlines from the stories shaping culture.</p>
            <p>We want it to feel easy to press play and stay curious: hear a familiar sound, find an artist you did not know, or see which publishers are covering the stories shaping culture.</p>
            <p>Whether you are starting the day, heading home or taking a moment to reset, REIGNFM is here to soundtrack the moments in between.</p>
          </div>
          <Photo name="hero" src="/images/about.jpg" alt="REIGNFM station image" className="about-feature-photo" useStockFallback={false} />
        </section>

        <section className="about-purpose">
          <header className="about-section-heading">
            <p className="about-kicker">Our purpose &amp; promise</p>
            <h2>One station. A clear purpose.</h2>
          </header>
          <div className="about-purpose-grid">
            <article>
              <span>Our mission</span>
              <p>At REIGNFM, our mission is to uplift, connect and inspire through music and conversation. We are dedicated to creating a vibrant listening experience where diverse sounds, musical influences and creative expression can be celebrated.</p>
            </article>
            <article>
              <span>Our vision</span>
              <p>Our vision is to become a global beacon for creativity, culture and connection. We aspire to create a radio experience that brings people together, celebrates authenticity and makes music a meaningful part of everyday life.</p>
            </article>
          </div>
        </section>

        <section className="about-values">
          <header className="about-section-heading">
            <p className="about-kicker">What makes us different</p>
            <h2>A sound with room to explore.</h2>
          </header>
          <div className="about-values-grid">
            {VALUES.map(([title, description], index) => (
              <article key={title}>
                <span className="about-value-number">{String(index + 1).padStart(2, '0')}</span>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="about-pathways" aria-labelledby="about-pathways-title">
          <header className="about-section-heading">
            <p className="about-kicker">Make it yours</p>
            <h2 id="about-pathways-title">A few ways to get started.</h2>
          </header>
          <div className="about-pathways-grid">
            {PATHWAYS.map(({ number, title, description, to, link }) => (
              <article key={number}>
                <span className="about-pathway-number">{number}</span>
                <h3>{title}</h3>
                <p>{description}</p>
                <Link to={to}>{link}<ArrowRight aria-hidden="true" /></Link>
              </article>
            ))}
          </div>
        </section>

        <section className="about-faq" aria-labelledby="about-faq-title">
          <div className="about-faq-intro">
            <p className="about-kicker">Good to know</p>
            <h2 id="about-faq-title">A little more about how we work.</h2>
            <p>Here are a few quick answers about listening, sharing and finding your way around REIGNFM.</p>
          </div>
          <div className="about-faq-list">
            <details>
              <summary>What can I listen to on REIGNFM?</summary>
              <p>REIGNFM is an online station with a continuous music mix, artist discovery and a newsroom for current headlines.</p>
            </details>
            <details>
              <summary>Can I send a song request or shout-out?</summary>
              <p>Yes. Send a request, shout-out or feedback through the <Link to="/community">Community page</Link>. Submissions are reviewed and are not published automatically.</p>
            </details>
            <details>
              <summary>Where do the news headlines come from?</summary>
              <p>Headlines are credited to their publishers. We show headline information rather than republishing full articles, so visit the publisher for the complete story.</p>
            </details>
            <details>
              <summary>How can I work with REIGNFM?</summary>
              <p>For a partnership or advertising enquiry, <Link to="/contact">get in touch with our team</Link> and tell us what you have in mind.</p>
            </details>
          </div>
        </section>
      </div>
      <Journey
        pastLabel="Global Reach & Dynamic Content"
        past="We connect listeners across geographical boundaries through music, celebrating cultures and sounds from around the world. Our programming brings together music, conversations, stories and engaging broadcasts for an evolving listening experience."
        futureLabel="Passion-Driven"
        future="A genuine passion for music, creativity and the experiences that every song, sound and broadcast can create is at the heart of REIGNFM."
      />
      <section className="page about-cta-wrap">
        <div className="about-cta">
          <div>
            <p className="about-kicker">Be part of the story</p>
            <h2>There’s room for you in the next chapter.</h2>
          </div>
          <div className="about-cta-actions">
            <Link className="pill" to="/listen">Listen now</Link>
            <Link className="chip" to="/community">Join the community</Link>
          </div>
        </div>
      </section>
    </>
  );
}
