/* Read-only backup. Never writes to Supabase, never prints credentials or row contents. */
const fs=require('fs/promises'),path=require('path'),crypto=require('crypto');
const {createClient}=require('@supabase/supabase-js');
const url=process.env.NEXT_PUBLIC_SUPABASE_URL||'https://olgrimictocmxhhwragu.supabase.co';
const output=process.argv[2];if(!output)throw Error('Pass an output directory outside the repository.');
const db=createClient(url,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
async function save(name,data){const bytes=Buffer.isBuffer(data)?data:Buffer.from(JSON.stringify(data));await fs.writeFile(path.join(output,name),bytes,{mode:0o600});return {file:name,sha256:hash(bytes),bytes:bytes.length};}
(async()=>{
 await fs.mkdir(output,{recursive:true,mode:0o700});await fs.mkdir(path.join(output,'objects'),{recursive:true,mode:0o700});
 const manifest={started_at:new Date().toISOString(),project:'olgrimictocmxhhwragu',tables:[],objects:[],files:[]};
 const {data:schema,error:schemaError}=await db.schema('public').rpc('yw_export_backup_20261205');
 if(schemaError)throw Error('Snapshot function unavailable: '+schemaError.message);
 manifest.files.push(await save('database-snapshot.json',schema));
 manifest.tables=Object.entries(schema.tables).map(([name,rows])=>({name,rows:rows.length}));
 console.log('Consistent database snapshot saved:',manifest.tables.length,'tables');
 const {data:buckets,error}=await db.storage.listBuckets();if(error)throw Error('Buckets could not be enumerated');
 manifest.files.push(await save('storage-buckets.json',buckets));
 const objects=[];
 async function list(bucket,prefix=''){
  for(let offset=0;;offset+=100){const {data,error}=await db.storage.from(bucket).list(prefix,{limit:100,offset,sortBy:{column:'name',order:'asc'}});if(error)throw Error('Storage listing failed');for(const item of data){const name=prefix?prefix+'/'+item.name:item.name;if(!item.id)await list(bucket,name);else objects.push({bucket,name,id:item.id,metadata:item.metadata});}if(data.length<100)break;}
 }
 for(const bucket of buckets)await list(bucket.id);
 console.log('Storage objects discovered:',objects.length);
 let cursor=0;
 await Promise.all(Array.from({length:4},async()=>{while(cursor<objects.length){const item=objects[cursor++];const {data,error}=await db.storage.from(item.bucket).download(item.name);if(error)throw Error('Storage object download failed');const bytes=Buffer.from(await data.arrayBuffer()),filename='objects/'+hash(Buffer.from(item.bucket+'/'+item.name));const saved=await save(filename,bytes);manifest.objects.push({...item,...saved});if(manifest.objects.length%50===0)console.log('Objects backed up:',manifest.objects.length,'/',objects.length);}}));
 manifest.finished_at=new Date().toISOString();await save('manifest.json',manifest);
 // Verify all copied bytes before reporting success.
 for(const file of [...manifest.files,...manifest.objects]){const bytes=await fs.readFile(path.join(output,file.file));if(hash(bytes)!==file.sha256)throw Error('Backup verification failed');}
 console.log('Backup verified:',manifest.tables.reduce((n,t)=>n+t.rows,0),'rows and',manifest.objects.length,'objects.');
})().catch(e=>{console.error(e.message);process.exit(1)});
