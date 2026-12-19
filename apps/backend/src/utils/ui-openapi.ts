// =============================================================================
// TIỆN ÍCH · Sinh tài liệu OpenAPI cho API giao diện (ui-v1)
// -----------------------------------------------------------------------------
// Luồng: đọc config/ui-catalog.json và quy ước dữ liệu -> dựng mô tả endpoint / schema / bảo mật
// -> trả tài liệu JSON (docs.controller gửi đi).
// =============================================================================
import catalog from '../config/ui-catalog.json' with { type: 'json' };
export function uiOpenapi() {
  const paths: Record<string, any> = {};
  for (const e of catalog.endpoints) {
    const path = e.path.replace('/api/v1', ''),
      parameters: any[] = [];
    for (const m of path.matchAll(/\{([^}]+)\}/g))
      parameters.push({
        name: m[1],
        in: 'path',
        required: true,
        schema: { type: 'string', ...(m[1] !== 'tableCode' ? { format: 'uuid' } : {}) },
      });
    for (const [name, description] of Object.entries((e.request as any).query ?? {}))
      parameters.push({ name, in: 'query', schema: { type: 'string' }, description });
    for (const [name, description] of Object.entries((e.request as any).headers ?? {}))
      parameters.push({
        name,
        in: 'header',
        schema: { type: 'string' },
        description,
        required: name === 'Idempotency-Key',
      });
    paths[path] ??= {};
    const body =
      (e.request as any).body ?? (!['GET', 'DELETE'].includes(e.method) ? e.request : null);
    paths[path][e.method.toLowerCase()] = {
      operationId: e.id,
      summary: e.summary,
      description: e.rules.join('\n') + '\nCác giới hạn hiện thực xem UI-API-COVERAGE.md.',
      tags: [e.group],
      parameters,
      security:
        e.auth === 'public'
          ? []
          : [
              {
                [e.auth === 'guest_device'
                  ? 'guestCookie'
                  : e.auth === 'manager'
                    ? 'managerCookie'
                    : e.auth === 'print_agent'
                      ? 'agentBearer'
                      : 'staffCookie']: [],
              },
            ],
      ...(body
        ? {
            requestBody: {
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: Object.fromEntries(
                      Object.entries(body)
                        .filter(([k]) => !['headers', 'path', 'query', 'multipart'].includes(k))
                        .map(([key, description]) => [
                          key,
                          {
                            description:
                              typeof description === 'string'
                                ? description
                                : JSON.stringify(description),
                          },
                        ]),
                    ),
                  },
                },
                ...((e.request as any).multipart
                  ? {
                      'multipart/form-data': {
                        schema: {
                          type: 'object',
                          properties: { file: { type: 'string', format: 'binary' } },
                        },
                      },
                    }
                  : {}),
              },
            },
          }
        : {}),
      responses: {
        [e.successStatus]: { description: JSON.stringify(e.response) },
        400: { description: 'Sai dữ liệu' },
        401: { description: 'Thiếu/hỏng phiên' },
        403: { description: 'Sai quyền/mạng/CSRF' },
        409: { description: 'Xung đột trạng thái hoặc khóa chống lặp' },
        412: { description: 'If-Match cũ' },
      },
      'x-validation-source': 'src/validators/ui.ts và schema trong src/models/*.model.ts',
      'x-design-gaps': e.designGaps,
    };
  }
  return {
    openapi: '3.1.0',
    info: {
      title: `Sushi Dawn UI API – ${catalog.endpoints.length} endpoints`,
      version: '2026-11-01',
      description:
        'Tài liệu đường dẫn, quyền và trường từ bộ api-v1. JSON Schema của body mô tả trường; điều kiện chi tiết được kiểm tra bởi Zod/service. Không coi mọi design gap ban đầu đã được nghiệm thu phần cứng.',
    },
    servers: [{ url: '/api/v1' }],
    paths,
    components: {
      securitySchemes: {
        guestCookie: { type: 'apiKey', in: 'cookie', name: 'sd_guest' },
        staffCookie: { type: 'apiKey', in: 'cookie', name: 'sd_staff' },
        managerCookie: { type: 'apiKey', in: 'cookie', name: 'sd_manager' },
        agentBearer: { type: 'http', scheme: 'bearer' },
      },
    },
  };
}
