import { Link } from 'react-router-dom';
import { Page } from '../components/Page';

const PARTS = [
  ['You describe it', 'Write a sentence, or answer a few questions about songs, artists, genres and mood. Everything is optional except having something to go on.'],
  ['An AI proposes songs', 'It suggests more songs than you asked for, so there are spares. If one AI is busy, another takes over.'],
  ['MewFlo checks them', "Each song is looked up in Apple's catalog. Invented songs are thrown out, and so are explicit ones unless you allow them."],
  ['MewFlo arranges them', 'It avoids repeats, mixes up the artists, and orders the songs so the energy rises and falls the way you chose.'],
  ['You take it with you', 'Save it to Spotify or YouTube Music, share a link, or copy the list.'],
];

const HowItWorks = () => (
  <Page>
    <h1 className="text-4xl font-extrabold tracking-tight text-cream sm:text-6xl">How it works</h1>
    <dl className="mt-8 space-y-6">
      {PARTS.map(([title, text]) => (
        <div key={title}>
          <dt className="text-xl font-bold text-cream">{title}</dt>
          <dd className="mt-1 max-w-2xl text-lg text-cream-soft/85">{text}</dd>
        </div>
      ))}
    </dl>
    <h2 className="mt-12 text-xl font-bold text-cream">Your data</h2>
    <p className="mt-1 max-w-2xl text-lg text-cream-soft/85">
      Playlists and sign-ins stay in your browser. What you ask for is sent to the AI that answers it, and song titles are
      sent to Apple to be checked. MewFlo is free and may show ads.
    </p>
    <div className="mt-10 flex flex-wrap gap-3">
      <Link to="/" className="btn-cream">
        Make a playlist
      </Link>
      <a href="https://yaseensportfolio.vercel.app/" target="_blank" rel="noopener noreferrer" className="btn-line">
        Contact
      </a>
    </div>
  </Page>
);

export default HowItWorks;
