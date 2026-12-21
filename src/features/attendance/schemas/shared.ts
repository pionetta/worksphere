import { z } from 'zod'

// ─── Shared Helpers ──────────────────────────────────────────────────────────

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/

export const dateStringSchema = z
  .string()
  .regex(DATE_REGEX, 'Format tanggal harus YYYY-MM-DD.')
  .refine(
    val => {
      const [y, m, d] = val.split('-').map(Number)
      const date = new Date(y, m - 1, d)
      return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d
    },
    { message: 'Tanggal tidak valid.' }
  )

export const optionalDateStringSchema = dateStringSchema.nullable().optional()

// ISO 8601 date-time, e.g. a datetime-local value ("2026-08-25T09:00")
// or a TIMESTAMPTZ value from the server ("2026-08-25T09:00:00.000Z").
// The calendar date and clock time must really exist: 2026-02-31 and
// 25:00 are rejected, not silently rolled over by Date parsing.
const DATE_TIME_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})?$/

export const dateTimeStringSchema = z
  .string()
  .regex(DATE_TIME_REGEX, 'Format tanggal dan waktu tidak valid.')
  .refine(
    val => {
      const match = DATE_TIME_REGEX.exec(val)
      if (!match) return false
      const [, ys, ms, ds, hhs, mms, sss] = match
      const [y, m, d, hh, mm] = [ys, ms, ds, hhs, mms].map(Number)
      const ss = sss === undefined ? undefined : Number(sss)
      const date = new Date(y, m - 1, d)
      const realDate =
        date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d
      return realDate && hh <= 23 && mm <= 59 && (ss === undefined || ss <= 59)
    },
    { message: 'Tanggal dan waktu tidak valid.' }
  )

// Fields backed by TIMESTAMPTZ but filled from a date input accept both
// a plain calendar date and a full date-time.
export const dateOrDateTimeStringSchema = z.union([dateStringSchema, dateTimeStringSchema])

export const positiveIntSchema = z
  .number()
  .int('Nominal harus berupa bilangan bulat.')
  .min(1, 'Nominal harus lebih dari 0.')

export const nonNegativeIntSchema = z
  .number()
  .int('Nominal harus berupa bilangan bulat.')
  .min(0, 'Nominal tidak boleh negatif.')

export const idSchema = z.string().min(1, 'ID tidak valid.')

export const optionalNoteSchema = z
  .string()
  .trim()
  .max(500, 'Catatan terlalu panjang.')
  .nullable()
  .optional()
