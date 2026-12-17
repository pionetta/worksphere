import * as categoryRepo from '@/features/finance/repositories/categoryRepository'
import {
  createCategorySchema,
  updateCategorySchema,
} from '@/features/finance/schemas/categorySchema'
import { validate } from '@/lib/validation'
import type { Category, CategoryType } from '@/types'

// ─── Default Categories ───────────────────────────────────────────────────────

const DEFAULT_INCOME_CATEGORIES = ['Gaji', 'Bonus', 'Freelance', 'Hadiah', 'Lainnya']

const DEFAULT_EXPENSE_CATEGORIES = [
  'Makanan',
  'Transportasi',
  'Belanja',
  'Tagihan',
  'Hiburan',
  'Kesehatan',
  'Pendidikan',
  'Lainnya',
]

const seedingInFlight = new Map<string, Promise<void>>()

export async function initializeDefaultCategories(userId: string): Promise<void> {
  // Idempotent seeding: concurrent calls (double mount, two tabs, pull
  // racing local seed) share one run, and each default is created only if
  // no category with the same name+type exists yet. The old version seeded
  // whenever the local list looked empty, which produced dozens of
  // duplicate defaults after a cloud pull.
  const inFlight = seedingInFlight.get(userId)
  if (inFlight) return inFlight

  const run = (async () => {
    const existing = await categoryRepo.listCategories(userId)
    const existingKeys = new Set(
      existing.map(c => `${c.type}:${c.name.trim().toLowerCase()}`)
    )

    for (const name of DEFAULT_INCOME_CATEGORIES) {
      if (existingKeys.has(`income:${name.toLowerCase()}`)) continue
      await categoryRepo.createCategory({
        user_id: userId,
        name,
        type: 'income',
        icon: null,
        is_active: true,
      })
    }

    for (const name of DEFAULT_EXPENSE_CATEGORIES) {
      if (existingKeys.has(`expense:${name.toLowerCase()}`)) continue
      await categoryRepo.createCategory({
        user_id: userId,
        name,
        type: 'expense',
        icon: null,
        is_active: true,
      })
    }
  })()

  seedingInFlight.set(userId, run)
  try {
    await run
  } finally {
    seedingInFlight.delete(userId)
  }
}

export async function hasDefaultCategories(userId: string): Promise<boolean> {
  const existing = await categoryRepo.listCategories(userId)
  return existing.length > 0
}

export async function getActiveCategories(userId: string): Promise<Category[]> {
  return categoryRepo.listActiveCategories(userId)
}

export async function getAllCategories(userId: string): Promise<Category[]> {
  return categoryRepo.listCategories(userId)
}

export async function getCategoriesByType(userId: string, type: CategoryType): Promise<Category[]> {
  return categoryRepo.listCategoriesByType(userId, type)
}

export async function getCategoryById(id: string): Promise<Category | undefined> {
  return categoryRepo.getCategoryById(id)
}

export async function createCategory(
  userId: string,
  name: string,
  type: string,
  icon?: string
): Promise<string> {
  const data = validate(createCategorySchema, { name, type, icon })

  return categoryRepo.createCategory({
    user_id: userId,
    name: data.name,
    type: data.type,
    icon: data.icon ?? null,
    is_active: true,
  })
}

export async function updateCategory(
  id: string,
  data: Partial<Pick<Category, 'name' | 'type' | 'icon' | 'is_active'>>
): Promise<void> {
  const parsed = validate(updateCategorySchema, {
    name: data.name,
    type: data.type,
    icon: data.icon ?? undefined,
  })

  const updateData: Partial<Pick<Category, 'name' | 'type' | 'icon' | 'is_active'>> = {}
  if (parsed.name !== undefined) updateData.name = parsed.name
  if (parsed.type !== undefined) updateData.type = parsed.type
  if (data.icon !== undefined) updateData.icon = parsed.icon ?? null
  if (data.is_active !== undefined) updateData.is_active = data.is_active

  return categoryRepo.updateCategory(id, updateData)
}

export async function deactivateCategory(id: string): Promise<void> {
  return categoryRepo.updateCategory(id, { is_active: false })
}

export async function activateCategory(id: string): Promise<void> {
  return categoryRepo.updateCategory(id, { is_active: true })
}

export async function removeCategory(id: string): Promise<void> {
  return categoryRepo.deleteCategory(id)
}
