import { BrandEmblem } from './BrandEmblem';

interface WelcomeScreenProps {
  onStart: () => void;
}

export function WelcomeScreen({ onStart }: WelcomeScreenProps) {
  return (
    <main className="relative min-h-screen bg-[#121212] text-white flex flex-col items-center justify-center px-6 py-12 overflow-hidden">
      {/* Subtle luxury gold & amber ambient sheen */}
      <div
        aria-hidden="true"
        className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[420px] h-[420px] rounded-full bg-gradient-to-br from-[#F3CF7A]/18 via-[#F57C14]/14 to-transparent blur-3xl pointer-events-none"
      />

      <div className="relative z-10 w-full max-w-sm flex flex-col items-center text-center">
        {/* Luxury gold-rimmed logo */}
        <div className="relative mb-14 flex items-center justify-center">
          <div
            aria-hidden="true"
            className="absolute -inset-3 rounded-[2rem] bg-gradient-to-br from-[#F3CF7A]/30 via-[#D6A84F]/12 to-transparent blur-xl pointer-events-none"
          />
          <div className="relative p-[2px] rounded-[1.75rem] bg-gradient-to-br from-[#F3CF7A] via-[#D6A84F]/70 to-[#F57C14]/40 shadow-2xl shadow-[#D6A84F]/20">
            <BrandEmblem size="lg" className="rounded-[1.6rem]" />
          </div>
        </div>

        {/* One hard Gen Z slang */}
        <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.05] text-white mb-10">
          Bed ain&apos;t your future. Lock in.
        </h1>

        {/* Luxury orange + gold highlight CTA */}
        <button
          type="button"
          onClick={onStart}
          className="w-full min-h-[56px] px-8 py-4 rounded-full bg-gradient-to-r from-[#FF8B1F] via-[#F57C14] to-[#D95F08] ring-1 ring-[#F3CF7A]/40 hover:brightness-110 active:scale-[0.98] text-white font-semibold text-base transition-all cursor-pointer shadow-xl shadow-[#F57C14]/30 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D6A84F]"
        >
          Let&apos;s get started
        </button>
      </div>
    </main>
  );
}
