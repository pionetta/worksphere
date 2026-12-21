import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Manifest dihasilkan vite-plugin-pwa dari vite.config.ts; uji konfigurasinya
// agar start_url/nama/warna tidak kembali ke nilai lama.
const config = readFileSync(join(process.cwd(), 'vite.config.ts'), 'utf8')
const vercel = JSON.parse(readFileSync(join(process.cwd(), 'vercel.json'), 'utf8'))

describe('Manifest PWA', () => {
  it('start_url membuka aplikasi, bukan landing', () => {
    expect(config).toContain("start_url: '/app'")
  })

  it('nama konsisten Worksphere dan warna selaras tema terang', () => {
    expect(config).toContain("short_name: 'Worksphere'")
    expect(config).not.toContain('WorkSphere')
    expect(config).toContain("background_color: '#F0F3F8'")
    expect(config).toContain("theme_color: '#6366f1'")
  })

  it('orientasi tidak mengunci portrait', () => {
    expect(config).toContain("orientation: 'any'")
    expect(config).not.toContain("orientation: 'portrait'")
  })

  it('shortcuts tetap ke rute aplikasi', () => {
    for (const url of ['/app', '/app/attendance', '/app/finance', '/app/todo']) {
      expect(config).toContain(`url: '${url}'`)
    }
  })

  it('/manifest.webmanifest diarahkan ke /manifest.json', () => {
    expect(vercel.rewrites[0]).toEqual({
      source: '/manifest.webmanifest',
      destination: '/manifest.json',
    })
  })
})
