import { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Logo } from './Logo';

const navLink = ({ isActive }: { isActive: boolean }) =>
  `inline-flex min-h-11 items-center px-1 font-medium transition-colors hover:text-cream ${isActive ? 'text-cream' : 'text-cream/70'}`;

export const Page = ({ children, wide = false }: { children: ReactNode; wide?: boolean }) => (
  <div className="flex min-h-dvh flex-col">
    <header className="mx-auto flex w-full max-w-5xl items-center gap-3 px-5 py-4">
      <Logo />
      <Link to="/" className="text-2xl font-extrabold tracking-tight text-cream">
        MewFlo
      </Link>
      <nav className="ml-auto flex gap-5">
        <NavLink to="/how-it-works" className={navLink}>
          How it works
        </NavLink>
      </nav>
    </header>
    <main
      className={`enter mx-auto w-full flex-1 px-5 pb-16 pt-4 sm:pt-8 ${wide ? 'max-w-5xl' : 'max-w-3xl'}`}
    >
      {children}
    </main>
  </div>
);
