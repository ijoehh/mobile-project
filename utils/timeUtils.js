export const DEMO_TIME_STORAGE_KEY = '@campusgo_demo_time';

// Convert "HH:MM" string into total minutes since midnight
export function toMinutes(timeStr) {
  const parts = timeStr.split(':');
  const hours = parseInt(parts[0], 10);
  const minutes = parseInt(parts[1], 10);
  return hours * 60 + minutes;
}

// Format a Date object's hours and minutes as "HH:MM"
export function formatTimeHHMM(dateObj) {
  const h = String(dateObj.getHours()).padStart(2, '0');
  const m = String(dateObj.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

// Validate "HH:MM" in 24-hour format (00:00 to 23:59)
export function isValidTimeFormat(timeStr) {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(timeStr.trim());
}

// Return effective minutes since midnight (uses demoTime if set, otherwise real clock)
export function getEffectiveMinutes(demoTime) {
  if (demoTime && isValidTimeFormat(demoTime)) {
    return toMinutes(demoTime.trim());
  }
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}
