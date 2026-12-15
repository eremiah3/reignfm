import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, AudioLines, Headphones, Pause, Play, Radio, Sparkles, Users, Youtube } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { Bars } from '../components/Player';
import { Journey } from '../components/PageHero';
import NewsHeadlineCard from '../components/NewsHeadlineCard';
import AdSlot from '../components/AdSlot';
import Photo from '../components/Photo';
import useLatestNews from '../hooks/useLatestNews';

const radarDateFormatter = new Intl.DateTimeFormat('en-NG', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const RADAR_WAVEFORM_BARS = [
  12, 16, 20, 24, 28, 34, 24, 18, 14, 18, 22, 28, 38, 48, 34, 24, 18, 20, 28, 42, 58,
  76, 58, 42, 30, 22, 18, 20, 28, 40, 54, 68, 52, 38, 28, 22, 18, 20, 26, 34, 44, 58,
];

const More = ({ to, children }) => (
  <Link className="more" to={to}>{children}<span><ArrowRight /></span></Link>
);

const TESTIMONIALS = [
  {
    name: 'Jide Olatunji',
    quote: 'Reign FM is my favourite online radio station. It always gives me joy with good vibes.',
  },
   {
    name: 'Jide Olatunji',
    quote: 'Reign FM is my favourite online radio station. It always gives me joy with good vibes.',
  }, {
    name: 'Jide Olatunji',
    quote: 'Reign FM is my favourite online radio station. It always gives me joy with good vibes.',
  },
  {
    name: 'Temmy...',
    quote: 'Reign FM Radio is absolutely amazing! The music selection is always fresh and uplifting, and the hosts bring such great energy to every show. I love tuning in daily — it’s the perfect vibe whether I’m working, driving or just relaxing. Highly recommended to anyone looking for a top-notch radio experience!',
  },
  {
    name: 'Yommy Walt',
    quote: 'REIGNFM is my go-to station for the latest Afrobeats songs. I don’t have to bother subscribing to different music services. The selection of updated songs played at the right times of the day, whether I’m driving to work in the morning or getting ready for bed in the evening, always fits perfectly.',
  },
];

export default function Home() {
  const { toggleLive, phase, track } = usePlayer();
  const { articles, loading, error, refresh } = useLatestNews('entertainment');
  const playing = phase === 'playing';
  const livePlaying = track?.mode === 'live' && (playing || phase === 'buffering');
  const radarRef = useRef(null);
  const [radarVisible, setRadarVisible] = useState(false);
  const [testimonialsPerSlide, setTestimonialsPerSlide] = useState(() => (
    window.matchMedia('(max-width: 700px)').matches ? 1 : 2
  ));
  const [testimonialIndex, setTestimonialIndex] = useState(0);
  useEffect(() => {
    document.title = 'REIGNFM | Music, culture and community';
    document.body.classList.add('body-home');
    return () => document.body.classList.remove('body-home');
  }, []);

  useEffect(() => {
    const mobileQuery = window.matchMedia('(max-width: 700px)');
    const updateSlides = () => {
      setTestimonialsPerSlide(mobileQuery.matches ? 1 : 2);
      setTestimonialIndex(0);
    };
    mobileQuery.addEventListener('change', updateSlides);
    return () => mobileQuery.removeEventListener('change', updateSlides);
  }, []);

  useEffect(() => {
    const section = radarRef.current;
    if (!section || !('IntersectionObserver' in window)) {
      setRadarVisible(true);
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setRadarVisible(true);
        observer.disconnect();
      }
    }, { threshold: 0.15 });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  const lastTestimonialIndex = Math.max(0, TESTIMONIALS.length - testimonialsPerSlide);
  const moveTestimonials = (direction) => {
    setTestimonialIndex((index) => Math.max(
      0,
      Math.min(lastTestimonialIndex, index + direction * testimonialsPerSlide),
    ));
  };
  return (
    <>
      <section className="hero">
        <Photo name="hero" src="/images/hero.png" alt="A woman enjoying music on air in a radio studio" className="hero-photo" />
        <div className="hero-shade" />
        <div className="hero-copy">
          <div className="hero-glass">
            <p className="eyebrow"><Radio /> More than a radio station</p>
            <h1>A sound that <span>brings us together.</span></h1>
            <p className="lede">REIGNFM is your home for music, culture and the stories shaping what we hear next — from the heart of Africa to everywhere the sound travels.</p>
            <div className="hero-actions">
              <button className="pill" onClick={toggleLive} disabled={phase === 'loading'}>
                {livePlaying ? <Pause /> : <Play />}{livePlaying ? 'Pause live radio' : 'Listen live'}
              </button>
              <Link className="more more--light" to="/about">Get to know us<span><ArrowRight /></span></Link>
            </div>
            <div className="hero-note"><span className="live-dot" /> Music. Culture. A community in motion.</div>
          </div>
        </div>
        <a className="hero-scroll" href="#about-reignfm">Discover REIGNFM <span>↓</span></a>
      </section>

      <section className="strip" aria-label="Now playing">
        <Bars on={playing} n={22} />
        <div className="strip-now">
          <span className="state"><i className={playing ? 'on' : ''} />{playing ? 'Now playing' : 'On the air'}</span>
          <strong>{track ? `${track.title}, ${track.artist}` : 'REIGNFM Radio'}</strong>
        </div>
        <em>Always tuned to what moves you.</em>
        <Link className="strip-cta" to="/listen" aria-label="Open the REIGNFM player"><ArrowRight /></Link>
      </section>

      <section className="home-intro" id="about-reignfm">
        <div className="home-intro-copy">
          <p className="home-kicker"><Sparkles /> The REIGNFM experience</p>
          <h2>One station.<br /><b>Many ways to feel it.</b></h2>
          <p>We bring together the songs you know, the artists you’re about to love, and the ideas that make music part of everyday life. Press play, find your people, and stay close to the culture.</p>
          <More to="/about">Our story and purpose</More>
        </div>
        <div className="home-intro-visual">
          <Photo name="hero" src="/images/about.jpg" alt="REIGNFM station image" className="intro-photo" useStockFallback={false} />
          <div className="intro-glass">
            <Headphones />
            <strong>Sound made for real life.</strong>
            <span>From the first track of your day to the last story you share.</span>
          </div>
        </div>
      </section>

      <section
        className={`home-radar${radarVisible ? ' is-visible' : ''}`}
        id="on-our-radar"
        aria-labelledby="radar-title"
        ref={radarRef}
        aria-busy={loading}
      >
        <svg className="radar-waveform" viewBox="0 0 640 100" fill="none" aria-hidden="true">
          {RADAR_WAVEFORM_BARS.map((height, index) => (
            <rect
              key={index}
              x={index * 15 + 3}
              y={(100 - height) / 2}
              width="8"
              height={height}
              rx="4"
              style={{ '--bar-index': index }}
            />
          ))}
        </svg>
        <div className="radar-intro">
          <p className="radar-eyebrow"><AudioLines aria-hidden="true" /> ON OUR RADAR</p>
          <h2 id="radar-title">What&apos;s making<br />waves <b>right now.</b></h2>
          <p className="radar-support">Music. Culture. Entertainment. All on REIGNFM.</p>
          <Link className="radar-explore" to="/news">
            Explore More <span className="radar-explore-icon"><ArrowRight aria-hidden="true" /></span>
          </Link>
        </div>
        <div className="radar-stories" aria-live="polite">
          {loading && articles.length === 0 && (
            <div className="radar-skeletons" role="status" aria-label="Loading latest stories">
              <span /><span /><span />
            </div>
          )}
          {articles.slice(0, 3).map((story, index) => (
            <NewsHeadlineCard
              key={story.id || story.url}
              story={story}
              className="radar-card"
              style={{ '--radar-index': index }}
            />
          ))}
          {!loading && articles.length === 0 && (
            <div className="radar-empty" role={error ? 'alert' : 'status'}>
              <p>{error || 'No current stories are available right now.'}</p>
              {error && <button type="button" onClick={refresh}>Try again</button>}
            </div>
          )}
        </div>
      </section>

      <section className="home-community">
        <div className="community-glass">
          <div className="community-copy">
            <div className="community-icon"><Users /></div>
            <p className="home-kicker">The station is only the start</p>
            <h2>Good music is better <b>shared.</b></h2>
            <p>Join the conversation, send a song request, or bring your next big idea to REIGNFM. There’s room for your voice here.</p>
            <div className="community-actions"><More to="/community">Join the community</More><More to="/contact">Talk to our team</More></div>
          </div>
          <Photo
            name="community-hero"
            src="/images/hero.png"
            alt="A radio host sharing a moment on air"
            className="community-photo"
          />
        </div>
      </section>

      <Journey
        past="Built on the radio traditions and music cultures that bring people together, REIGNFM carries the sound and stories that came before."
        future="The next generation of music is always moving. We keep listening, discovering and sharing what comes next — with you."
      />

      <section className="faq">
        <header>
          <span className="eyebrow">Good to know</span>
          <h2>Got questions? <b>We’ve got answers.</b></h2>
          <p>Quick answers, no fuss.</p>
        </header>
        <div className="faq-list">
          <details>
            <summary>Is this a live show?</summary>
            <p>Not quite. REIGNFM is a continuous mix, so one song rolls into the next and the music never stops. We’ll always be upfront about what you’re hearing.</p>
          </details>
          <details>
            <summary>Can I choose what plays?</summary>
            <p>You can. Head to Discover, search for an artist or a song, then play it straight away or add it to your queue for later.</p>
          </details>
          <details>
            <summary>Will the music stop if I change pages?</summary>
            <p>Nope. Press play once and keep browsing. The player stays with you at the bottom of the screen.</p>
          </details>
          <details>
            <summary>What if a song won’t play?</summary>
            <p>It happens. If a track can’t load, we skip to the next one so the vibe keeps going. Still stuck? Tell us on the Contact page and we’ll look into it.</p>
          </details>
          <details>
            <summary>Got a song, a shout-out or an idea?</summary>
            <p>Community is your spot. Request a song, send a hello to someone special, or tell us how to make REIGNFM better. We read everything before anything goes public.</p>
          </details>
          <details>
            <summary>Want to work with us?</summary>
            <p>We’d love to hear from you. Open Advertise, tell us about your brand and what you’re planning, and we’ll take it from there.</p>
          </details>
        </div>
      </section>

      <section className="listener-testimonials" aria-labelledby="listener-testimonials-title">
        <div className="section-heading">
          <div>
            <p className="home-kicker">From the REIGNFM community</p>
            <h2 id="listener-testimonials-title">What Our Listeners Say</h2>
          </div>
          <p>Every song creates a feeling. Every listening experience tells a story. Here’s what our listeners have to say about REIGNFM.</p>
        </div>
        <div className="testimonial-viewport" id="listener-testimonials">
          <div
            className="testimonial-track"
            style={{
              transform: `translateX(calc(-${testimonialIndex * 100 / testimonialsPerSlide}% - ${testimonialIndex * 18 / testimonialsPerSlide}px))`,
            }}
          >
            {TESTIMONIALS.map(({ name, quote }, index) => (
              <figure className="testimonial-card" key={`${name}-${index}`}>
                <blockquote>{quote}</blockquote>
                <figcaption><cite>{name}</cite></figcaption>
              </figure>
            ))}
          </div>
        </div>
        <div className="testimonial-controls">
          <span aria-live="polite">
            Showing {testimonialIndex + 1}–{Math.min(testimonialIndex + testimonialsPerSlide, TESTIMONIALS.length)} of {TESTIMONIALS.length}
          </span>
          <button
            type="button"
            onClick={() => moveTestimonials(-1)}
            disabled={testimonialIndex === 0}
            aria-label="Previous testimonials"
            aria-controls="listener-testimonials"
          ><ArrowLeft aria-hidden="true" /></button>
          <button
            type="button"
            onClick={() => moveTestimonials(1)}
            disabled={testimonialIndex === lastTestimonialIndex}
            aria-label="Next testimonials"
            aria-controls="listener-testimonials"
          ><ArrowRight aria-hidden="true" /></button>
        </div>
      </section>

      <section className="youtube-subscribe-section" aria-labelledby="youtube-subscribe-title">
        <div className="youtube-subscribe-banner">
          <div className="youtube-subscribe-copy">
            <p className="youtube-subscribe-label">STAY CONNECTED</p>
            <h2 id="youtube-subscribe-title">
              Don&apos;t Just Listen. <span>Be Part of the REIGNFM Community.</span>
            </h2>
            <p>Love the music, culture and conversations? Subscribe to REIGNFM on YouTube and stay connected with our latest videos, music content and updates. Join the community and never miss what we&apos;re sharing.</p>
          </div>
          <div className="youtube-subscribe-action">
            <div className="youtube-play-mark" aria-hidden="true">
              <Youtube />
            </div>
            <a
              className="youtube-subscribe-button"
              href="https://www.youtube.com/@reignfm1"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Subscribe to REIGNFM on YouTube (opens in a new tab)"
            >
              <Youtube aria-hidden="true" />
              <span>Subscribe on YouTube</span>
            </a>
          </div>
        </div>
      </section>

      <section className="home-advertising" aria-labelledby="home-advertising-title">
        <div className="section-heading">
          <div>
            <p className="home-kicker">Work with REIGNFM</p>
            <h2 id="home-advertising-title">Put Your Brand in the Spotlight</h2>
          </div>
          <p>Reach listeners who love music, culture and creativity. Partner with REIGNFM to put your brand in front of an engaged audience.</p>
        </div>
        <div className="ad-promo-panel">
          <div className="ad-promo-copy">
            <p className="ad-promo-kicker">Partnership opportunities</p>
            <h3>Advertise With Us</h3>
            <p>Explore potential ways to introduce your brand to REIGNFM listeners, from sponsored content and brand features to campaigns and event promotion.</p>
            <ul className="ad-opportunity-list">
              <li>Sponsored content</li>
              <li>Brand features</li>
              <li>Promotional campaigns</li>
              <li>Event promotion</li>
              <li>Website advertising placements</li>
            </ul>
            <Link className="pill ad-enquiry" to="/contact">Enquire About Advertising</Link>
          </div>
          <AdSlot />
        </div>
      </section>
    </>
  );
}
