import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { ChevronDown, Instagram, Menu, Radio, Twitter, X, Youtube } from 'lucide-react';
import { PlayerProvider } from './context/PlayerContext';
import { RadioScheduleProvider } from './context/RadioScheduleContext';
import { MiniPlayer } from './components/Player';
import { NAV, SOCIAL } from './config/site';
import Home from './pages/Home';
import Listen from './pages/Listen';
import Discover from './pages/Discover';
import Articles from './pages/Articles';
import Community from './pages/Community';
import About from './pages/About';
import Advertise from './pages/Advertise';
import Contact from './pages/Contact';
import AdminSchedule from './pages/AdminSchedule';
import WorldIntro from './components/WorldIntro';
import './styles/global.css';
import './styles/home.css';
import './styles/player.css';
import './styles/pages.css';

const Logo = ({ to }) => <Link to={to} className="logo" aria-label="REIGNFM home"><Radio aria-hidden="true" /><span>REIGN<b>FM</b></span></Link>;

function Header() {
  const [open, setOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState({});
  const menuRef = useRef(null);
  const burgerRef = useRef(null);
  const { pathname } = useLocation();
  const closeMenu = () => {
    if (open) burgerRef.current?.focus();
    setOpen(false);
    setExpandedGroups({});
  };
  useEffect(() => { closeMenu(); window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    const firstLink = menuRef.current?.querySelector('a[href]');
    firstLink?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') {
        closeMenu();
        return;
      }
      if (e.key !== 'Tab') return;
      const focusable = [
        ...(menuRef.current?.querySelectorAll('a[href], button:not([disabled])') || []),
        burgerRef.current,
      ].filter((element) => element && element.getClientRects().length > 0);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);
  return (
    <header className="hdr">
      <Logo to="/" />
      <div className={`mobile-nav-scrim${open ? ' is-open' : ''}`} aria-hidden="true" onClick={closeMenu} />
      <nav ref={menuRef} id="main-nav" className={open ? 'open' : ''} aria-label="Main">
        {NAV.map((n) => {
          if (!n.children) return <NavLink key={n.to} to={n.to} end={n.end} onClick={closeMenu}>{n.label}</NavLink>;
          const submenuId = `nav-sub-${n.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
          const expanded = Boolean(expandedGroups[n.to]);
          return (
            <div className={`nav-group${expanded ? ' nav-group--expanded' : ''}`} key={n.to}>
              <div className="nav-group-heading">
                <NavLink to={n.to} end={n.end} onClick={closeMenu}>{n.label}</NavLink>
                <button
                  type="button"
                  className="nav-disclosure"
                  aria-label={`${expanded ? 'Hide' : 'Show'} ${n.label} links`}
                  aria-expanded={expanded}
                  aria-controls={submenuId}
                  onClick={() => setExpandedGroups((groups) => ({ ...groups, [n.to]: !groups[n.to] }))}
                ><ChevronDown aria-hidden="true" /></button>
              </div>
              <div id={submenuId} className={`nav-sub${expanded ? ' is-open' : ''}`} aria-label={`${n.label} links`}>
                {n.children.map((child) => <NavLink key={child.to} to={child.to} onClick={closeMenu}>{child.label}</NavLink>)}
              </div>
            </div>
          );
        })}
        <NavLink className="mobile-listen" to="/listen" onClick={closeMenu}><Radio aria-hidden="true" />Listen now</NavLink>
      </nav>
      <div className="hdr-right">
        <Link className="pill pill--sm" to="/listen"><Radio />Listen now</Link>
        <button
          ref={burgerRef}
          type="button"
          className="burger"
          aria-expanded={open}
          aria-controls="main-nav"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => open ? closeMenu() : setOpen(true)}
        >{open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}</button>
      </div>
    </header>
  );
}

function Footer() {
  const icons = [['youtube', Youtube], ['instagram', Instagram], ['x', Twitter]].filter(([k]) => SOCIAL[k]);
  return (
    <footer className="ftr">
      <div className="ftr-top">
        <div><Logo to="/" /><p>Not just radio. A culture in motion.</p></div>
        <nav aria-label="Footer">
          {NAV.map((n) => (
            <div className="ftr-nav-group" key={n.to}>
              <Link to={n.to}>{n.label}</Link>
              {n.children && <div className="ftr-nav-sub">{n.children.map((child) => <Link key={child.to} to={child.to}>{child.label}</Link>)}</div>}
            </div>
          ))}
        </nav>
        <div className="social">{icons.map(([k, Icon]) => <a key={k} href={SOCIAL[k]} aria-label={k} target="_blank" rel="noreferrer"><Icon /></a>)}</div>
      </div>
      <p className="copy">© {new Date().getFullYear()} REIGNFM. All rights reserved.</p>
    </footer>
  );
}

function NotFound() {
  useEffect(() => { document.title = 'Page not found | REIGNFM'; }, []);
  return (
    <section className="lost">
      <h1>This page isn’t on the dial.</h1>
      <p>The link may be broken or the page may have moved. Your music is still playing.</p>
      <Link className="pill" to="/">Back to home</Link>
    </section>
  );
}

function shouldShowWorldIntro() {
  try {
    return localStorage.getItem('rfm:world-intro-complete') !== '1'
      && sessionStorage.getItem('rfm:world-intro-seen') !== '1';
  } catch {
    return false;
  }
}

function AppExperience() {
  const [showWorldIntro, setShowWorldIntro] = useState(shouldShowWorldIntro);
  const completeWorldIntro = useCallback(() => {
    try {
      sessionStorage.setItem('rfm:world-intro-seen', '1');
      localStorage.setItem('rfm:world-intro-complete', '1');
    } catch (error) {
      console.warn('The REIGNFM introduction could not be remembered for this browser.', error);
    }
    setShowWorldIntro(false);
  }, []);

  return (
    <RadioScheduleProvider>
      <PlayerProvider>
        <Header />
        <main>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/listen" element={<Listen />} />
            <Route path="/discover" element={<Discover />} />
            <Route path="/news" element={<Articles section="news" />} />
            <Route path="/news/top-stories" element={<Articles section="top-stories" />} />
            <Route path="/news/entertainment" element={<Articles section="entertainment" />} />
            <Route path="/news/culture-lifestyle" element={<Articles section="culture-lifestyle" />} />
            <Route path="/news/technology" element={<Articles section="technology" />} />
            <Route path="/news/business-economy" element={<Articles section="business-economy" />} />
            <Route path="/news/sports" element={<Articles section="sports" />} />
            <Route path="/news/people-society" element={<Articles section="people-society" />} />
            <Route path="/news/world-news" element={<Articles section="world-news" />} />
            <Route path="/news/:slug" element={<Navigate to="/news" replace />} />
            <Route path="/entertainment" element={<Articles section="entertainment" />} />
            <Route path="/entertainment/:slug" element={<Navigate to="/news/entertainment" replace />} />
            <Route path="/community" element={<Community />} />
            <Route path="/about" element={<About />} />
            <Route path="/advertise" element={<Advertise />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/admin/schedule" element={<AdminSchedule />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </main>
        <Footer />
        <MiniPlayer />
        {showWorldIntro && <WorldIntro onComplete={completeWorldIntro} />}
      </PlayerProvider>
    </RadioScheduleProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppExperience />
    </BrowserRouter>
  );
}
