import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { TodaySummaryCard, type TodaySummaryProps } from './TodaySummaryCard'

const base: TodaySummaryProps = {
  totalBalance: 1500000,
  showBalance: true,
  tasksDueToday: 3,
  tasksOverdue: 2,
  attendancePresent: 4,
  attendanceTotal: 5,
  attendanceUnrecorded: 1,
  habitsDone: 2,
  habitsTotal: 4,
  canAccessFinance: true,
  canAccessTodo: true,
  canAccessAttendance: true,
}

function renderCard(props: Partial<TodaySummaryProps> = {}) {
  return render(
    <MemoryRouter>
      <TodaySummaryCard {...base} {...props} />
    </MemoryRouter>
  )
}

describe('TodaySummaryCard', () => {
  it('shows seeded balance, task, attendance, and habit counts', () => {
    renderCard()
    expect(screen.getByText('Hari Ini')).toBeInTheDocument()
    expect(screen.getByText(/1\.500\.000/)).toBeInTheDocument()
    expect(screen.getByText('3 hari ini')).toBeInTheDocument()
    expect(screen.getByText('2 terlambat')).toBeInTheDocument()
    expect(screen.getByText('4/5 hadir')).toBeInTheDocument()
    expect(screen.getByText('1 belum tercatat')).toBeInTheDocument()
    expect(screen.getByText('2/4 selesai')).toBeInTheDocument()
    expect(screen.getByText('2 lagi hari ini')).toBeInTheDocument()
  })

  it('each tile links to its page', () => {
    renderCard()
    expect(screen.getByLabelText(/Total saldo/)).toHaveAttribute('href', '/app/finance')
    expect(screen.getByLabelText(/Tugas jatuh tempo/)).toHaveAttribute('href', '/app/todo')
    expect(screen.getByLabelText(/Absensi hari ini/)).toHaveAttribute('href', '/app/attendance')
    expect(screen.getByLabelText(/Kebiasaan hari ini/)).toHaveAttribute('href', '/app/todo')
  })

  it('empty state reads clearly', () => {
    renderCard({
      totalBalance: 0, tasksDueToday: 0, tasksOverdue: 0,
      attendancePresent: 0, attendanceTotal: 0, attendanceUnrecorded: 0,
      habitsDone: 0, habitsTotal: 0,
    })
    expect(screen.getByText('0 hari ini')).toBeInTheDocument()
    expect(screen.getByText('Tidak ada yang terlambat')).toBeInTheDocument()
    expect(screen.getByText('Belum ada anggota')).toBeInTheDocument()
    expect(screen.getByText('Belum ada kebiasaan')).toBeInTheDocument()
  })

  it('hides balance and respects permissions', () => {
    renderCard({ showBalance: false, canAccessFinance: false })
    expect(screen.queryByLabelText(/Total saldo/)).not.toBeInTheDocument()
    expect(screen.queryByText(/1\.500\.000/)).not.toBeInTheDocument()
  })
})
