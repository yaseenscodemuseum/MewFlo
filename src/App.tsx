import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { SessionProvider } from './lib/session';
import { Home } from './screens/Home';

const Create = lazy(() => import('./screens/Create'));
const Making = lazy(() => import('./screens/Making'));
const Playlist = lazy(() => import('./screens/Playlist'));
const Shared = lazy(() => import('./screens/Shared'));
const Export = lazy(() => import('./screens/Export'));
const Callback = lazy(() => import('./screens/Callback'));
const HowItWorks = lazy(() => import('./screens/HowItWorks'));

const App = () => (
  <SessionProvider>
    <BrowserRouter>
      <Suspense fallback={<div className="min-h-dvh" />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/create" element={<Navigate to="/create/songs" replace />} />
          <Route path="/create/:step" element={<Create />} />
          <Route path="/making" element={<Making />} />
          <Route path="/playlist/:id" element={<Playlist />} />
          <Route path="/shared" element={<Shared />} />
          <Route path="/export/:provider/:id" element={<Export />} />
          <Route path="/callback" element={<Callback />} />
          <Route path="/auth/callback" element={<Callback />} />
          <Route path="/how-it-works" element={<HowItWorks />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  </SessionProvider>
);

export default App;
