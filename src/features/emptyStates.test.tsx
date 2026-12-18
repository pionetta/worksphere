import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { EmptyState } from '@/components/ui/EmptyState'
import { TransactionList } from '@/features/finance/components/TransactionList'
import { CategoryList } from '@/features/finance/components/CategoryList'
import { TaskList } from '@/features/todo/components/TaskList'
import { KanbanBoard } from '@/features/todo/components/KanbanBoard'
import { AttendanceList } from '@/features/attendance/components/AttendanceList'
import { MemberList } from '@/features/attendance/components/MemberList'
import { JournalSection } from '@/features/journal/components/JournalSection'

describe('B7 inviting empty states', () => {
  it('EmptyState renders its primary action and calls the handler', () => {
    const onAction = vi.fn()
    render(
      <EmptyState
        title="Belum ada dompet"
        description="Buat dompet pertama Anda."
        actionLabel="Buat Dompet Pertama"
        onAction={onAction}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Buat Dompet Pertama' }))
    expect(onAction).toHaveBeenCalledTimes(1)
  })

  it('empty transactions offer to record the first transaction', () => {
    const onEmptyAction = vi.fn()
    render(
      <TransactionList
        transactions={[]}
        emptyActionLabel="Catat Transaksi Pertama"
        onEmptyAction={onEmptyAction}
      />
    )

    expect(screen.getByText('Belum ada transaksi')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Catat Transaksi Pertama' }))
    expect(onEmptyAction).toHaveBeenCalledTimes(1)
  })

  it('empty categories open the existing create form', () => {
    render(
      <CategoryList
        categories={[]}
        onAdd={vi.fn().mockResolvedValue(undefined)}
        onEdit={vi.fn().mockResolvedValue(undefined)}
        onRemove={vi.fn().mockResolvedValue(undefined)}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Buat Kategori Pertama' }))
    expect(screen.getByLabelText('Nama Kategori')).toBeInTheDocument()
  })

  it('empty tasks offer to create a task', () => {
    const onAddTask = vi.fn()
    render(<TaskList tasks={[]} onAddTask={onAddTask} />)

    expect(screen.getByText('Belum ada tugas')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Buat Tugas Baru' }))
    expect(onAddTask).toHaveBeenCalledTimes(1)
  })

  it('empty Kanban columns offer to create a task in that column', () => {
    const onAddTask = vi.fn()
    render(
      <KanbanBoard
        tasks={[]}
        subtasksMap={new Map()}
        onSelectTask={vi.fn()}
        onChangeStatus={vi.fn()}
        onAddTask={onAddTask}
      />
    )

    fireEvent.click(screen.getAllByRole('button', { name: 'Buat Tugas' })[0])
    expect(onAddTask).toHaveBeenCalledWith('todo')
  })

  it('empty attendance offers to add the first member', () => {
    const onAddMember = vi.fn()
    render(
      <AttendanceList
        members={[]}
        attendance={[]}
        onStatusChange={vi.fn()}
        onSave={vi.fn()}
        onAddMember={onAddMember}
      />
    )

    expect(screen.getByText('Belum ada anggota')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tambah Anggota Pertama' }))
    expect(onAddMember).toHaveBeenCalledTimes(1)
  })

  it('empty members open the existing create form', () => {
    render(
      <MemberList
        members={[]}
        onAdd={vi.fn().mockResolvedValue(undefined)}
        onEdit={vi.fn().mockResolvedValue(undefined)}
        onToggleActive={vi.fn().mockResolvedValue(undefined)}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Tambah Anggota Pertama' }))
    expect(screen.getByLabelText('Nama Anggota')).toBeInTheDocument()
  })

  it('member list opens its form from an external signal and reports it handled', () => {
    const onOpenAddHandled = vi.fn()
    render(
      <MemberList
        members={[]}
        openAddSignal={1}
        onOpenAddHandled={onOpenAddHandled}
        onAdd={vi.fn().mockResolvedValue(undefined)}
        onEdit={vi.fn().mockResolvedValue(undefined)}
        onToggleActive={vi.fn().mockResolvedValue(undefined)}
      />
    )

    expect(screen.getByLabelText('Nama Anggota')).toBeInTheDocument()
    expect(onOpenAddHandled).toHaveBeenCalledTimes(1)
  })

  it('empty journal offers to add the first entry and opens its form', () => {
    render(
      <JournalSection
        entries={[]}
        onAdd={vi.fn().mockResolvedValue(undefined)}
        onEdit={vi.fn().mockResolvedValue(undefined)}
        onDelete={vi.fn().mockResolvedValue(undefined)}
      />
    )

    expect(screen.getByText('Belum ada catatan atau pencapaian')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tambah Catatan Pertama' }))
    expect(screen.getByText('Catat Refleksi & Pencapaian')).toBeInTheDocument()
  })
})
