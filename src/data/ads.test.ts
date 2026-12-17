import {describe, expect, it} from 'vitest';
import {getScheduleStatus, validateSchedule} from './ads';

const at = (iso: string) => new Date(iso);

describe('getScheduleStatus', () => {
  it('tayang bila tidak ada jadwal', () => {
    expect(getScheduleStatus(undefined)).toBe('active');
    expect(getScheduleStatus({})).toBe('active');
  });

  it('terjadwal sebelum tanggal mulai', () => {
    expect(getScheduleStatus({startDate: '2026-12-20'}, at('2026-12-17T10:00:00'))).toBe('upcoming');
  });

  it('tanggal mulai dan selesai bersifat inklusif', () => {
    expect(getScheduleStatus({startDate: '2026-12-17'}, at('2026-12-17T00:00:01'))).toBe('active');
    expect(getScheduleStatus({endDate: '2026-12-17'}, at('2026-12-17T23:59:00'))).toBe('active');
  });

  it('berakhir setelah tanggal selesai', () => {
    expect(getScheduleStatus({endDate: '2026-12-16'}, at('2026-12-17T00:00:01'))).toBe('expired');
  });
});

describe('validateSchedule', () => {
  it('menolak tanggal selesai sebelum tanggal mulai', () => {
    expect(validateSchedule({startDate: '2026-12-20', endDate: '2026-12-10'})).toMatch(/sebelum/);
  });

  it('menerima rentang yang benar dan jadwal kosong', () => {
    expect(validateSchedule({startDate: '2026-12-10', endDate: '2026-12-20'})).toBeNull();
    expect(validateSchedule({})).toBeNull();
  });

  it('menolak format tanggal yang tidak valid', () => {
    expect(validateSchedule({startDate: 'besok'})).toMatch(/tidak valid/);
  });
});
