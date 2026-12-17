/** Jadwal tayang iklan. Tanggal berformat YYYY-MM-DD (waktu setempat), batas awal dan akhir inklusif. */
export interface AdSchedule {
  startDate?: string;
  endDate?: string;
}

export type ScheduleStatus = 'active' | 'upcoming' | 'expired';

function parseLocalDate(value: string | undefined, endOfDay: boolean): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
  if (!match) return null;
  const [, y, m, d] = match;
  return endOfDay
    ? new Date(Number(y), Number(m) - 1, Number(d), 23, 59, 59, 999)
    : new Date(Number(y), Number(m) - 1, Number(d), 0, 0, 0, 0);
}

export function getScheduleStatus(
  schedule: AdSchedule | undefined,
  now: Date = new Date(),
): ScheduleStatus {
  const start = parseLocalDate(schedule?.startDate, false);
  const end = parseLocalDate(schedule?.endDate, true);
  if (start && now < start) return 'upcoming';
  if (end && now > end) return 'expired';
  return 'active';
}

export const SCHEDULE_STATUS_LABELS: Record<ScheduleStatus, string> = {
  active: 'Tayang',
  upcoming: 'Terjadwal',
  expired: 'Berakhir',
};

/** Mengembalikan pesan error bila tanggal akhir lebih awal dari tanggal mulai. */
export function validateSchedule(schedule: AdSchedule): string | null {
  const start = parseLocalDate(schedule.startDate, false);
  const end = parseLocalDate(schedule.endDate, true);
  if (schedule.startDate && !start) return 'Tanggal mulai tidak valid.';
  if (schedule.endDate && !end) return 'Tanggal selesai tidak valid.';
  if (start && end && end < start) return 'Tanggal selesai tidak boleh sebelum tanggal mulai.';
  return null;
}
