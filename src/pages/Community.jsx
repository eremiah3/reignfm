import { useState } from 'react';
import Form from '../components/Form';
import PageHero, { Journey } from '../components/PageHero';
import usePageMeta from '../hooks/usePageMeta';

const NAME = { name: 'name', label: 'Name', required: true, max: 120 };
const TABS = [
  { id: 'request', label: 'Request a song', collection: 'musicRequests', button: 'Send request',
    intro: 'Tell us what you want to hear and who it is for.',
    success: 'Request received. We review every request before anything is played or shared.',
    fields: [NAME, { name: 'email', label: 'Email', type: 'email' }, { name: 'song', label: 'Song title', required: true }, { name: 'artist', label: 'Artist', required: true }, { name: 'dedication', label: 'Dedication', type: 'textarea', max: 500 }] },
  { id: 'shoutout', label: 'Send a shout-out', collection: 'listenerShoutouts', button: 'Send shout-out',
    intro: 'Say hello to a friend, a family or a whole street.',
    success: 'Shout-out received. We read every message before sharing any of them.',
    fields: [NAME, { name: 'message', label: 'Your message', type: 'textarea', required: true, max: 500 }] },
  { id: 'feedback', label: 'Share feedback', collection: 'listenerFeedback', button: 'Send feedback',
    intro: 'Suggestions and honest opinions help us improve the station.',
    success: 'Thank you. Your feedback has been received.',
    fields: [{ name: 'name', label: 'Name', max: 120 }, { name: 'message', label: 'Your feedback', type: 'textarea', required: true }] },
];

export default function Community() {
  usePageMeta('Community | REIGNFM', 'Request a song, send a shout-out or share feedback with REIGNFM.');
  const [id, setId] = useState('request');
  const tab = TABS.find((t) => t.id === id);
  return (
    <>
      <PageHero
        eyebrow="Your voice belongs on the dial"
        title="The music brings us together."
        description="From the songs we remember to the ones we are discovering, this station is better with you in it."
        image="community-hero"
        alt="A crowd sharing a moment at a live concert"
      />
      <div className="page">
        <div className="chips" role="tablist" aria-label="Community forms">
          {TABS.map((t) => <button key={t.id} role="tab" className="chip" aria-selected={id === t.id} onClick={() => setId(t.id)}>{t.label}</button>)}
        </div>
        <div className="split" role="tabpanel">
          <div><h2 className="sub">{tab.label}</h2><p className="muted">{tab.intro} Nothing you send is published automatically.</p></div>
          <Form key={tab.id} collection={tab.collection} fields={tab.fields} button={tab.button} success={tab.success} />
        </div>
      </div>
      <Journey
        past="Requests and shout-outs have always been part of radio: a way to make a broadcast feel close to home."
        future="Your ideas help shape what we play and build. Send a request, share feedback or start a conversation with us."
      />
    </>
  );
}
