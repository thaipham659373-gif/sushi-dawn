// =============================================================================
// TIỆN ÍCH · Sinh tài liệu OpenAPI cho API cũ
// -----------------------------------------------------------------------------
// Luồng: đọc config/legacy-catalog.ts và schema Zod -> đổi schema thành JSON Schema
// -> dựng paths / quyền / request / response -> trả tài liệu (docs.controller gửi đi).
// =============================================================================
import { endpoints } from '../config/legacy-catalog.js';
import { schemas } from '../validators/schemas.js';
export function jsonSchema(schema: any): any {
  const d = schema._def,
    t = d.typeName;
  if (t === 'ZodEffects') return jsonSchema(d.schema);
  if (t === 'ZodOptional') return jsonSchema(d.innerType);
  if (t === 'ZodDefault') return { ...jsonSchema(d.innerType), default: d.defaultValue() };
  if (t === 'ZodNullable') return { anyOf: [jsonSchema(d.innerType), { type: 'null' }] };
  if (t === 'ZodObject') {
    const shape = d.shape();
    return {
      type: 'object',
      additionalProperties: false,
      properties: Object.fromEntries(Object.entries(shape).map(([k, v]) => [k, jsonSchema(v)])),
      required: Object.entries(shape)
        .filter(([, v]: any) => !v.isOptional())
        .map(([k]) => k),
    };
  }
  if (t === 'ZodArray')
    return {
      type: 'array',
      items: jsonSchema(d.type),
      ...(d.minLength ? { minItems: d.minLength.value } : {}),
      ...(d.maxLength ? { maxItems: d.maxLength.value } : {}),
      ...(d.exactLength ? { minItems: d.exactLength.value, maxItems: d.exactLength.value } : {}),
    };
  if (t === 'ZodEnum') return { type: 'string', enum: d.values };
  if (t === 'ZodLiteral') return { const: d.value, type: typeof d.value };
  if (t === 'ZodUnion') return { anyOf: d.options.map(jsonSchema) };
  if (t === 'ZodBoolean') return { type: 'boolean' };
  if (t === 'ZodNumber') {
    const out: any = { type: d.checks.some((c: any) => c.kind === 'int') ? 'integer' : 'number' };
    for (const c of d.checks) {
      if (c.kind === 'min') out.minimum = c.value;
      if (c.kind === 'max') out.maximum = c.value;
    }
    return out;
  }
  if (t === 'ZodString') {
    const out: any = { type: 'string' };
    for (const c of d.checks ?? []) {
      if (c.kind === 'uuid') out.format = 'uuid';
      if (c.kind === 'datetime') out.format = 'date-time';
      if (c.kind === 'min') out.minLength = c.value;
      if (c.kind === 'max') out.maxLength = c.value;
      if (c.kind === 'regex') out.pattern = c.regex.source;
    }
    return out;
  }
  return {};
}
export function openapi() {
  const paths: Record<string, any> = {};
  for (const e of endpoints) {
    const path = e.path.replace(/:([A-Za-z]+)/g, '{$1}');
    paths[path] ??= {};
    const parameters: any[] = [...e.path.matchAll(/:([A-Za-z]+)/g)].map((m) => ({
      name: m[1],
      in: 'path',
      required: true,
      schema: { type: 'string', format: 'uuid' },
    }));
    if (e.method !== 'get' && !['login', 'logout', 'activate', 'dispatch'].includes(e.action))
      parameters.push({
        name: 'Idempotency-Key',
        in: 'header',
        required: true,
        schema: { type: 'string', format: 'uuid' },
      });
    if (e.method === 'get') {
      parameters.push(
        {
          name: 'limit',
          in: 'query',
          schema: { type: 'integer', minimum: 1, maximum: 200, default: 50 },
        },
        { name: 'offset', in: 'query', schema: { type: 'integer', minimum: 0, default: 0 } },
      );
      if (e.service === 'reports')
        for (const name of ['from', 'to'])
          parameters.push({
            name,
            in: 'query',
            required: true,
            schema: { type: 'string', format: 'date' },
          });
    }
    paths[path][e.method] = {
      operationId: e.action + '_' + e.permission,
      summary: e.summary,
      description: e.detail,
      tags: [e.service],
      security: e.permission === 'public' ? [] : [{ bearerAuth: [] }],
      parameters,
      ...(e.method !== 'get'
        ? {
            requestBody: {
              required: true,
              content: { 'application/json': { schema: jsonSchema(schemas[e.schema]) } },
            },
          }
        : {}),
      responses: {
        200: { description: 'Thành công: {data, requestId}' },
        201: { description: 'Đã tạo tài nguyên: {data, requestId}' },
        400: { description: 'Dữ liệu không hợp lệ' },
        401: { description: 'Cần xác thực' },
        403: { description: 'Sai quyền hoặc mạng' },
        404: { description: 'Không tìm thấy' },
        409: { description: 'Trạng thái xung đột hoặc key khác nội dung' },
        429: { description: 'Quá nhiều yêu cầu' },
        500: { description: 'Lỗi nội bộ; dùng requestId để đối chiếu' },
      },
    };
  }
  return {
    openapi: '3.1.0',
    info: { title: 'Sushi Dawn Backend', version: '0.1.0' },
    servers: [{ url: '/api/v1' }],
    paths,
    components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } } },
  };
}
