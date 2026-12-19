/**
 * GHI CHÚ ĐỌC MÃ — tests/schema.test.ts
 * Vai trò: Kiểm thử SQL đóng gói, migration và việc đổi tên schema.
 * Luồng: Dựng PGlite → chạy SQL/migration → đối chiếu bảng/cột/checksum và dữ liệu cũ → đóng database thử.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const mapping = JSON.parse(
  await readFile(new URL('../docs/database-names.json', import.meta.url), 'utf8'),
);
for (const database of ['management', 'operations', 'finance']) {
  test(`SQL mới ${database}: đầy đủ bảng/cột tiếng Việt và checksum migration`, async () => {
    const p = new PGlite({ extensions: { pgcrypto } });
    try {
      await p.exec(
        await readFile(new URL(`../../database/sushi_${database}.sql`, import.meta.url), 'utf8'),
      );
      for (const model of mapping.databases[database]) {
        const result = await p.query<{ column_name: string }>(
          'SELECT column_name FROM information_schema.columns WHERE table_schema=$1 AND table_name=$2',
          ['buffet', model.name],
        );
        assert.deepEqual(
          new Set(
            result.rows
              .map((r) => r.column_name)
              .filter(
                (name) =>
                  (database !== 'operations' && database !== 'finance') ||
                  model.columns.some((c: string) => mapping.columns[c] === name),
              ),
          ),
          new Set(model.columns.map((c: string) => mapping.columns[c])),
          model.name,
        );
        assert.equal(
          (
            await p.query(
              'SELECT * FROM information_schema.tables WHERE table_schema=$1 AND table_name=$2',
              ['buffet', model.old],
            )
          ).rows.length,
          0,
        );
      }
      const ledger = await p.query<{ name: string; sha256: string }>(
        'SELECT name,sha256 FROM public.api_migrations',
      );
      for (const record of ledger.rows) {
        const content = await readFile(
          new URL(`../migrations/${database}/${record.name}`, import.meta.url),
          'utf8',
        );
        assert.equal(record.sha256, createHash('sha256').update(content).digest('hex'));
      }
    } finally {
      await p.close();
    }
  });
  test(`Migration ${database}: đổi tên giữ dữ liệu đã có`, async () => {
    const p = new PGlite({ extensions: { pgcrypto } });
    try {
      const folder = new URL(`../migrations/${database}/`, import.meta.url);
      for (const file of (await readdir(folder))
        .filter((f) => f.endsWith('.sql') && f < '005_')
        .sort())
        await p.exec(await readFile(new URL(file, folder), 'utf8'));
      // These are intentionally LEGACY SQL statements, before migration 005.
      const legacy =
        database === 'management'
          ? "INSERT INTO buffet.accounts(username,display_name,password_hash,role) VALUES('keep_me','Giữ dữ liệu','not-a-login-hash','manager') RETURNING id"
          : database === 'operations'
            ? "INSERT INTO buffet.dining_tables(code,label) VALUES('KEEP','Bàn giữ nguyên') RETURNING id"
            : "INSERT INTO buffet.bank_accounts(bank_name,account_number,account_holder) VALUES('TEST','123456789','Giữ dữ liệu') RETURNING id";
      const saved = (await p.query<{ id: string }>(legacy)).rows[0]!;
      await p.exec(await readFile(new URL('005_vietnamese_identifiers.sql', folder), 'utf8'));
      const table =
        database === 'management'
          ? 'tai_khoan'
          : database === 'operations'
            ? 'ban_an'
            : 'tai_khoan_nhan_tien';
      const result = await p.query<{ ma_id: string }>(
        `SELECT ma_id FROM buffet.${table} WHERE ma_id=$1`,
        [saved.id],
      );
      assert.equal(result.rows[0]!.ma_id, saved.id);
      const constraints = await p.query(
        "SELECT conname FROM pg_constraint WHERE connamespace='buffet'::regnamespace",
      );
      assert(constraints.rows.length > 0);
    } finally {
      await p.close();
    }
  });
}

test('Packaged operations SQL includes the guest-info migration', async () => {
  const p = new PGlite({ extensions: { pgcrypto } });
  try {
    await p.exec(
      await readFile(new URL('../../database/sushi_operations.sql', import.meta.url), 'utf8'),
    );
    const folder = new URL('../migrations/operations/', import.meta.url);
    const ledger = await p.query<{ name: string }>(
      'SELECT name FROM public.api_migrations ORDER BY name',
    );
    const migrations = (await readdir(folder)).filter((name) => name.endsWith('.sql')).sort();
    assert.deepEqual(
      ledger.rows.map((row) => row.name),
      migrations,
    );
    const columns = await p.query<{ column_name: string; is_nullable: string }>(
      "SELECT column_name,is_nullable FROM information_schema.columns WHERE table_schema='buffet' AND table_name='phien_thiet_bi'",
    );
    for (const name of [
      'ten_khach',
      'so_dien_thoai',
      'sua_thong_tin_luc',
      'nguoi_sua_thong_tin_id',
    ])
      assert.equal(columns.rows.find((row) => row.column_name === name)?.is_nullable, 'YES');
    const constraints = await p.query<{ conname: string }>(
      "SELECT conname FROM pg_constraint WHERE conrelid='buffet.phien_thiet_bi'::regclass AND conname IN ('phien_thiet_bi_ten_khach_ck','phien_thiet_bi_so_dien_thoai_ck')",
    );
    assert.equal(constraints.rows.length, 2);
  } finally {
    await p.close();
  }
});
