import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { db } from '@/lib/db'
import {
  loadReminderSettings,
  saveReminderSettings,
  dueReminders,
  runDueReminders,
  DEFAULT_REMINDER_SETTINGS,
} from './reminders'
import { syncAppNotifications, listAppNotifications } from './appNotifications'

const ts = '2026-12-18T00:00:00.000Z'
// Jam lokal 09.00 pada 18 Des 2026.
const morning = new Date(2026, 11, 18, 9, 0, 0)

describe('reminders (C13)', () => {
  beforeEach(async () => {
    localStorage.clear()
    await db.delete()
    await db.open()
    await db.tasks.put({
      id: 't1', user_id: 'me', workspace_id: null, assignee_id: null,
      title: 'Jatuh tempo hari ini', description: null, status: 'todo', priority: 'high',
      category: null, due_date: '2026-12-18', reminder_at: null, completed_at: null,
      created_at: ts, updated_at: ts, deleted_at: null,
    })
  })
  afterEach(async () => {
    await db.delete()
  })

  it('settings persist per user with defaults', () => {
    expect(loadReminderSettings('me')).toEqual(DEFAULT_REMINDER_SETTINGS)
    saveReminderSettings('me', {
      attendanceEnabled: true, attendanceTime: '06:30',
      taskEnabled: true, taskTime: '19:45',
    })
    expect(loadReminderSettings('me')).toEqual({
      attendanceEnabled: true, attendanceTime: '06:30',
      taskEnabled: true, taskTime: '19:45',
    })
    expect(loadReminderSettings('other')).toEqual(DEFAULT_REMINDER_SETTINGS)
  })

  it('due only when enabled, past the chosen time, and not yet fired today', () => {
    const on = { attendanceEnabled: true, attendanceTime: '07:00', taskEnabled: true, taskTime: '08:00' }
    expect(dueReminders(on, {}, morning)).toEqual(['attendance', 'task'])
    expect(dueReminders(on, { attendance: '2026-12-18', task: '2026-12-18' }, morning)).toEqual([])
    expect(dueReminders(on, {}, new Date(2026, 11, 18, 6, 0))).toEqual([])
    expect(dueReminders(DEFAULT_REMINDER_SETTINGS, {}, morning)).toEqual([])
  })

  it('fires once per day into in-app notifications; disabled never fires', async () => {
    // Nonaktif: tidak ada yang menyala.
    expect(await runDueReminders('me', morning)).toEqual([])
    expect(await listAppNotifications('me')).toHaveLength(0)

    saveReminderSettings('me', {
      attendanceEnabled: true, attendanceTime: '07:00',
      taskEnabled: true, taskTime: '08:00',
    })
    expect(await runDueReminders('me', morning)).toEqual(['attendance', 'task'])
    const items = await listAppNotifications('me')
    expect(items).toHaveLength(2)
    expect(items.every(i => i.kind === 'reminder' && !i.is_read)).toBe(true)
    expect(items.find(i => i.entity_id === 'attendance')?.href).toBe('/app/attendance')
    expect(items.find(i => i.entity_id === 'task')?.body).toContain('1 tugas')

    // Pemeriksaan berikutnya hari yang sama tidak menduplikat.
    expect(await runDueReminders('me', new Date(2026, 11, 18, 12, 0))).toEqual([])
    expect(await listAppNotifications('me')).toHaveLength(2)

    // Pull (syncAppNotifications) tidak menghapus pengingat.
    await syncAppNotifications('me', 'me@example.com')
    const after = await listAppNotifications('me')
    expect(after.filter(i => i.kind === 'reminder')).toHaveLength(2)
  })

  it('task reminder waits until a due task exists', async () => {
    await db.tasks.clear()
    saveReminderSettings('me', {
      attendanceEnabled: false, attendanceTime: '07:00',
      taskEnabled: true, taskTime: '08:00',
    })
    expect(await runDueReminders('me', morning)).toEqual([])
    await db.tasks.put({
      id: 't2', user_id: 'me', workspace_id: null, assignee_id: null,
      title: 'Baru ditambah', description: null, status: 'todo', priority: 'low',
      category: null, due_date: '2026-12-17', reminder_at: null, completed_at: null,
      created_at: ts, updated_at: ts, deleted_at: null,
    })
    expect(await runDueReminders('me', new Date(2026, 11, 18, 10, 0))).toEqual(['task'])
  })
})
