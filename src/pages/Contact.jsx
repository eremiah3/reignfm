import { Link } from 'react-router-dom';
import Form from '../components/Form';
import PageHero, { Journey } from '../components/PageHero';
import usePageMeta from '../hooks/usePageMeta';

const FIELDS = [
  { name: 'name', label: 'Full name', required: true, max: 120 },
  { name: 'email', label: 'Email', type: 'email', required: true },
  { name: 'subject', label: 'Subject', required: true },
  { name: 'category', label: 'Enquiry category', required: true, max: 60, options: ['General', 'Feedback', 'Music request', 'Technical issue', 'Other'] },
  { name: 'message', label: 'Message', type: 'textarea', required: true },
];

export default function Contact() {
  usePageMeta('Contact | REIGNFM', 'Send a message to the REIGNFM team.');
  return (
    <>
      <PageHero
        eyebrow="We are listening"
        title="Let's keep the conversation going."
        description="Questions, ideas or something not working? Get in touch and help us shape what REIGNFM becomes."
        image="contact-hero"
        alt="A radio host speaking into a studio microphone"
      />
      <div className="page">
        <div className="contact-links">
          <Link to="/community"><span>Community</span><strong>Request a song or send a shout-out</strong></Link>
          <Link to="/advertise"><span>Advertise</span><strong>Explore partnerships and campaigns</strong></Link>
        </div>
        <div className="split"><div><h2 className="sub">Send us a message</h2><p className="muted">Our story started with a shared love of music. Your questions and ideas help move it forward.</p></div><Form collection="contactMessages" fields={FIELDS} button="Send message" success="Thanks. Your message has been received and the team will read it." /></div>
      </div>
      <Journey
        past="Radio has always been a conversation between a station and its listeners. We want to keep that spirit alive."
        future="Whether you are sharing an idea or asking what is next, your message can help us build a more connected station."
      />
    </>
  );
}
