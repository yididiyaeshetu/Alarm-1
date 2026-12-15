import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { UserProfile } from '../types/beast';
import { BrandEmblem } from './BrandEmblem';

interface OnboardingScreenProps {
  initialProfile: UserProfile;
  onComplete: (profile: UserProfile) => void;
  onBack?: () => void;
}

const STEP_SUGGESTIONS: Record<number, string[]> = {
  0: ['Become an AI Engineer', 'Launch my startup', 'Top of my class', 'Peak fitness'],
  1: ['A builder shipping real tech', 'A disciplined founder', 'Someone who keeps promises'],
  2: ['Master AI & ML', 'Build daily', 'Win my mornings'],
  3: ['Morning deep work', 'My health', 'My craft'],
  4: ['05:30', '06:00', '06:30', '07:00'],
  5: ['Financial freedom', 'Making family proud', 'Self-respect'],
};

export function OnboardingScreen({ initialProfile, onComplete, onBack }: OnboardingScreenProps) {
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const [form, setForm] = useState<UserProfile>({
    name: initialProfile.name || '',
    biggestGoal: initialProfile.biggestGoal || '',
    futureIdentity: initialProfile.futureIdentity || '',
    currentMission: initialProfile.currentMission || '',
    nonNegotiable: initialProfile.nonNegotiable || '',
    preferredWakeTime: initialProfile.preferredWakeTime || '06:30',
    motivation: initialProfile.motivation || '',
    onboardingCompleted: true,
  });

  const questions = [
    {
      key: 'biggestGoal' as const,
      title: "What's your biggest goal?",
      placeholder: 'e.g., Become an AI Engineer',
      includeName: true,
    },
    {
      key: 'futureIdentity' as const,
      title: 'Who do you want to become?',
      placeholder: 'e.g., A builder shipping real tech',
    },
    {
      key: 'currentMission' as const,
      title: 'What are you working towards?',
      placeholder: 'e.g., Master AI & ML',
    },
    {
      key: 'nonNegotiable' as const,
      title: "What are you NOT giving up on?",
      placeholder: 'e.g., Morning deep work',
    },
    {
      key: 'preferredWakeTime' as const,
      title: 'Preferred wake-up time?',
      isTime: true,
    },
    {
      key: 'motivation' as const,
      title: 'What motivates you most?',
      placeholder: 'e.g., Financial freedom',
    },
  ];

  const current = questions[step];
  const currentVal = form[current.key];
  const progressPct = Math.round(((step + 1) / questions.length) * 100);

  const handleNext = () => {
    if (step === 0 && !form.name.trim()) {
      setError('Drop your name first.');
      return;
    }
    if (!currentVal.trim()) {
      setError('Pick or type an answer.');
      return;
    }
    setError('');
    if (step < questions.length - 1) {
      setStep((s) => s + 1);
    } else {
      onComplete({
        ...form,
        name: form.name.trim(),
        biggestGoal: form.biggestGoal.trim(),
        futureIdentity: form.futureIdentity.trim(),
        currentMission: form.currentMission.trim(),
        nonNegotiable: form.nonNegotiable.trim(),
        motivation: form.motivation.trim(),
        onboardingCompleted: true,
      });
    }
  };

  const handleBack = () => {
    setError('');
    if (step > 0) {
      setStep((s) => s - 1);
    } else if (onBack) {
      onBack();
    }
  };

  return (
    <main className="min-h-screen bg-[#121212] text-white flex flex-col justify-between px-6 py-8">
      <div className="max-w-md w-full mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Back"
            className="min-h-[44px] min-w-[44px] rounded-full bg-[#1E1E1E] border border-white/[0.06] flex items-center justify-center text-white/80 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <BrandEmblem size="sm" />
          <span className="font-mono text-xs text-white/55 tabular-nums">
            {step + 1}/{questions.length}
          </span>
        </div>

        <div className="h-2 w-full rounded-full hashed-progress-track overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#D95F08] to-[#FF8B1F] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      <div className="max-w-md w-full mx-auto my-auto py-8 space-y-6">
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-white">
          {current.title}
        </h1>

        <div className="space-y-4">
          {current.includeName && (
            <div>
              <label htmlFor="beast-name" className="sr-only">
                Your name
              </label>
              <input
                id="beast-name"
                type="text"
                value={form.name}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, name: e.target.value }));
                  if (error) setError('');
                }}
                placeholder="Your name"
                className="w-full min-h-[52px] px-4 rounded-2xl bg-[#1E1E1E] border border-white/[0.08] text-white text-base placeholder:text-white/35 focus:outline-none focus:border-[#F57C14]"
              />
            </div>
          )}

          {current.isTime ? (
            <div>
              <label htmlFor="beast-wake-time" className="sr-only">
                Wake-up time
              </label>
              <input
                id="beast-wake-time"
                type="time"
                value={form.preferredWakeTime}
                onChange={(e) => setForm((prev) => ({ ...prev, preferredWakeTime: e.target.value }))}
                className="w-full min-h-[60px] px-5 rounded-2xl bg-[#1E1E1E] border border-white/[0.08] font-mono text-3xl font-bold text-white tabular-nums focus:outline-none focus:border-[#F57C14]"
              />
            </div>
          ) : (
            <div>
              <label htmlFor={`onboarding-input-${step}`} className="sr-only">
                {current.title}
              </label>
              <input
                id={`onboarding-input-${step}`}
                type="text"
                value={currentVal}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, [current.key]: e.target.value }));
                  if (error) setError('');
                }}
                placeholder={current.placeholder}
                className="w-full min-h-[52px] px-4 rounded-2xl bg-[#1E1E1E] border border-white/[0.08] text-white text-base placeholder:text-white/35 focus:outline-none focus:border-[#F57C14]"
              />
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            {STEP_SUGGESTIONS[step].map((suggestion) => {
              const selected = currentVal === suggestion;
              return (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => {
                    setForm((prev) => ({ ...prev, [current.key]: suggestion }));
                    if (error) setError('');
                  }}
                  className={`min-h-[44px] px-4 py-2 rounded-2xl text-sm font-medium border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#F57C14] text-white border-[#F57C14]'
                      : 'bg-[#1E1E1E] text-white/80 border-white/[0.06] hover:border-white/20'
                  }`}
                >
                  {suggestion}
                </button>
              );
            })}
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-[#F57C14]">
              {error}
            </p>
          )}
        </div>
      </div>

      <div className="max-w-md w-full mx-auto">
        <button
          type="button"
          onClick={handleNext}
          className="w-full min-h-[56px] px-8 py-4 rounded-full bg-[#F57C14] hover:bg-[#ff8a24] active:scale-[0.98] text-white font-semibold text-base transition-all cursor-pointer shadow-lg shadow-[#F57C14]/25"
        >
          {step === questions.length - 1 ? 'Lock it in' : 'Continue'}
        </button>
      </div>
    </main>
  );
}
