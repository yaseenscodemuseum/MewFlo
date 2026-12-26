import { ReactNode } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import type { Preferences } from '../../api/_lib/types.js';
import { suggestArtists, suggestSongs } from '../api/catalog';
import { Page } from '../components/Page';
import { ARCS, Choice, ExplicitToggle, LengthSlider } from '../components/Settings';
import { TagPicker } from '../components/TagPicker';
import { usePlaylists } from '../lib/session';

const GENRES = ['Pop', 'Hip-hop', 'R&B', 'Rock', 'Indie', 'Electronic', 'Jazz', 'Classical', 'Bollywood', 'Punjabi', 'K-pop', 'Afrobeats', 'Latin', 'Lo-fi', 'Metal', 'Country'];
const LANGUAGES = ['English', 'Hindi', 'Punjabi', 'Urdu', 'Tamil', 'Telugu', 'Spanish', 'Korean', 'Japanese', 'Arabic', 'French', 'Portuguese'];
const MOODS = ['Happy', 'Chill', 'Romantic', 'Sad', 'Workout', 'Focus', 'Party', 'Nostalgic', 'Late night', 'Road trip'];

type StepProps = { prefs: Preferences; update: (change: Partial<Preferences>) => void };

const STEPS: { id: string; question: string; hint: string; isEmpty: (p: Preferences) => boolean; body: (props: StepProps) => ReactNode }[] = [
  {
    id: 'songs',
    question: 'Which songs do you love?',
    hint: 'Two or three are enough to set the direction.',
    isEmpty: (p) => !p.songs.length,
    body: ({ prefs, update }) => (
      <>
        <TagPicker label="Song" placeholder="Baby - Justin Bieber" values={prefs.songs} max={10} onChange={(songs) => update({ songs })} suggest={suggestSongs} />
        <label className="mt-5 flex min-h-11 cursor-pointer items-center gap-3">
          <input type="checkbox" className="size-5 accent-bark" checked={prefs.includeSongs} onChange={(e) => update({ includeSongs: e.target.checked })} />
          Put these songs in the playlist
        </label>
      </>
    ),
  },
  {
    id: 'artists',
    question: 'Which artists do you love?',
    hint: 'MewFlo finds more in the same spirit.',
    isEmpty: (p) => !p.artists.length,
    body: ({ prefs, update }) => (
      <TagPicker label="Artist" placeholder="Khalid, Diljit Dosanjh" values={prefs.artists} max={10} onChange={(artists) => update({ artists })} suggest={suggestArtists} />
    ),
  },
  {
    id: 'genres',
    question: 'What genres do you enjoy?',
    hint: 'Pick a few, or type something more specific.',
    isEmpty: (p) => !p.genres.length,
    body: ({ prefs, update }) => (
      <TagPicker label="Genre" placeholder="Shoegaze" values={prefs.genres} max={10} onChange={(genres) => update({ genres })} presets={GENRES} />
    ),
  },
  {
    id: 'languages',
    question: 'What languages should it be in?',
    hint: 'Skip this for any language.',
    isEmpty: (p) => !p.languages.length,
    body: ({ prefs, update }) => (
      <TagPicker label="Language" placeholder="Swahili" values={prefs.languages} max={6} onChange={(languages) => update({ languages })} presets={LANGUAGES} />
    ),
  },
  {
    id: 'mood',
    question: "What's the mood?",
    hint: 'Choose a feeling, or describe the moment.',
    isEmpty: (p) => !p.moods.length && !p.prompt,
    body: ({ prefs, update }) => (
      <>
        <TagPicker label="Mood" placeholder="Bittersweet" values={prefs.moods} max={8} onChange={(moods) => update({ moods })} presets={MOODS} />
        <label htmlFor="moment" className="mb-2 mt-6 block font-semibold">
          Anything else?
        </label>
        <textarea id="moment" rows={2} maxLength={600} className="field resize-none" value={prefs.prompt} onChange={(e) => update({ prompt: e.target.value })} placeholder="For the walk home after the last exam" />
      </>
    ),
  },
  {
    id: 'finish',
    question: 'How should it play?',
    hint: 'These are good defaults, so change only what matters.',
    isEmpty: () => false,
    body: ({ prefs, update }) => (
      <div className="space-y-6">
        <LengthSlider prefs={prefs} update={update} />
        <Choice label="Energy" options={ARCS} value={prefs.arc} onChange={(arc) => update({ arc })} />
        <Choice
          label="Discovery"
          options={[
            { value: 'familiar', label: 'Songs I know' },
            { value: 'balanced', label: 'A mix' },
            { value: 'adventurous', label: 'Surprise me' },
          ]}
          value={prefs.discovery}
          onChange={(discovery) => update({ discovery })}
        />
        <ExplicitToggle prefs={prefs} update={update} />
      </div>
    ),
  },
];

const Create = () => {
  const { step } = useParams();
  const navigate = useNavigate();
  const { prefs, update } = usePlaylists();
  const index = STEPS.findIndex((s) => s.id === step);
  if (index < 0) return <Navigate to="/create/songs" replace />;

  const current = STEPS[index];
  const last = index === STEPS.length - 1;
  const nothingYet = STEPS.slice(0, -1).every((s) => s.isEmpty(prefs));

  const next = () => {
    if (!last) return navigate(`/create/${STEPS[index + 1].id}`);
    update({ refine: undefined, avoid: [] });
    navigate('/making');
  };

  return (
    <Page key={current.id}>
      <p className="text-sage">
        Step {index + 1} of {STEPS.length}
      </p>
      <h1 className="mt-1 text-3xl font-extrabold leading-tight tracking-tight text-cream sm:text-5xl">{current.question}</h1>
      <p className="mt-2 text-lg text-cream-soft/85">{current.hint}</p>
      <div className="on-cream mt-6 rounded-[2rem] bg-cream p-5 text-bark sm:p-8">{current.body({ prefs, update })}</div>
      <div className="mt-6 flex items-center justify-between gap-4">
        <button type="button" className="btn-line" onClick={() => navigate(index ? `/create/${STEPS[index - 1].id}` : '/')}>
          Back
        </button>
        <button type="button" className="btn-cream px-7" onClick={next} disabled={last && nothingYet}>
          {last ? 'Make my playlist' : current.isEmpty(prefs) ? 'Skip' : 'Next'}
        </button>
      </div>
      {last && nothingYet && <p className="mt-3 text-right text-cream-soft/85">Answer at least one question first.</p>}
    </Page>
  );
};

export default Create;
