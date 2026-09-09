import React from 'react';
import { StickHeroGame } from './components/StickHeroGame';

export default function App() {
  return (
    <main className="min-h-screen w-full bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 flex flex-col items-center justify-center p-2 sm:p-4 text-slate-100">
      <StickHeroGame />
    </main>
  );
}

