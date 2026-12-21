import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { AttendanceList } from './AttendanceList'
import type { Member } from '@/types'

const member: Member = {
  id: 'member-1',
  user_id: 'user-1',
  name: 'Andi',
  note: null,
  is_active: true,
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
}

describe('AttendanceList tanggal mendatang', () => {
  it('menonaktifkan Hadir/Absen dan Semua Hadir, Libur tetap aktif', () => {
    const onStatusChange = vi.fn()
    render(
      <AttendanceList
        members={[member]}
        attendance={[]}
        onStatusChange={onStatusChange}
        onSave={vi.fn()}
        futureDate
      />
    )

    expect(screen.getByText(/Presensi tanggal mendatang belum dapat diisi/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hadir' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Absen' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Semua Hadir' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Libur' })).not.toBeDisabled()
    expect(screen.getByRole('button', { name: 'Semua Libur' })).not.toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'Libur' }))
    expect(onStatusChange).toHaveBeenCalledWith('member-1', 'holiday')
  })

  it('hari ini Hadir/Absen tetap aktif tanpa penjelasan mendatang', () => {
    render(
      <AttendanceList
        members={[member]}
        attendance={[]}
        onStatusChange={vi.fn()}
        onSave={vi.fn()}
      />
    )

    expect(screen.queryByText(/Presensi tanggal mendatang/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hadir' })).not.toBeDisabled()
    expect(screen.getByRole('button', { name: 'Absen' })).not.toBeDisabled()
  })
})
