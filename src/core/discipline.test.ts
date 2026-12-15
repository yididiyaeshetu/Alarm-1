import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailyMemoScript,
  calculateChallengeXp,
  calculateCurrentStreak,
  calculateLongestStreak,
  computeAchievements,
  determineAlarmStage,
  formatCountdown,
  getBeastLevel,
  getLevelProgress,
  getNextAlarmOccurrence,
  getStageMessages,
  getWeeklyStats,
  verifyStationCode,
} from './discipline';
import { createInitialPushupState, stepPushupTracker } from './pushupDetector';
import type { AlarmConfig, ChallengeRecord, UserProfile } from '../types/beast';

const sampleProfile: UserProfile = {
  name: 'Alex',
  biggestGoal: 'Become an AI Engineer',
  futureIdentity: 'A top-tier engineer building real-world technology',
  currentMission: 'Master AI and Machine Learning',
  nonNegotiable: 'Never skipping morning deep work',
  preferredWakeTime: '06:30',
  motivation: 'Financial independence and making an impact',
  onboardingCompleted: true,
};

test('Beast levels map XP thresholds accurately', () => {
  assert.equal(getBeastLevel(0).level, 1);
  assert.equal(getBeastLevel(0).title, 'The Sleeper');
  assert.equal(getBeastLevel(150).level, 2);
  assert.equal(getBeastLevel(400).title, 'The Grinder');
  assert.equal(getBeastLevel(800).title, 'The Disciplined');
  assert.equal(getBeastLevel(1400).title, 'The Beast');
  assert.equal(getBeastLevel(2200).title, 'The Unstoppable');
  assert.equal(getBeastLevel(5000).level, 6);
});

test('Level progress computes percentage and remaining XP', () => {
  const prog = getLevelProgress(275);
  assert.equal(prog.current.level, 2);
  assert.equal(prog.next?.level, 3);
  assert.equal(prog.percent, 50);
  assert.equal(prog.xpNeededForNext, 125);

  const maxProg = getLevelProgress(2500);
  assert.equal(maxProg.percent, 100);
  assert.equal(maxProg.next, null);
});

test('Streak calculation tracks consecutive days and handles missed days gracefully', () => {
  const makeRec = (dateISO: string): ChallengeRecord => ({
    id: dateISO,
    dateISO,
    completedAtISO: `${dateISO}T06:35:00`,
    alarmTime: '06:30',
    stageReached: 1,
    xpEarned: 140,
    movementType: 'pushups',
    movementCount: 5,
  });

  const history = [
    makeRec('2026-12-10'),
    makeRec('2026-12-12'),
    makeRec('2026-12-13'),
    makeRec('2026-12-14'),
  ];

  assert.equal(calculateCurrentStreak(history, '2026-12-14'), 3);
  assert.equal(calculateCurrentStreak(history, '2026-12-15'), 3);
  assert.equal(calculateCurrentStreak(history, '2026-12-16'), 0);
  assert.equal(calculateLongestStreak(history), 3);
});

test('Alarm stage escalation triggers at 2m and +5m (420s) boundaries', () => {
  assert.equal(determineAlarmStage(0), 1);
  assert.equal(determineAlarmStage(119), 1);
  assert.equal(determineAlarmStage(120), 2);
  assert.equal(determineAlarmStage(419), 2);
  assert.equal(determineAlarmStage(420), 3);
  assert.equal(determineAlarmStage(600), 3);
});

test('Next alarm occurrence finds earliest enabled alarm', () => {
  const now = new Date(2026, 11, 14, 14, 0, 0); // Monday Dec 14, 2026 14:00
  const alarms: AlarmConfig[] = [
    {
      id: 'a1',
      label: 'Disabled',
      time: '05:00',
      enabled: false,
      repeatDays: [],
      soundPreset: 'dawn-pulse',
      challengeMode: 'move-only',
      movementType: 'pushups',
      movementTarget: 5,
    },
    {
      id: 'a2',
      label: 'Tuesday Beast',
      time: '06:30',
      enabled: true,
      repeatDays: [2], // Tuesday
      soundPreset: 'savage-horn',
      challengeMode: 'qr-and-move',
      movementType: 'pushups',
      movementTarget: 5,
    },
  ];
  const next = getNextAlarmOccurrence(alarms, now);
  assert.ok(next);
  assert.equal(next.alarm.id, 'a2');
  assert.equal(next.triggerDate.getDate(), 15);
  assert.equal(next.formattedCountdown, '16h 30m 00s');
});

test('Countdown formatting pads hours, minutes, and seconds', () => {
  assert.equal(formatCountdown((1 * 3600 + 5 * 60 + 9) * 1000), '01h 05m 09s');
  assert.equal(formatCountdown(-500), '00h 00m 00s');
});

test('Stage messages embed personalized user goals and Stage 3 shows BROOOOW...', () => {
  const stage2 = getStageMessages(2, sampleProfile);
  assert.match(stage2.subline, /Become an AI Engineer/);
  assert.match(stage2.ttsScript, /get up right now/i);

  const stage3 = getStageMessages(3, sampleProfile);
  assert.equal(stage3.headline, 'BROOOOW...');
  assert.equal(stage3.subline, '');
  assert.match(stage3.ttsScript, /Haha\.\.\. brooo/i);
});

test('Push-up detector requires hands on floor and tracks shoulder down-then-up cycle', () => {
  let state = createInitialPushupState();
  // Lock hands on floor with top shoulder position
  state = stepPushupTracker(
    state,
    { handsMotionRatio: 0.02, handsPresenceRatio: 0.5, shoulderCentroidY: 0.25, shoulderMotionRatio: 0.05 },
    1000
  );
  assert.equal(state.phase, 'up');
  assert.equal(state.handsPlanted, true);

  // Shoulders drop toward floor (depth >= 0.62)
  state = stepPushupTracker(
    state,
    { handsMotionRatio: 0.03, handsPresenceRatio: 0.5, shoulderCentroidY: 0.45, shoulderMotionRatio: 0.2 },
    1400
  );
  assert.equal(state.phase, 'down');
  assert.equal(state.reps, 0);

  // Shoulders press back up (depth <= 0.28) -> 1 rep counted
  state = stepPushupTracker(
    state,
    { handsMotionRatio: 0.02, handsPresenceRatio: 0.5, shoulderCentroidY: 0.24, shoulderMotionRatio: 0.18 },
    1900
  );
  assert.equal(state.phase, 'up');
  assert.equal(state.reps, 1);
});

test('Weekly stats and XP calculation behave deterministically', () => {
  const xp = calculateChallengeXp({ stageReached: 1, currentStreak: 3, completedQr: true });
  assert.equal(xp, 100 + 40 + 30 + 25);

  const weekly = getWeeklyStats(
    [
      {
        id: '1',
        dateISO: '2026-12-14',
        completedAtISO: '2026-12-14T06:32:00',
        alarmTime: '06:30',
        stageReached: 1,
        xpEarned: 195,
        movementType: 'squats',
        movementCount: 5,
      },
    ],
    '2026-12-14'
  );
  assert.equal(weekly.length, 7);
  assert.equal(weekly[6].completed, true);
  assert.equal(weekly[6].xp, 195);
});

test('Achievements unlock based on milestones and QR code verification normalizes input', () => {
  const badges = computeAchievements([], 850, 3);
  const lockBadge = badges.find((b) => b.id === 'three-day-lock');
  const levelFourBadge = badges.find((b) => b.id === 'level-four');
  assert.equal(lockBadge?.unlocked, true);
  assert.equal(levelFourBadge?.unlocked, true);

  assert.equal(verifyStationCode(' beast-up-7492 ', 'BEAST-UP-7492'), true);
  assert.equal(verifyStationCode('wrong', 'BEAST-UP-7492'), false);
});

test('Daily memo script generator adapts tone and embeds user profile goals', () => {
  const hard = buildDailyMemoScript(sampleProfile, 'hard');
  assert.match(hard, /Alex/);
  assert.match(hard, /Become an AI Engineer/);

  const hype = buildDailyMemoScript(sampleProfile, 'hype');
  assert.match(hype, /Master AI and Machine Learning/);

  const laugh = buildDailyMemoScript(sampleProfile, 'male-laugh');
  assert.match(laugh, /Haha/);
  assert.match(laugh, /Never skipping morning deep work/);

  const calm = buildDailyMemoScript(sampleProfile, 'calm');
  assert.match(calm, /Good morning, Alex/);
});
