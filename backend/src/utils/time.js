import { DateTime } from 'luxon';
import { AppError } from './AppError.js';

const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIanaTimezone(timezone) {
  if (!timezone || typeof timezone !== 'string') return false;
  return DateTime.local().setZone(timezone).isValid;
}

export function parseTimeToMinutes(hhmm) {
  if (!HHMM_REGEX.test(hhmm)) {
    throw new AppError(`Invalid time format "${hhmm}". Expected HH:mm.`, 400, 'INVALID_TIME_FORMAT');
  }
  const [hours, minutes] = hhmm.split(':').map(Number);
  return hours * 60 + minutes;
}

export function getOperatingHoursMinutes(openingTime, closingTime) {
  const openMinutes = parseTimeToMinutes(openingTime);
  const parsedCloseMinutes = parseTimeToMinutes(closingTime);
  const closeMinutes = parsedCloseMinutes === 0 && openMinutes > 0 ? 24 * 60 : parsedCloseMinutes;
  return { openMinutes, closeMinutes };
}

export function minutesToHHMM(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function getLocalDateTime(bookingDate, timeStr, timezone) {
  if (!DATE_REGEX.test(bookingDate)) {
    throw new AppError('Invalid date format. Expected YYYY-MM-DD.', 400, 'INVALID_DATE_FORMAT');
  }
  if (!HHMM_REGEX.test(timeStr)) {
    throw new AppError('Invalid time format. Expected HH:mm.', 400, 'INVALID_TIME_FORMAT');
  }
  const dt = DateTime.fromFormat(`${bookingDate} ${timeStr}`, 'yyyy-MM-dd HH:mm', {
    zone: timezone,
  });
  if (!dt.isValid) {
    throw new AppError('Invalid booking date/time for restaurant timezone.', 400, 'INVALID_DATETIME');
  }
  return dt;
}

/**
 * Returns 0 (Sunday) through 6 (Saturday) in the restaurant's local timezone.
 */
export function getLocalDayOfWeek(bookingDate, timezone) {
  const dt = getLocalDateTime(bookingDate, '12:00', timezone);
  return dt.weekday % 7;
}

/**
 * Computes canonical UTC instants and local endTime for a reservation.
 */
export function computeBookingInstants({
  bookingDate,
  startTime,
  durationMinutes,
  cancellationCutoffMinutes,
  timezone,
}) {
  const startLocal = getLocalDateTime(bookingDate, startTime, timezone);
  const startMinutes = parseTimeToMinutes(startTime);
  const endMinutes = startMinutes + durationMinutes;

  if (endMinutes > 24 * 60) {
    throw new AppError(
      'Reservation cannot extend past midnight for the selected date.',
      400,
      'OUTSIDE_OPERATING_HOURS'
    );
  }

  const endLocal = startLocal.plus({ minutes: durationMinutes });
  const endTime = endLocal.toFormat('HH:mm');
  const startAt = startLocal.toUTC().toJSDate();
  const endAt = endLocal.toUTC().toJSDate();
  const cancellationDeadlineAt = startLocal
    .minus({ minutes: cancellationCutoffMinutes })
    .toUTC()
    .toJSDate();

  return {
    endTime,
    startAt,
    endAt,
    cancellationDeadlineAt,
    startMinutes,
    endMinutes,
  };
}

/**
 * Generates candidate HH:mm start slots within opening/closing hours.
 */
export function generateCandidateStartTimes({
  openingTime,
  closingTime,
  durationMinutes,
  intervalMinutes,
}) {
  const { openMinutes: openMins, closeMinutes: closeMins } = getOperatingHoursMinutes(
    openingTime,
    closingTime
  );
  const slots = [];

  for (let start = openMins; start + durationMinutes <= closeMins; start += intervalMinutes) {
    slots.push(minutesToHHMM(start));
  }

  return slots;
}
