import { AlarmClock, Award, Flame, Home, Mic, Settings } from 'lucide-react';
import type { AppScreen } from '../types/beast';

interface NavigationShellProps {
  activeScreen: AppScreen;
  onNavigate: (screen: AppScreen) => void;
  onTestAlarm: () => void;
  children: React.ReactNode;
}

export function NavigationShell({
  activeScreen,
  onNavigate,
  onTestAlarm,
  children,
}: NavigationShellProps) {
  const navItems: Array<{ id: AppScreen; label: string; mobileLabel: string; icon: typeof Home }> = [
    { id: 'dashboard', label: 'Dashboard', mobileLabel: 'Home', icon: Home },
    { id: 'alarms', label: 'Alarms', mobileLabel: 'Alarms', icon: AlarmClock },
    { id: 'memos', label: 'Voice Memos', mobileLabel: 'Memos', icon: Mic },
    { id: 'ranks', label: 'Ranks & Stats', mobileLabel: 'Ranks', icon: Award },
    { id: 'settings', label: 'Settings', mobileLabel: 'Settings', icon: Settings },
  ];

  const isRanksOrStats = activeScreen === 'ranks' || activeScreen === 'stats';

  return (
    <div className="min-h-screen bg-[#121212] text-[#F5F5F5] flex flex-col">
      <header className="sticky top-0 z-30 h-[54px] md:h-16 bg-[#121212]/90 backdrop-blur-md border-b border-white/[0.06] px-4 sm:px-8">
        <div className="max-w-5xl mx-auto h-full flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="font-display text-base sm:text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            WAKE THE BEAST
          </button>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
            {navItems.map((item) => {
              const isActive =
                item.id === 'ranks' ? isRanksOrStats : activeScreen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`py-1.5 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    isActive
                      ? 'text-white border-[#D6A84F]'
                      : 'text-white/50 border-transparent hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onTestAlarm}
              className="min-h-[40px] px-4 py-2 rounded-full bg-gradient-to-r from-[#FF8B1F] to-[#F57C14] ring-1 ring-[#F3CF7A]/35 hover:brightness-110 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer"
            >
              <Flame className="w-4 h-4" aria-hidden="true" />
              <span>Test Alarm</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 pb-24 md:pb-12">
        {children}
      </main>

      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#161616]/95 backdrop-blur-md border-t border-white/[0.08] grid grid-cols-5 items-center px-2"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.id === 'ranks' ? isRanksOrStats : activeScreen === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                isActive ? 'text-[#D6A84F]' : 'text-white/50 hover:text-white'
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span className="text-[11px] font-medium leading-none whitespace-nowrap">
                {item.mobileLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
