/**
 * GHI CHÚ ĐỌC MÃ — tests/architecture.test.ts
 * Vai trò: Kiểm tra các ranh giới kiến trúc MVC.
 * Luồng: Đọc mã src → phân tích AST TypeScript → phát hiện SQL sai lớp hoặc import ngược → báo lỗi nếu vi phạm.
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

test('MVC boundaries: HTTP and business layers do not execute or construct SQL', async () => {
  const violations: string[] = [];
  for (const { path, source } of await sources(sourceRoot)) {
    if (!/^(routes|controllers|services|middlewares)\//.test(path)) continue;
    const walk = (node: ts.Node) => {
      if (
        ts.isCallExpression(node) &&
        ((ts.isPropertyAccessExpression(node.expression) &&
          node.expression.name.text === 'query') ||
          (ts.isIdentifier(node.expression) && node.expression.text === 'one'))
      )
        violations.push(`${path}: direct database call`);
      if (
        (ts.isStringLiteralLike(node) || ts.isTemplateHead(node)) &&
        /^\s*(SELECT\s+(?:[\s\S]*\bFROM\b|\d|pg_)|INSERT\s+INTO\b|UPDATE\s+buffet\.|DELETE\s+FROM\b|WITH\s+\w+\s+AS\b)/i.test(
          node.text,
        )
      )
        violations.push(`${path}: SQL belongs in a repository`);
      ts.forEachChild(node, walk);
    };
    walk(source);
  }
  assert.deepEqual(violations, []);
});

test('MVC dependencies: repositories and business services stay independent of HTTP', async () => {
  const forbidden: Record<string, string[]> = {
    routes: ['repositories', 'services', 'views'],
    controllers: ['repositories'],
    services: ['controllers', 'routes', 'middlewares', 'views'],
    repositories: ['controllers', 'routes', 'middlewares', 'services', 'views'],
    models: ['controllers', 'routes', 'middlewares', 'services', 'repositories', 'views'],
    views: ['controllers', 'routes', 'middlewares', 'services', 'repositories'],
  };
  const violations: string[] = [];
  for (const { path, source } of await sources(sourceRoot)) {
    const layer = path.split('/')[0]!;
    for (const statement of source.statements) {
      if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier))
        continue;
      const dependency = statement.moduleSpecifier.text;
      // Type-only compatibility imports have no runtime coupling.
      if (statement.importClause?.isTypeOnly) continue;
      const target = dependency.match(/^\.\.\/([^/]+)\//)?.[1];
      if (target && forbidden[layer]?.includes(target)) violations.push(`${path} -> ${dependency}`);
      if (['services', 'repositories', 'models'].includes(layer) && dependency === 'express') {
        violations.push(`${path} depends on Express`);
      }
    }
  }
  assert.deepEqual(violations, []);
});
