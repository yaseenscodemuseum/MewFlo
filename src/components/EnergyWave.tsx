/** The playlist's shape: one bar per song, as tall as the song is energetic. */
export const EnergyWave = ({ energies, className = '' }: { energies: number[]; className?: string }) => (
  <div className={`flex items-end gap-[3px] ${className}`} aria-hidden="true">
    {energies.map((energy, i) => (
      <span
        key={i}
        className="flex-1 rounded-t-lg bg-current transition-[height] duration-500 ease-out"
        style={{ height: `${10 + energy * 9}%` }}
      />
    ))}
  </div>
);
