import { ReactNode } from 'react';
import type { Curated } from '../../api/_lib/types.js';
import { EnergyWave } from './EnergyWave';

/** The cream header card that acts as the playlist's cover. */
export const Sleeve = ({ playlist, children }: { playlist: Curated; children?: ReactNode }) => (
  <section className="on-cream overflow-hidden rounded-[2rem] bg-cream text-bark">
    <div className="p-6 sm:p-10">
      <h1 className="break-words text-4xl font-extrabold leading-[1.05] tracking-tight text-bark-deep sm:text-6xl">{playlist.title}</h1>
      {playlist.description && <p className="mt-3 max-w-xl text-lg">{playlist.description}</p>}
      <p className="mt-2">{playlist.tracks.length} songs</p>
      {children}
    </div>
    <EnergyWave energies={playlist.tracks.map((t) => t.energy)} className="h-24 px-6 text-bark sm:h-32 sm:px-10" />
  </section>
);
