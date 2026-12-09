/**
 * Structured server-side error logging and safe user-facing error sanitization.
 * Ensures internal database details, table names, and credentials never leak to clients.
 */

export function logServerError(
  context: string,
  error: unknown,
  meta?: Record<string, unknown>
): void {
  const details =
    error instanceof Error
      ? { name: error.name, message: error.message }
      : typeof error === 'object' && error !== null
      ? error
      : { message: String(error) };

  console.error(`[ServerError:${context}]`, {
    timestamp: new Date().toISOString(),
    ...meta,
    error: details,
  });
}

export function logSecurityEvent(
  event: string,
  meta?: Record<string, unknown>
): void {
  console.warn(`[SecurityEvent:${event}]`, {
    timestamp: new Date().toISOString(),
    ...meta,
  });
}

/**
 * Maps internal database/runtime errors into safe, user-facing Indonesian messages.
 */
export function toSafeErrorMessage(
  error: unknown,
  fallback = 'Terjadi kesalahan pada server. Silakan coba lagi.'
): string {
  if (!error) return fallback;

  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message?: unknown }).message ?? '')
      : typeof error === 'string'
      ? error
      : '';

  const lower = rawMessage.toLowerCase();

  if (lower.includes('duplicate key') || lower.includes('unique constraint')) {
    return 'Data dengan identitas yang sama sudah terdaftar.';
  }

  if (lower.includes('foreign key constraint')) {
    return 'Data terkait tidak ditemukan atau masih digunakan oleh data lain.';
  }

  if (lower.includes('row-level security') || lower.includes('permission denied')) {
    return 'Akses ditolak: Anda tidak memiliki izin untuk melakukan operasi ini.';
  }

  if (lower.includes('invalid input syntax for type uuid')) {
    return 'Format pengenal data tidak valid.';
  }

  if (lower.includes('not found') || lower.includes('no rows')) {
    return 'Data yang diminta tidak ditemukan.';
  }

  return fallback;
}

