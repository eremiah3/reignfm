
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Radio, SkipForward } from 'lucide-react';
import { Link } from 'react-router-dom';
import '../styles/intro.css';

const delay = (duration) =>
  new Promise((resolve) => window.setTimeout(resolve, duration));

function reducedMotion() {
  return (
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
    false
  );
}

export default function WorldIntro({ onComplete }) {
  const skipButtonRef = useRef(null);
  const activeRef = useRef(true);
  const enteringRef = useRef(false);

  const [phase, setPhase] = useState('orbiting');

  const finish = useCallback(() => {
    if (!activeRef.current) return;

    activeRef.current = false;
    onComplete();
  }, [onComplete]);

  const skip = useCallback(() => finish(), [finish]);

  useEffect(() => {
    activeRef.current = true;
    skipButtonRef.current?.focus();

    const previousBodyOverflow = document.body.style.overflow;
    const previousDocumentOverflow =
      document.documentElement.style.overflow;

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const onKeyDown = (event) => {
      if (event.key === 'Escape') skip();
    };

    document.addEventListener('keydown', onKeyDown);

    return () => {
      activeRef.current = false;
      document.removeEventListener('keydown', onKeyDown);

      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow =
        previousDocumentOverflow;
    };
  }, [skip]);

  const enter = async () => {
    if (phase !== 'orbiting' || enteringRef.current) return;

    enteringRef.current = true;

    const motionIsReduced = reducedMotion();

    setPhase('travelling');

    // Prepare the REIGNFM listening experience.
    await delay(motionIsReduced ? 100 : 1800);

    if (!activeRef.current) return;

    setPhase('connected');

    await delay(motionIsReduced ? 150 : 1100);

    if (!activeRef.current) return;

    finish();
  };

  return (
    <section
      className="world-intro"
      role="dialog"
      aria-modal="true"
      aria-labelledby="world-intro-title"
    >
      <div className="world-intro-visual" aria-hidden="true">
        <div className="world-intro-record">
          <span>
            <Radio />
          </span>
        </div>

        <div className="world-intro-spectrum">
          {Array.from({ length: 48 }, (_, index) => (
            <i
              key={index}
              style={{
                '--bar-height': `${32 + ((index * 37) % 120)}px`,
                '--bar-index': index,
              }}
            />
          ))}
        </div>
      </div>

      <div className="world-intro-shade" />

      <div className="world-intro-top">
        <Link
          className="world-intro-brand"
          to="/"
          aria-label="REIGNFM home"
          onClick={skip}
        >
          <Radio aria-hidden="true" />
          REIGNFM
        </Link>

        <button
          ref={skipButtonRef}
          className="world-intro-skip"
          type="button"
          onClick={skip}
        >
          Skip experience
          <SkipForward aria-hidden="true" />
        </button>
      </div>

      <div className="world-intro-copy" aria-live="polite">
        {phase === 'orbiting' && (
          <>
            <p className="world-intro-kicker">
              REIGNFM · YOUR RADIO EXPERIENCE
            </p>

            <h1 id="world-intro-title">
              FEEL THE
              <br />
              SOUND.
            </h1>

            <p className="world-intro-subtitle">
              MUSIC. CULTURE. GOOD VIBES.
            </p>

            <p className="world-intro-consent">
              Step into REIGNFM — where great music meets unforgettable
              moments. Discover the sounds, stories and energy that keep
              you connected.
            </p>

            <button
              className="world-intro-enter"
              type="button"
              onClick={enter}
            >
              ENTER REIGNFM
              <ArrowRight aria-hidden="true" />
            </button>
          </>
        )}

        {phase === 'travelling' && (
          <>
            <p className="world-intro-kicker">
              PREPARING YOUR EXPERIENCE
            </p>

            <h1 id="world-intro-title">
              FIND YOUR
              <br />
              FREQUENCY.
            </h1>

            <p className="world-intro-location" role="status">
              TUNING INTO THE REIGNFM EXPERIENCE…
            </p>
          </>
        )}

        {phase === 'connected' && (
          <>
            <p className="world-intro-kicker">
              WELCOME TO REIGNFM
            </p>

            <h1 id="world-intro-title">
              YOU ARE
              <br />
              TUNED IN.
            </h1>

            <p className="world-intro-subtitle">
              MUSIC. CULTURE. INSPIRATION.
            </p>
          </>
        )}
      </div>
    </section>
  );
}