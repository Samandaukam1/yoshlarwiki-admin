// Optional offline rehearsal against a private backup; no network and no record contents printed.
const {PGlite}=require('@electric-sql/pglite'),fs=require('fs'),assert=require('assert'),path=require('path');
const quote=s=>'"'+s.replace(/"/g,'""')+'"';
(async()=>{const snapshot=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),db=await PGlite.create();
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create function auth.uid() returns uuid language sql as $$select null::uuid$$;create function can_write() returns boolean language sql as $$select false$$;`);
const enums=new Map();for(const row of snapshot.enums){if(!enums.has(row.type))enums.set(row.type,[]);enums.get(row.type).push(row);}
for(const [name,values] of enums)await db.exec(`create type public.${quote(name)} as enum (${values.sort((a,b)=>a.order-b.order).map(x=>"'"+x.value.replace(/'/g,"''")+"'").join(',')})`);
const colsByTable=new Map();for(const col of snapshot.columns){if(!colsByTable.has(col.table_name))colsByTable.set(col.table_name,[]);colsByTable.get(col.table_name).push(col);}
const array=v=>'{'+v.map(x=>x===null?'NULL':'"'+String(x).replace(/\\/g,'\\\\').replace(/"/g,'\\"')+'"').join(',')+'}';
for(const [name,rows] of Object.entries(snapshot.tables)){
 const cols=colsByTable.get(name).sort((a,b)=>a.ordinal_position-b.ordinal_position);
 const definitions=cols.map(c=>{let type=c.data_type==='USER-DEFINED'?`public.${quote(c.udt_name)}`:c.data_type==='ARRAY'?quote(c.udt_name.slice(1))+'[]':c.data_type;return quote(c.column_name)+' '+type+(c.column_default&&!c.column_default.includes('nextval(')?' default '+c.column_default:'')+(c.is_nullable==='NO'?' not null':'');});
 await db.exec(`create table public.${quote(name)} (${definitions.join(',')})`);
 for(const row of rows){const values=cols.map(c=>{const v=row[c.column_name];return c.data_type==='ARRAY'&&Array.isArray(v)?array(v):v!==null&&['json','jsonb'].includes(c.data_type)?JSON.stringify(v):v;});await db.query(`insert into public.${quote(name)} (${cols.map(c=>quote(c.column_name)).join(',')}) values (${values.map((_,i)=>'$'+(i+1)).join(',')})`,values);}
}
for(const index of snapshot.indexes)if(index.indexdef.startsWith('CREATE UNIQUE INDEX'))await db.exec(index.indexdef);
const beforeCandidates=(await db.query('select id,slug,portrait_url,post_url from candidates order by id')).rows;
const beforeCertificates=(await db.query('select id,code from certificates order by id')).rows;
const beforeAccounts=(await db.query('select candidate_id,login,password_hash from candidate_accounts order by id')).rows;
await db.exec(fs.readFileSync(path.resolve(__dirname,'../supabase/migrations/20261205_yoshlarwiki_25.sql'),'utf8'));
assert.deepEqual((await db.query('select id,slug,portrait_url,post_url from candidates order by id')).rows,beforeCandidates);
assert.deepEqual((await db.query('select id,code from certificates order by id')).rows,beforeCertificates);
assert.deepEqual((await db.query('select candidate_id,login,password_hash from candidate_accounts order by id')).rows,beforeAccounts);
console.log('Backup-schema rehearsal passed:',Object.keys(snapshot.tables).length,'tables; profile IDs/URLs/photos, certificates and login hashes preserved.');await db.close();})().catch(e=>{console.error('Offline schema rehearsal failed:',e.message);process.exit(1)});
