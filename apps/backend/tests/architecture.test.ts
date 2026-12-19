/**
 * GHI CHÚ ĐỌC MÃ — tests/architecture.test.ts
 * Vai trò: Giữ đúng ranh giới mô hình MVC của backend.
 * Luồng: Đọc mã src → phân tích AST TypeScript → báo lỗi nếu SQL nằm ngoài models/, lớp import ngược
 *        chiều, hoặc tên tệp không theo quy ước (.model.ts / .controller.ts / .view.ts / .routes.ts).
 * Quy tắc:
 *   routes/       chỉ nối đường dẫn → middleware → controller (không gọi Model, View)
 *   controllers/  gọi Model, chọn View; không biết routes
 *   models/       dữ liệu + nghiệp vụ + SQL; không biết HTTP (Express), Controller, View
 *   views/        chỉ trình bày; không truy vấn, không gọi Model
 *   middlewares/  kiểm tra trước controller; không gọi Controller
 */
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const sourceRoot = new URL('../src/', import.meta.url);

async function sources(directory: URL): Promise<Array<{ path: string; source: ts.SourceFile }>> {
  const result: Array<{ path: string; source: ts.SourceFile }> = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const url = new URL(entry.name + (entry.isDirectory() ? '/' : ''), directory);
    if (entry.isDirectory()) result.push(...(await sources(url)));
    else if (entry.name.endsWith('.ts')) {
      const path = url.href.slice(sourceRoot.href.length);
      result.push({
        path,
        source: ts.createSourceFile(
          path,
          await readFile(url, 'utf8'),
          ts.ScriptTarget.Latest,
          true,
        ),
      });
    }
  }
  return result;
}

/** Thư mục lớp của một tệp (models/order.model.ts → models; app.ts → app). */
const layerOf = (path: string) =>
  path.includes('/') ? path.split('/')[0]! : path.replace(/\.ts$/, '');

/** Thư mục lớp của một import tương đối, tính từ tệp đang đọc. */
function targetLayer(path: string, specifier: string) {
  if (!specifier.startsWith('.')) return undefined;
  const parts = path.split('/').slice(0, -1);
  for (const piece of specifier.split('/')) {
    if (piece === '..') parts.pop();
    else if (piece !== '.') parts.push(piece);
  }
  return parts[0];
}

test('MVC: chỉ lớp Model được chạy hoặc viết câu SQL', async () => {
  const violations: string[] = [];
  for (const { path, source } of await sources(sourceRoot)) {
    if (layerOf(path) === 'models') continue;
    const walk = (node: ts.Node) => {
      if (
        ts.isCallExpression(node) &&
        ((ts.isPropertyAccessExpression(node.expression) &&
          node.expression.name.text === 'query') ||
          (ts.isIdentifier(node.expression) && node.expression.text === 'one'))
      )
        violations.push(`${path}: gọi CSDL trực tiếp`);
      if (
        (ts.isStringLiteralLike(node) || ts.isTemplateHead(node)) &&
        /^\s*(SELECT\s+(?:[\s\S]*\bFROM\b|\d|pg_)|INSERT\s+INTO\b|UPDATE\s+buffet\.|DELETE\s+FROM\b|WITH\s+\w+\s+AS\b)/i.test(
          node.text,
        )
      )
        violations.push(`${path}: câu SQL phải nằm trong models/`);
      ts.forEachChild(node, walk);
    };
    walk(source);
  }
  assert.deepEqual(violations, []);
});

test('MVC: các lớp chỉ phụ thuộc đúng chiều', async () => {
  // Import chỉ để lấy kiểu (import type) không tạo phụ thuộc lúc chạy nên được bỏ qua.
  const forbidden: Record<string, string[]> = {
    routes: ['models', 'views', 'utils', 'validators'],
    controllers: ['routes', 'middlewares'],
    models: ['controllers', 'routes', 'middlewares', 'views'],
    views: ['controllers', 'routes', 'middlewares', 'models'],
    middlewares: ['controllers', 'routes'],
    utils: ['controllers', 'routes', 'middlewares', 'models', 'views'],
    validators: ['controllers', 'routes', 'middlewares', 'models', 'views'],
    config: ['controllers', 'routes', 'middlewares', 'models', 'views'],
  };
  const violations: string[] = [];
  for (const { path, source } of await sources(sourceRoot)) {
    const layer = layerOf(path);
    for (const statement of source.statements) {
      if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier))
        continue;
      const dependency = statement.moduleSpecifier.text;
      if (statement.importClause?.isTypeOnly) continue;
      const target = targetLayer(path, dependency);
      if (target && target !== layer && forbidden[layer]?.includes(target))
        violations.push(`${path} -> ${dependency}`);
      if (
        ['models', 'views', 'utils', 'validators', 'config'].includes(layer) &&
        dependency === 'express'
      )
        violations.push(`${path}: không được dùng Express lúc chạy`);
    }
  }
  assert.deepEqual(violations, []);
});

test('MVC: tên tệp theo quy ước của từng lớp', async () => {
  const rules: Record<string, RegExp> = {
    models: /(\.model\.ts|^models\/(db|row-names)\.ts|^models\/shared\/[a-z-]+\.ts)$/,
    controllers: /\.controller\.ts$/,
    views: /\.view\.ts$/,
    routes: /(\.routes\.ts|^routes\/index\.ts)$/,
  };
  const violations: string[] = [];
  for (const { path } of await sources(sourceRoot)) {
    const rule = rules[layerOf(path)];
    if (rule && !rule.test(path)) violations.push(path);
  }
  assert.deepEqual(violations, []);
});
