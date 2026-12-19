/**
 * GHI CHÚ ĐỌC MÃ — scripts/vietnamese-schema.cjs
 * Vai trò: Công cụ chuyển đổi schema/tên định danh dùng một lần.
 * Luồng: Đọc tài liệu ánh xạ → phân tích SQL/mã nguồn → sinh các bản chuyển đổi và đối chiếu → ghi file kết quả.
 * Lưu ý: Đây là công cụ chạy riêng, có thể ghi dữ liệu hoặc file; đọc cấu hình/điều kiện trước khi chạy, không chạy chỉ để xem giải thích.
 */
// One-time, reviewable transformation. Historical migrations remain byte-for-byte unchanged.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const ts=require('typescript');
const backend=path.resolve(__dirname,'..'),workspace=path.resolve(backend,'../../..');
const modules=path.join(workspace,'Sushi-Dawn-Thiet-ke-Database-v2-2026-10-24/docs/database/modules');
const reference=fs.readFileSync(path.join(modules,'../phan-nhom-bang-va-ten-viet-khong-dau.md'),'utf8');
const tables={},columns={};
for(const line of reference.split(/\r?\n/)){
 const m=line.match(/^\| `([a-z_]+)` \| `([a-z_]+)` \| (.+) \|$/);if(!m)continue;
 tables[m[1]]=m[2];for(const pair of m[3].matchAll(/`([a-z0-9_]+)` → `([a-z0-9_]+)`/g))columns[pair[1]]??=pair[2];
}
// Shared column names deliberately use one spelling across all tables, so SELECT *
// has a deterministic mapping back to the existing API/domain contract.
Object.assign(columns,{starts_at:'khuyen_mai_bat_dau_luc',ends_at:'khuyen_mai_ket_thuc_luc',name:'ten',code:'ma',active:'dang_hoat_dong',description:'mo_ta',quantity:'so_luong',amount_vnd:'so_tien_vnd',staff_id:'nhan_vien_id',last_seen_at:'truy_cap_gan_nhat_luc',token_hash:'ma_bam_token',request_hash:'ma_bam_yeu_cau',scope:'pham_vi',response:'phan_hoi_json',delivered_at:'chuyen_luc',revenue_date:'ngay_doanh_thu',net_revenue_vnd:'doanh_thu_thuan_vnd'});
Object.assign(tables,{api_receipts:'bien_nhan_api',print_outbox:'hang_doi_chuyen_in',effective_payments:'khoan_thanh_toan_hieu_luc',revenue_daily:'doanh_thu_theo_ngay'});
const all={...columns,...tables};
// SQL lexical scanner: identifiers only; preserve enum values, JSON keys, comments,
// constraint names, function names not in the mapping and bound placeholders.
function translate(sql){return sql.replace(/--[^\r\n]*|\/\*[\s\S]*?\*\/|'(?:''|[^'])*'|"(?:""|[^"])*"|\b[a-z_][a-z0-9_]*\b/gi,t=>{
 if(t.startsWith("'")||t.startsWith('--')||t.startsWith('/*'))return t;
 if(t.startsWith('"')){const k=t.slice(1,-1);return '"'+(all[k]??k)+'"';}return all[t]??t;
});}
const schemaByDb={};
for(const db of ['management','operations','finance']){
 const folder=path.join(backend,'migrations',db);
 const files=fs.readdirSync(folder).filter(n=>n.endsWith('.sql')&&!n.startsWith('005_')).sort();
 const schema=files.map(n=>fs.readFileSync(path.join(folder,n),'utf8')).join('\n');
 const models=[];
 for(const m of schema.matchAll(/CREATE TABLE buffet\.([a-z_]+)\s*\(([\s\S]*?)\);/g)){
  const cols=[...m[2].matchAll(/(?:^|,)\s*([a-z_][a-z0-9_]*)\s+(?:uuid|text|boolean|timestamptz|smallint|integer|bigint|jsonb|bytea)\b/gm)].map(c=>c[1]);
  if(!tables[m[1]])throw new Error('Unmapped table '+m[1]);for(const c of cols)if(!columns[c])throw new Error('Unmapped column '+m[1]+'.'+c);
  models.push({old:m[1],name:tables[m[1]],columns:cols});
 }
 schemaByDb[db]=models;
 let migration='-- Rename physical tables/columns only. Existing rows, FKs, indexes and values are preserved.\n';
 for(const model of models){migration+=`ALTER TABLE buffet.${model.old} RENAME TO ${model.name};\n`;for(const c of model.columns)if(c!==columns[c])migration+=`ALTER TABLE buffet.${model.name} RENAME COLUMN ${c} TO ${columns[c]};\n`;}
 const views=db==='finance'?[['revenue_daily',['revenue_date','net_revenue_vnd']],['effective_payments',['id','invoice_id','checkout_revision','method','received_amount_vnd','cash_change_vnd','applied_amount_vnd','bank_account_id','bank_transaction_reference','actual_received_at','confirmed_at','confirmed_by','record_origin','offline_reference','recorded_at']]]:[];
 for(const [name,cols] of views){migration+=`ALTER VIEW buffet.${name} RENAME TO ${tables[name]};\n`;for(const c of cols)if(c!==columns[c])migration+=`ALTER VIEW buffet.${tables[name]} RENAME COLUMN ${c} TO ${columns[c]};\n`;}
 fs.writeFileSync(path.join(folder,'005_vietnamese_identifiers.sql'),migration);
 const original=path.join(modules,`sushi_${db}.sql`),backup=path.join(modules,'legacy-en',`sushi_${db}.sql`);fs.mkdirSync(path.dirname(backup),{recursive:true});if(!fs.existsSync(backup))fs.copyFileSync(original,backup);
 // Full fresh-install script includes supporting backend tables and migration ledger.
 let standalone=`-- Sushi Dawn: schema tieng Viet khong dau. Database sushi_${db}.\n-- CHI chay tren database rong. Neu da co bang, dung npm run db:migrate.\nBEGIN;\n`;
 standalone+=translate(schema.replace(/^BEGIN;\s*$/gm,'').replace(/^COMMIT;\s*$/gm,''));
 standalone+='\nCREATE TABLE public.api_migrations(name text PRIMARY KEY,sha256 text NOT NULL,applied_at timestamptz NOT NULL DEFAULT now());\n';
 for(const file of [...files,'005_vietnamese_identifiers.sql']){const raw=fs.readFileSync(path.join(folder,file),'utf8');const hash=crypto.createHash('sha256').update(raw).digest('hex');standalone+=`INSERT INTO public.api_migrations(name,sha256) VALUES('${file}','${hash}');\n`;}
 standalone+='COMMIT;\n';fs.writeFileSync(original,standalone);
}
const reverse=Object.fromEntries(Object.entries(columns).map(([en,vi])=>[vi,en]));if(Object.keys(reverse).length!==Object.keys(columns).length)throw new Error('Ambiguous column mapping: '+JSON.stringify(Object.entries(columns).filter(([en,vi])=>Object.values(columns).filter(v=>v===vi).length>1)));
fs.writeFileSync(path.join(backend,'src/repositories/row-names.ts'),`// Physical Vietnamese identifiers -> stable existing API/domain row properties.\nexport const columnNames: Record<string,string> = ${JSON.stringify(columns,null,2)};\nconst reverse: Record<string,string> = ${JSON.stringify(reverse,null,2)};\nexport function normalizeRows<T extends Record<string,any>>(rows:T[]):T[] { return rows.map(row=>Object.fromEntries(Object.entries(row).map(([key,value])=>[reverse[key]??key,value])) as T); }\n`);
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);}
// Transform actual SQL literal contents, leaving API paths, TS property names and JSON
// keys intact. Partial template segments are included when the template contains SQL.
for(const file of [...walk(path.join(backend,'src')),...walk(path.join(backend,'tests')),path.join(backend,'scripts/bootstrap.ts')].filter(f=>f.endsWith('.ts')&&!f.endsWith('row-names.ts'))){
 let source=fs.readFileSync(file,'utf8');const ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true);const edits=[];
 function visit(node){
  if(ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node)){
   if(/\b(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER)\b/i.test(node.text)&&!node.text.includes('CREATE TABLE IF NOT EXISTS public.api_migrations')){
    const start=node.getStart(ast)+1,end=node.getEnd()-1,raw=source.slice(start,end);edits.push({start,end,text:translate(raw)});
   }
  }else if(ts.isTemplateExpression(node)&&/\b(SELECT|INSERT|UPDATE|DELETE)\b/i.test(node.getText(ast))){
   const segments=[node.head,...node.templateSpans.map(s=>s.literal)];for(const segment of segments){const start=segment.getStart(ast)+1,end=segment.getEnd()-(ts.isTemplateTail(segment)?1:2);edits.push({start,end,text:translate(source.slice(start,end))});}return;
  }
  ts.forEachChild(node,visit);
 }visit(ast);for(const e of edits.sort((a,b)=>b.start-a.start))source=source.slice(0,e.start)+e.text+source.slice(e.end);fs.writeFileSync(file,source);
}
const mapping={databases:schemaByDb,tables,columns,notes:'Shared name/code/quantity fields use ten/ma/so_luong consistently; API JSON and enum values remain unchanged.'};
fs.writeFileSync(path.join(backend,'docs/database-names.json'),JSON.stringify(mapping,null,2)+'\n');
let md='# Đối chiếu tên database, bảng và cột\n\nBa database và schema buffet giữ nguyên. Tên vật lý dùng snake_case tiếng Việt không dấu. Các trường dùng chung được thống nhất: name → ten, code → ma, quantity → so_luong, active → dang_hoat_dong. API JSON, giá trị trạng thái, hash và snapshot lịch sử không bị đổi.\n\n';
for(const [db,models] of Object.entries(schemaByDb)){md+=`## sushi_${db}\n\n| Bảng cũ | Bảng mới |\n|---|---|\n`+models.map(m=>`| ${m.old} | ${m.name} |`).join('\n')+'\n\n';for(const m of models)md+=`### ${m.name}\n\n| Cột cũ | Cột mới |\n|---|---|\n`+m.columns.map(c=>`| ${c} | ${columns[c]} |`).join('\n')+'\n\n';}
md+='## View\n\n| Tên cũ | Tên mới |\n|---|---|\n| revenue_daily | doanh_thu_theo_ngay |\n| effective_payments | khoan_thanh_toan_hieu_luc |\n\npublic.api_migrations là sổ kỹ thuật của migration runner, giữ nguyên để kiểm tra checksum và tiếp tục cài đặt cũ. Tên chỉ mục/ràng buộc và giá trị enum không đổi; tên bảng/cột nghiệp vụ đã đổi thật, không tạo view tiếng Anh giả bảng.\n';
fs.writeFileSync(path.join(backend,'docs/DATABASE-NAMES.md'),md);
console.log(JSON.stringify({tables:Object.values(schemaByDb).map(v=>v.length),columns:Object.keys(columns).length,views:2}));
