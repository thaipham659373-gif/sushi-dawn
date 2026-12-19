// =============================================================================
// KIỂM TRA · Luật MVC của frontend (chạy: npm run check:mvc)
// -----------------------------------------------------------------------------
//   app/          chỉ page.tsx / layout.tsx: hiển thị màn hình trong views/ (có thể bọc Provider)
//   models/       gọi API, kiểu dữ liệu, tính toán trên dữ liệu; không import React, views, controllers
//   controllers/  hook useXxx + Provider: giữ trạng thái, gọi Model, xử lý bấm nút
//   views/        JSX + CSS; không gọi API (không import models/api, fetch-all, *.model, không fetch)
// Import chỉ lấy kiểu (import type ...) không tạo phụ thuộc lúc chạy nên được bỏ qua.
// Cùng tinh thần với apps/backend/tests/architecture.test.ts.
// =============================================================================
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;

async function files(dir) {
  const out = [];
  for (const e of await readdir(join(root, dir), { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await files(p)));
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

/** Danh sách import chạy thật (bỏ qua `import type`). */
function runtimeImports(source) {
  const list = [];
  for (const m of source.matchAll(/^import\s+(type\s+)?([\s\S]*?)\s*from\s+'([^']+)'/gm))
    if (!m[1]) list.push(m[3]);
  for (const m of source.matchAll(/^import\s+'([^']+)'/gm)) list.push(m[1]);
  return list;
}

const violations = [];
for (const layer of ['app', 'models', 'controllers', 'views']) {
  for (const path of await files(layer)) {
    const source = await readFile(join(root, path), 'utf8');
    const imports = runtimeImports(source);
    const name = relative(layer, path);
    const bad = (why) => violations.push(`${path}: ${why}`);
    if (layer === 'app') {
      if (!/(^|\/)(page|layout)\.tsx$/.test(name)) bad('app/ chỉ chứa page.tsx / layout.tsx');
      for (const i of imports)
        if (/^@\/(models|lib|components)/.test(i)) bad(`app/ không gọi thẳng ${i}`);
    }
    if (layer === 'models')
      for (const i of imports)
        if (i === 'react' || /^@\/(views|controllers|app)\//.test(i)) bad(`Model không import ${i}`);
    if (layer === 'controllers')
      for (const i of imports) if (/^@\/app\//.test(i)) bad(`Controller không import ${i}`);
    if (layer === 'views') {
      for (const i of imports)
        if (/^@\/models\/(api|fetch-all|[a-z-]+\.model)$/.test(i))
          bad(`View không gọi API, dùng controller thay cho ${i}`);
      if (/\bfetch\(/.test(source)) bad('View không gọi fetch()');
    }
  }
}

if (violations.length) {
  console.error('Sai luật MVC:\n  ' + violations.join('\n  '));
  process.exit(1);
}
console.log('Frontend đúng luật MVC (app / models / controllers / views).');
