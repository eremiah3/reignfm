import { Link } from 'react-router-dom';
import Photo from '../components/Photo';
import PageHero, { Journey } from '../components/PageHero';
import usePageMeta from '../hooks/usePageMeta';

const VALUES = [
  ['Quality Content', 'We bring listeners carefully curated music and diverse selections, creating an enjoyable experience filled with sounds worth discovering.'],
  ['Great Music Experience', 'Our passion for music drives us to create an engaging listening experience that celebrates different genres, artists and musical influences.'],
  ['Connection Through Music', 'We believe music has the power to bring people together, cross boundaries and create shared experiences regardless of location or background.'],
  ['Easy Access', 'REIGNFM aims to make discovering and enjoying great music simple and accessible, wherever you are.'],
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
            <p>We are passionate about curating a diverse soundscape that blends music, conversation and inspiration for listeners across the globe.</p>
            <p>At REIGNFM, we believe music is a universal language that connects, uplifts and empowers. Our carefully curated selections celebrate different sounds, genres, cultures and generations, ensuring there is something for every listener.</p>
            <p>Whether you’re relaxing at home, powering through your day or simply looking for a good vibe, REIGNFM is here to soundtrack your moments.</p>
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
            <h2>More to discover in every listen.</h2>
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
