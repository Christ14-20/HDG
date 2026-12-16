import { describe, expect, it } from 'vitest'
import { checksumJson, verifyBackupIntegrity } from './backup'

describe('intégrité des sauvegardes', () => {
  it('valide une sauvegarde intacte', async () => {
    const content = { app: 'Huile Rouge Manager', sales: [{ id: '1', total: 300000 }] }
    const backup = { ...content, checksum: await checksumJson(content) }
    expect(await verifyBackupIntegrity(backup)).toBe(true)
  })

  it('détecte une sauvegarde modifiée', async () => {
    const content = { app: 'Huile Rouge Manager', sales: [{ id: '1', total: 300000 }] }
    const backup = { ...content, checksum: await checksumJson(content) }
    backup.sales[0].total = 400000
    expect(await verifyBackupIntegrity(backup)).toBe(false)
  })
})
