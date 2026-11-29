import type { Pool } from 'pg';
import { findMigrationsDir, runMigrations } from '../migrate';

export interface PasswordAccount {
  studentId: string;
  displayName: string;
  timeZone: string;
  email: string;
  passwordHash: string;
  failedAttempts: number;
  lockedUntil: Date | null;
}

export interface NewPasswordAccount {
  email: string;
  displayName: string;
  timeZone: string;
  passwordHash: string;
}

const migrationsReady = new WeakMap<Pool, Promise<void>>();

async function ensureMigrations(pool: Pool): Promise<void> {
  let ready = migrationsReady.get(pool);
  if (!ready) {
    ready = runMigrations(pool, findMigrationsDir()).then(() => undefined);
    ready.catch(() => migrationsReady.delete(pool));
    migrationsReady.set(pool, ready);
  }
  await ready;
}

/**
 * Credential Handling's persistence surface. SQL and transactions stay in Data Access.
 */
export function createPasswordAccountQueries(getPool: () => Pool) {
  return {
    async create(input: NewPasswordAccount): Promise<Pick<PasswordAccount, 'studentId' | 'displayName' | 'timeZone' | 'email'> | null> {
      const pool = getPool();
      await ensureMigrations(pool);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const student = await client.query<{ id: string }>(
          `INSERT INTO students (display_name, time_zone, is_sample)
           VALUES ($1, $2, false)
           RETURNING id`,
          [input.displayName, input.timeZone]
        );
        const studentId = student.rows[0]!.id;
        try {
          await client.query(
            `INSERT INTO password_credentials (student_id, email_normalized, password_hash)
             VALUES ($1, $2, $3)`,
            [studentId, input.email, input.passwordHash]
          );
        } catch (error) {
          if ((error as { code?: string }).code === '23505') {
            await client.query('ROLLBACK');
            return null;
          }
          throw error;
        }
        await client.query('COMMIT');
        return {
          studentId,
          displayName: input.displayName,
          timeZone: input.timeZone,
          email: input.email
        };
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },

    async findByEmail(email: string): Promise<PasswordAccount | null> {
      const pool = getPool();
      await ensureMigrations(pool);
      const result = await pool.query<{
        student_id: string;
        display_name: string;
        time_zone: string;
        email_normalized: string;
        password_hash: string;
        failed_attempts: number;
        locked_until: Date | null;
      }>(
        `SELECT st.id AS student_id, st.display_name, st.time_zone,
                pc.email_normalized, pc.password_hash, pc.failed_attempts, pc.locked_until
           FROM password_credentials pc
           JOIN students st ON st.id = pc.student_id
          WHERE pc.email_normalized = $1`,
        [email]
      );
      const row = result.rows[0];
      return row ? {
        studentId: row.student_id,
        displayName: row.display_name,
        timeZone: row.time_zone,
        email: row.email_normalized,
        passwordHash: row.password_hash,
        failedAttempts: row.failed_attempts,
        lockedUntil: row.locked_until
      } : null;
    },

    async recordFailedAttempt(studentId: string): Promise<void> {
      const pool = getPool();
      await pool.query(
        `UPDATE password_credentials
            SET failed_attempts = failed_attempts + 1,
                locked_until = CASE
                  WHEN failed_attempts + 1 >= 10 THEN now() + interval '15 minutes'
                  ELSE locked_until
                END,
                updated_at = now()
          WHERE student_id = $1 AND (locked_until IS NULL OR locked_until <= now())`,
        [studentId]
      );
    },

    async clearFailedAttempts(studentId: string): Promise<void> {
      const pool = getPool();
      await pool.query(
        `UPDATE password_credentials
            SET failed_attempts = 0, locked_until = NULL, updated_at = now()
          WHERE student_id = $1`,
        [studentId]
      );
    }
  };
}
