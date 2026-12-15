import { useEffect } from 'react';
import { ListenPanel } from '../components/Player';
import WeeklyLineup from '../components/WeeklyLineup';
import PageHero, { Journey } from '../components/PageHero';

export default function Listen() {
  useEffect(() => {
    document.title = 'Listen | REIGNFM';
    document.body.classList.add('body-listen');
    return () => document.body.classList.remove('body-listen');
  }, []);
  return (
    <>
      <PageHero
        eyebrow="The sound of now"
        title="Press play. Stay awhile."
        description="A continuous mix rooted in the records we grew up with and open to the sounds being made next."
        image="listen-hero"
        alt="A live music performance under warm stage lights"
      />
      <ListenPanel />
      <WeeklyLineup />
      <Journey
        past="Radio has always brought songs, stories and people together. Our mix carries that shared listening tradition forward."
        future="Fresh discoveries keep the dial moving. Settle in now and let the next favourite find you."
      />
    </>
  );
}
