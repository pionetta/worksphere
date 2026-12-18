// ─── Sync Payload Column Whitelist ────────────────────────────────────────────
// Columns that exist in the production Supabase schema (verified 17 Dec 2026),
// plus columns added by migration 20261217000002_phase1_sync_columns.sql
// (debt installment fields, task timeframe). Anything not listed here is
// stripped before a payload reaches PostgREST, so a local-only field can
// never make the whole upsert fail with "column does not exist" (#20).
//
// Migration 20261218000001_remaining_tables_rls.sql (#21) creates the
// remaining tables (habits, habit_logs, recurring_transactions,
// workspaces, workspace_members, wallet_members, wishlists,
// journal_entries) and tasks.workspace_id/assignee_id, so those entities
// are whitelisted with their full column shape below. Until that
// migration is applied to production their sync still fails at the
// table level, but payloads stay clean.

export const ENTITY_COLUMNS: Record<string, readonly string[]> = {
  member: ['id', 'user_id', 'name', 'note', 'is_active', 'created_at', 'updated_at'],
  attendance: [
    'id',
    'user_id',
    'member_id',
    'attendance_date',
    'status',
    'note',
    'created_at',
    'updated_at',
  ],
  wallet: [
    'id',
    'user_id',
    'name',
    'type',
    'initial_balance',
    'note',
    'is_active',
    'created_at',
    'updated_at',
  ],
  category: ['id', 'user_id', 'name', 'type', 'icon', 'is_active', 'created_at', 'updated_at'],
  transaction: [
    'id',
    'user_id',
    'wallet_id',
    'type',
    'amount',
    'category_id',
    'transaction_date',
    'note',
    'transfer_group_id',
    'recurring_occurrence_key',
    'created_at',
    'updated_at',
    'deleted_at',
  ],
  budget: [
    'id',
    'user_id',
    'category_id',
    'amount',
    'month',
    'year',
    'note',
    'created_at',
    'updated_at',
  ],
  savings_goal: [
    'id',
    'user_id',
    'name',
    'target_amount',
    'current_amount',
    'deadline',
    'note',
    'created_at',
    'updated_at',
  ],
  debt: [
    'id',
    'user_id',
    'type',
    'person_name',
    'group_name',
    'amount',
    'paid_amount',
    'due_date',
    'status',
    'is_installment',
    'is_flexible_installment',
    'installment_count',
    'installment_paid_count',
    'installment_amount',
    'installment_schedule',
    'current_bill_amount',
    'installment_due_day',
    'note',
    'created_at',
    'updated_at',
  ],
  task: [
    'id',
    'user_id',
    'title',
    'description',
    'status',
    'priority',
    'timeframe',
    'workspace_id',
    'assignee_id',
    'category',
    'due_date',
    'reminder_at',
    'completed_at',
    'created_at',
    'updated_at',
    'deleted_at',
  ],
  subtask: [
    'id',
    'task_id',
    'user_id',
    'title',
    'is_completed',
    'position',
    'created_at',
    'updated_at',
  ],
  recurring_transaction: [
    'id',
    'user_id',
    'wallet_id',
    'category_id',
    'type',
    'amount',
    'frequency',
    'interval_count',
    'start_date',
    'end_date',
    'next_due_date',
    'last_processed_date',
    'is_active',
    'auto_record',
    'note',
    'created_at',
    'updated_at',
  ],
  habit: [
    'id',
    'user_id',
    'title',
    'description',
    'icon',
    'color',
    'frequency',
    'target_days',
    'target_per_day',
    'is_archived',
    'created_at',
    'updated_at',
  ],
  habit_log: [
    'id',
    'user_id',
    'habit_id',
    'completed_date',
    'count',
    'notes',
    'created_at',
    'updated_at',
  ],
  wallet_member: [
    'id',
    'wallet_id',
    'user_id',
    'role',
    'status',
    'invited_email',
    'created_at',
    'updated_at',
  ],
  workspace: ['id', 'owner_id', 'name', 'description', 'created_at', 'updated_at'],
  workspace_member: [
    'id',
    'workspace_id',
    'user_id',
    'role',
    'status',
    'invited_email',
    'created_at',
    'updated_at',
  ],
  wishlist: [
    'id',
    'user_id',
    'title',
    'estimated_price',
    'period',
    'priority',
    'target_date',
    'url',
    'note',
    'status',
    'achieved_at',
    'created_at',
    'updated_at',
  ],
  journal_entry: [
    'id',
    'user_id',
    'title',
    'content',
    'type',
    'period',
    'category',
    'icon_tag',
    'entry_date',
    'created_at',
    'updated_at',
  ],
}

/**
 * Return a copy of `payload` containing only whitelisted columns for the
 * entity. Unknown entities pass through unchanged. `undefined` values are
 * dropped so PostgREST never receives them.
 */
export function sanitizeSyncPayload(
  entity: string,
  payload: Record<string, unknown> | null
): Record<string, unknown> | null {
  if (!payload) return payload
  const columns = ENTITY_COLUMNS[entity]
  if (!columns) return payload
  const clean: Record<string, unknown> = {}
  for (const column of columns) {
    if (column in payload && payload[column] !== undefined) {
      clean[column] = payload[column]
    }
  }
  return clean
}
