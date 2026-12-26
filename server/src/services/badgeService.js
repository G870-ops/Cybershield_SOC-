export const BADGE_CATALOG = {
  FIRST_WATCH: {
    badgeId: 'FIRST_WATCH',
    name: 'First Watch',
    description: 'Completed your inaugural CyberShield SOC defense shift.',
    tier: 'bronze',
  },
  ZERO_BREACH: {
    badgeId: 'ZERO_BREACH',
    name: 'Zero Breach Accuracy',
    description: 'Achieved 100% mitigation accuracy in a winning Solo or Squad mission.',
    tier: 'silver',
  },
  IRON_PERIMETER: {
    badgeId: 'IRON_PERIMETER',
    name: 'Iron Perimeter',
    description: 'Secured victory while holding Global Integrity at 90% or higher.',
    tier: 'gold',
  },
  SPEED_RESPONDER: {
    badgeId: 'SPEED_RESPONDER',
    name: 'Sub-4s Reflex',
    description: 'Contained a live security incident in under 4 seconds.',
    tier: 'silver',
  },
  STREAK_HUNTER: {
    badgeId: 'STREAK_HUNTER',
    name: 'Unbroken Chain',
    description: 'Reached a consecutive mitigation streak of 10 or more threats.',
    tier: 'gold',
  },
  SQUAD_DEFENDER: {
    badgeId: 'SQUAD_DEFENDER',
    name: 'Co-Op Sentinel',
    description: 'Coordinated a successful multiplayer Squad SOC victory.',
    tier: 'silver',
  },
  PHISH_BUSTER: {
    badgeId: 'PHISH_BUSTER',
    name: 'Phish Hook Breaker',
    description: 'Neutralized at least 5 Phishing or AiTM social-engineering attacks.',
    tier: 'bronze',
  },
  INJECTION_SHIELD: {
    badgeId: 'INJECTION_SHIELD',
    name: 'Sanitizer Architect',
    description: 'Neutralized at least 5 combined SQLi and XSS injection threats.',
    tier: 'silver',
  },
  TRAFFIC_WARDEN: {
    badgeId: 'TRAFFIC_WARDEN',
    name: 'Perimeter Warden',
    description: 'Neutralized at least 5 combined DDoS and BruteForce assaults.',
    tier: 'gold',
  },
  CYBER_SENTINEL_PRIME: {
    badgeId: 'CYBER_SENTINEL_PRIME',
    name: 'CyberSentinel Prime',
    description: 'Won an Advanced mission with 85%+ accuracy or reached Level 15.',
    tier: 'cyber',
  },
};

export function evaluateNewBadges({ user, matchOutcome, mode, difficulty, finalIntegrity, playerResult }) {
  const existingIds = new Set((user.badges || []).map((b) => b.badgeId));
  const newlyUnlocked = [];

  const grant = (badgeId) => {
    if (existingIds.has(badgeId) || !BADGE_CATALOG[badgeId]) {
      return;
    }
    existingIds.add(badgeId);
    newlyUnlocked.push({
      ...BADGE_CATALOG[badgeId],
      unlockedAt: new Date(),
    });
  };

  const stats = user.stats || {};
  const cat = stats.categoryStats || {};
  const isVictory = matchOutcome === 'victory';

  if ((stats.missionsPlayed || 0) >= 1) {
    grant('FIRST_WATCH');
  }

  if (isVictory && mode !== 'zen' && playerResult.accuracy === 100 && playerResult.attemptCount > 0) {
    grant('ZERO_BREACH');
  }

  if (isVictory && mode !== 'zen' && finalIntegrity >= 90) {
    grant('IRON_PERIMETER');
  }

  if (playerResult.fastestResponseMs !== null && playerResult.fastestResponseMs <= 4000) {
    grant('SPEED_RESPONDER');
  }

  if ((stats.bestStreak || 0) >= 10) {
    grant('STREAK_HUNTER');
  }

  if (isVictory && mode === 'squad') {
    grant('SQUAD_DEFENDER');
  }

  if ((cat.Phishing?.neutralized || 0) >= 5) {
    grant('PHISH_BUSTER');
  }

  if ((cat.SQLi?.neutralized || 0) + (cat.XSS?.neutralized || 0) >= 5) {
    grant('INJECTION_SHIELD');
  }

  if ((cat.DDoS?.neutralized || 0) + (cat.BruteForce?.neutralized || 0) >= 5) {
    grant('TRAFFIC_WARDEN');
  }

  if (
    (user.level || 1) >= 15 ||
    (isVictory && difficulty === 'Advanced' && playerResult.accuracy >= 85)
  ) {
    grant('CYBER_SENTINEL_PRIME');
  }

  return newlyUnlocked;
}
