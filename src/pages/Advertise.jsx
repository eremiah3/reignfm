import Form from '../components/Form';
import PageHero, { Journey } from '../components/PageHero';
import usePageMeta from '../hooks/usePageMeta';

const OPTIONS = [
  ['Brand partnerships', 'Long-term collaborations where your brand and REIGNFM share an audience, a voice and a story.'],
  ['Sponsored content', 'Stories and features written with your brand in mind, published in our News and Entertainment sections and clearly labelled.'],
  ['Promotional campaigns', 'Time-limited campaigns for launches, events and releases, planned around what you want to achieve.'],
  ['Digital advertising', 'Placements across the REIGNFM website and player, designed to sit naturally in the experience.'],
];
const FIELDS = [
  { name: 'name', label: 'Full name', required: true, max: 120 },
  { name: 'company', label: 'Company', required: true },
  { name: 'email', label: 'Email', type: 'email', required: true },
  { name: 'phone', label: 'Phone', max: 40 },
  { name: 'enquiryType', label: 'Enquiry type', required: true, max: 60, options: OPTIONS.map(([t]) => t).concat('Something else') },
  { name: 'message', label: 'Tell us about your plans', type: 'textarea', required: true },
];

export default function Advertise() {
  usePageMeta('Advertise | REIGNFM', 'Partner with REIGNFM through sponsorships, campaigns and digital advertising.');
  return (
    <>
      <PageHero
        eyebrow="Make a meaningful connection"
        title="Build something together."
        description="Bring your brand into a culture shaped by the sounds we grew up with and the ideas moving us forward."
        image="advertise-hero"
        alt="A live event with an audience and stage lights"
      />
      <div className="page">
        <div className="split">
          <div>{OPTIONS.map(([t, d]) => <div className="row2" key={t}><h2>{t}</h2><p>{d}</p></div>)}</div>
          <div>
            <h2 className="sub">Partnership enquiry</h2>
            <Form collection="partnershipEnquiries" fields={FIELDS} button="Send enquiry" success="Enquiry received. We will review it and get back to you." />
          </div>
        </div>
      </div>
      <Journey
        past="Our roots are in the shared moments that radio and music create between people and communities."
        future="We welcome partners who want to support the next chapter of African music and culture with thoughtful campaigns."
      />
    </>
  );
}
