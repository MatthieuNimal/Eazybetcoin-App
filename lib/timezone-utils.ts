/**
 * Get the current date in Europe/Paris timezone as YYYY-MM-DD
 * Uses en-CA locale which returns ISO format directly (YYYY-MM-DD)
 */
export function getParisDate(): string {
  const parisDate = new Date().toLocaleString('en-CA', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });

  return parisDate.split(',')[0];
}

/**
 * Get yesterday's date in Europe/Paris timezone as YYYY-MM-DD
 * Calculates yesterday based on current Paris date to avoid timezone bugs
 */
export function getParisYesterday(): string {
  // Get today in Paris
  const parisTime = new Date().toLocaleString('en-US', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  // Parse the date (format: MM/DD/YYYY)
  const [month, day, year] = parisTime.split('/');
  const parisDate = new Date(Date.UTC(parseInt(year), parseInt(month) - 1, parseInt(day)));

  // Subtract one day
  parisDate.setUTCDate(parisDate.getUTCDate() - 1);

  // Format as YYYY-MM-DD
  return parisDate.toISOString().split('T')[0];
}

export function getTimeUntilMidnightParis(): { hours: number; minutes: number; seconds: number } {
  const now = new Date();

  const parisTime = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));

  const nextMidnight = new Date(parisTime);
  nextMidnight.setHours(24, 0, 0, 0);

  const diff = nextMidnight.getTime() - parisTime.getTime();

  const hours = Math.floor(diff / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((diff % (1000 * 60)) / 1000);

  return { hours, minutes, seconds };
}
