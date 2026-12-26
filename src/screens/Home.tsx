import { FormEvent } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { EnergyWave } from '../components/EnergyWave';
import { Page } from '../components/Page';
import { ExplicitToggle, LengthSlider } from '../components/Settings';
import { EMPTY_PREFS, usePlaylists } from '../lib/session';

const IDEAS = [
  'Rainy night drive, slow R&B, nothing too sad',
  '90s Bollywood for cooking with my parents',
  'Instrumental focus music that never gets boring',
  'Afrobeats that build up for a house party',
];

export const Home = () => {
  const navigate = useNavigate();
  const { prefs, update, history, forget } = usePlaylists();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // A quick request stands alone; earlier step-by-step answers would skew it.
    const { prompt, songCount, allowExplicit } = prefs;
    update({ ...EMPTY_PREFS, prompt: prompt.trim(), songCount, allowExplicit });
    navigate('/making');
  };

  return (
    <Page>
      <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight text-cream sm:text-6xl">
        What do you want to hear?
      </h1>
      <p className="mt-4 max-w-xl text-lg text-cream-soft/85">
        Describe a mood, a moment or a sound. MewFlo writes the playlist, checks that every song is real, and sends it to
        Spotify or YouTube Music.
      </p>

      <form onSubmit={submit} className="on-cream mt-8 rounded-[2rem] bg-cream p-5 text-bark sm:p-8">
        <label htmlFor="prompt" className="sr-only">
          Describe your playlist
        </label>
        <textarea
          id="prompt"
          rows={3}
          maxLength={600}
          value={prefs.prompt}
          onChange={(event) => update({ prompt: event.target.value })}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && prefs.prompt.trim()) submit(event);
          }}
          placeholder="Songs for the last hour of a long road trip, windows down"
          className="field resize-none text-lg sm:text-xl"
        />
        <div className="mt-3 flex flex-wrap gap-2">
          {IDEAS.map((idea) => (
            <button key={idea} type="button" className="chip py-2 text-left text-sm" onClick={() => update({ prompt: idea })}>
              {idea}
            </button>
          ))}
        </div>
        <div className="mt-5 grid items-center gap-x-8 gap-y-1 sm:grid-cols-[1fr_auto]">
          <LengthSlider prefs={prefs} update={update} />
          <ExplicitToggle prefs={prefs} update={update} />
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
          <button type="submit" className="btn-bark min-h-12 px-7 text-lg" disabled={!prefs.prompt.trim()}>
            Make my playlist
          </button>
          <Link to="/create" className="inline-flex min-h-11 items-center gap-2 font-semibold underline-offset-4 hover:underline">
            Start from songs and artists <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </form>

      {history.length > 0 && (
        <section className="mt-12">
          <h2 className="text-xl font-bold text-cream">Your playlists</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {history.map((playlist) => (
              <li key={playlist.id} className="relative">
                <Link
                  to={`/playlist/${playlist.id}`}
                  className="flex items-center gap-4 rounded-2xl bg-forest-lift p-4 pr-12 transition-colors hover:bg-forest-lift/70"
                >
                  <EnergyWave energies={playlist.tracks.slice(0, 12).map((t) => t.energy)} className="h-10 w-16 shrink-0 text-sage" />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-cream">{playlist.title}</span>
                    <span className="block text-sm text-cream-soft/70">{playlist.tracks.length} songs</span>
                  </span>
                </Link>
                <button
                  type="button"
                  aria-label={`Delete ${playlist.title}`}
                  onClick={() => forget(playlist.id)}
                  className="absolute right-1 top-1/2 -translate-y-1/2 p-3 text-cream-soft/60 hover:text-cream"
                >
                  <X size={18} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Page>
  );
};
