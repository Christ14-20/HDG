export async function checksumJson(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(value))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

export async function verifyBackupIntegrity<T extends { checksum: string }>(backup: T): Promise<boolean> {
  const { checksum, ...content } = backup
  return await checksumJson(content) === checksum
}
