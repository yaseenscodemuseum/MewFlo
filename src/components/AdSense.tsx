import { useEffect } from 'react';

const SLOT = import.meta.env.VITE_ADSENSE_SLOT;

/** Shows nothing until a real ad unit is set in VITE_ADSENSE_SLOT. */
const AdSense = () => {
  useEffect(() => {
    if (SLOT) (window.adsbygoogle ??= []).push({});
  }, []);

  if (!SLOT) return null;
  return (
    <ins
      className="adsbygoogle mt-10 block"
      data-ad-client="ca-pub-8678304253364241"
      data-ad-slot={SLOT}
      data-ad-format="auto"
      data-full-width-responsive="true"
    />
  );
};

export default AdSense;
