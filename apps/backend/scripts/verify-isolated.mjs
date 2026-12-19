/**
 * GHI CHÚ ĐỌC MÃ — scripts/verify-isolated.mjs
 * Vai trò: Kiểm thử với ba database PostgreSQL QA tạm.
 * Luồng: Tạo database QA và storage tạm → chạy các bước kiểm tra bằng tiến trình con → ghi báo cáo → xóa riêng tài nguyên QA trong finally.
 * Lưu ý: Đây là công cụ chạy riêng, có thể ghi dữ liệu hoặc file; đọc cấu hình/điều kiện trước khi chạy, không chạy chỉ để xem giải thích.
 */
import '../dist/config/env.js';
import pg from 'pg';
import { spawn } from 'node:child_process';
import {writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join,resolve,dirname,basename} from 'node:path';
const stamp = Date.now().toString();
const keys = ['MANAGEMENT_DATABASE_URL', 'OPERATIONS_DATABASE_URL', 'FINANCE_DATABASE_URL'];
const originals = keys.map((k) => process.env[k]);
const adminUrl = new URL(originals[0]);
adminUrl.pathname = '/postgres';
const admin = new pg.Client({
  connectionString: adminUrl.toString(),
  connectionTimeoutMillis: 5000,
});
const created = [];
const qaStorage=await mkdtemp(join(tmpdir(),'sushi-flow-qa-'));
const testEnv = { ...process.env,STORAGE_DIR:qaStorage };
async function run(args) {
  await new Promise((resolve, reject) => {
    const p = spawn(process.execPath, args, { env: testEnv, stdio: 'inherit', windowsHide: true });
    p.on('error', reject);
    p.on('exit', (c) => (c === 0 ? resolve() : reject(new Error('Check exited ' + c))));
  });
}
try {
  await admin.connect();
  for (let i = 0; i < keys.length; i++) {
    const name = 'qa_sushi_' + ['management', 'operations', 'finance'][i] + '_' + stamp;
    if (!/^qa_sushi_(management|operations|finance)_\d+$/.test(name)) throw Error('Unsafe QA name');
    await admin.query('CREATE DATABASE "' + name + '"');
    created.push(name);
    const url = new URL(originals[i]);
    url.pathname = '/' + name;
    testEnv[keys[i]] = url.toString();
  }
  testEnv.TEST_DATABASE_MODE = 'postgres';
  await run(['--import', 'tsx', 'apps/backend/scripts/migrate.ts']);
  await run(['--import', 'tsx', '--test', 'apps/backend/tests/ui.test.ts']);
  await run(['--import', 'tsx', 'apps/backend/scripts/verify-browser.ts']);
  await writeFile(
    resolve(process.env.SUSHI_QA_OUTPUT_DIR ?? 'apps/backend/docs', 'isolated-flow-verification.json'),
    JSON.stringify(
      {
        checkedAt: new Date().toISOString(),
        status: 'passed',
        mode: 'real-postgres-temporary-three-databases',
        productionDataModified: false,
        qaDatabases: created,
        browser: true,
      },
      null,
      2,
    ),
  );
} finally {
  for (const name of created) {
    await admin.query('DROP DATABASE "' + name + '" WITH (FORCE)');
  }
  await admin.end();
  if(dirname(resolve(qaStorage))!==resolve(tmpdir())||!basename(qaStorage).startsWith('sushi-flow-qa-'))throw Error('Unexpected QA storage path');
  await rm(qaStorage,{recursive:true,force:true});
}
