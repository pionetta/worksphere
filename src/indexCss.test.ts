import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8')

function luminance(hex: string): number {
  const channels = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  const linear = channels.map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

function darkToken(name: string): string {
  const darkBlock = css.slice(css.indexOf('.dark {'))
  const match = darkBlock.match(new RegExp(`${name}:\\s*(#[0-9A-Fa-f]{6})`))
  if (!match) throw new Error(`token ${name} tidak ditemukan`)
  return match[1]
}

describe('B8 angka tabular', () => {
  it('body dan kelas nominal memakai tabular-nums', () => {
    expect(css).toMatch(/body \{[^}]*font-variant-numeric: tabular-nums/)
    expect(css).toMatch(/\.amount,\s*\.numeric \{[^}]*font-variant-numeric: tabular-nums/)
    expect(css).toMatch(/table,[^}]*font-variant-numeric: tabular-nums/)
  })

  it('nominal kunci memakai kelas amount', () => {
    const card = readFileSync(
      resolve(process.cwd(), 'src/components/dashboard/FinanceDashboardCard.tsx'),
      'utf8'
    )
    const item = readFileSync(
      resolve(process.cwd(), 'src/features/finance/components/TransactionItem.tsx'),
      'utf8'
    )
    expect(card).toContain('amount text-xl font-bold')
    expect(item).toContain('amount text-xs sm:text-sm font-black')
  })
})

describe('B10 kontras tema gelap', () => {
  it('teks utama, sekunder, dan muted lulus WCAG AA di latar gelap', () => {
    const background = darkToken('--color-background')
    for (const token of ['--color-text', '--color-text-secondary', '--color-text-muted']) {
      expect(contrast(darkToken(token), background), token).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('teks sekunder dan muted juga lulus AA di permukaan kedua', () => {
    const surface2 = darkToken('--color-surface-2')
    for (const token of ['--color-text-secondary', '--color-text-muted']) {
      expect(contrast(darkToken(token), surface2), token).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('batas kartu gelap diperkuat dari white/5', () => {
    expect(css).toMatch(/\.dark \.neumorphic-card \{[^}]*border: 1px solid rgba\(255, 255, 255, 0\.14\)/)
  })
})
