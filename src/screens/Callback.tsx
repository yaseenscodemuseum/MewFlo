import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ExportError, finishSignIn } from '../api/oauth';
import * as spotify from '../api/spotify';
import * as youtube from '../api/youtube';
import { Page } from '../components/Page';

// A sign-in code works once, so the exchange must run once per page load even
// when React runs the effect twice.
let exchange: Promise<void> | undefined;

async function redeem() {
  const { provider, code, verifier } = finishSignIn(new URLSearchParams(window.location.search));
  await (provider === 'spotify' ? spotify.redeemCode(code, verifier) : youtube.redeemCode(code));
}

const Callback = () => {
  const navigate = useNavigate();
  const [error, setError] = useState('');

  useEffect(() => {
    exchange ??= redeem();
    let active = true;
    exchange.then(
      () => {
        if (!active) return;
        exchange = undefined;
        sessionStorage.setItem('mewflo_resume', 'yes');
        navigate(sessionStorage.getItem('mewflo_export') ?? '/', { replace: true });
      },
      (reason) => active && setError(reason instanceof ExportError ? reason.message : 'Sign-in did not go through. Start the export again.'),
    );
    return () => {
      active = false;
    };
  }, [navigate]);

  return (
    <Page>
      <h1 className="text-3xl font-extrabold tracking-tight text-cream sm:text-5xl">{error ? 'Sign-in stopped' : 'Signing you in'}</h1>
      {error && (
        <>
          <p className="mt-4 text-lg" role="alert">
            {error}
          </p>
          <Link to={sessionStorage.getItem('mewflo_export') ?? '/'} className="btn-cream mt-8">
            Back to export
          </Link>
        </>
      )}
    </Page>
  );
};

export default Callback;
