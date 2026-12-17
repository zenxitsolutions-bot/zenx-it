import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { assertIntegrationTestsEnabled } from '../integrationOptIn.js';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import { createSession } from '../../src/models/AuthSession.js';
import { signAccessToken } from '../../src/utils/jwt.js';
assertIntegrationTestsEnabled();
const companies=[randomUUID(),randomUUID()], users={};
let server,base,reportId;
async function user(key,role,companyId,assigned=null){
 const id=randomUUID(),sid=randomUUID(),passwordHash='integration-only';
 await pool.query('INSERT INTO users (id,name,email,password_hash,role,company_id,assigned_dietitian_id) VALUES (?,?,?,?,?,?,?)',[id,key,id+'@reports.test',passwordHash,role,companyId,assigned]);
 await createSession({id:sid,kind:'wellness',accountId:id,companyId,refreshToken:randomUUID(),passwordHash,expiresAt:new Date(Date.now()+3600000)});
 users[key]={id,token:signAccessToken({id,role,companyId},sid)};
}
before(async()=>{
 for(const id of companies) await pool.query('INSERT INTO companies (id,name,slug) VALUES (?,?,?)',[id,'Report test',id]);
 await user('admin','admin',companies[0]);await user('dietitian','dietitian',companies[0]);await user('foreignAdmin','admin',companies[1]);
 await user('otherDietitian','dietitian',companies[0]);await user('client','client',companies[0],users.dietitian.id);await user('otherClient','client',companies[0]);
 server=app.listen(0,'127.0.0.1');await once(server,'listening');base='http://127.0.0.1:'+server.address().port+'/api/reports';
});
after(async()=>{server?.closeAllConnections();if(server)await new Promise(r=>server.close(r));await pool.end();});
const get=(key,suffix='',method='GET')=>fetch(base+suffix,{method,headers:{Authorization:'Bearer '+users[key].token}});
async function upload(bytes,name,type){const body=new FormData();body.append('file',new Blob([bytes],{type}),name);return fetch(base,{method:'POST',headers:{Authorization:'Bearer '+users.client.token},body});}
test('PDF and image originals are stored atomically and readable without disk files',async()=>{
 for(const [name,type,bytes] of [['report.pdf','application/pdf',Buffer.from('%PDF-1.4\nTest\n%%EOF')],['report.png','image/png',Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aOxkAAAAASUVORK5CYII=','base64')]]){
  const response=await upload(bytes,name,type);assert.equal(response.status,201);const report=await response.json();reportId=report._id;
  const [rows]=await pool.query('SELECT content,mime_type FROM report_files WHERE report_id=?',[reportId]);assert.deepEqual(rows[0].content,bytes);assert.equal(rows[0].mime_type,type);
  for(const key of ['client','dietitian','admin']){const file=await get(key,'/'+reportId+'/file');assert.equal(file.status,200);assert.equal(file.headers.get('content-type').split(';')[0],type);assert.deepEqual(Buffer.from(await file.arrayBuffer()),bytes);}
 }
 const list=await (await get('client')).json();assert.equal(list.length,2);assert.equal(JSON.stringify(list).includes('"content"'),false);
});
test('other clients, unassigned dietitians, foreign companies and anonymous users cannot read originals',async()=>{
 for(const [key,status] of [['otherClient',403],['otherDietitian',403],['foreignAdmin',404]])assert.equal((await get(key,'/'+reportId+'/file')).status,status);
 assert.equal((await fetch(base+'/'+reportId+'/file')).status,401);
});
test('unsafe disguised files are rejected and missing legacy files explain recovery',async()=>{
 assert.equal((await upload(Buffer.from('<html>unsafe</html>'),'unsafe.pdf','application/pdf')).status,400);
 const id=randomUUID();await pool.query('INSERT INTO reports (id,client_id,file_name,file_path) VALUES (?,?,?,?)',[id,users.client.id,'missing.pdf',randomUUID()+'.pdf']);
 const response=await get('client','/'+id+'/file');assert.equal(response.status,404);assert.match(await response.text(),/upload this report again/i);
});
test('deleting a report removes its stored original',async()=>{
 assert.equal((await get('admin','/'+reportId,'DELETE')).status,204);
 const [rows]=await pool.query('SELECT report_id FROM report_files WHERE report_id=?',[reportId]);assert.equal(rows.length,0);
});
test('large image upload stores only the smaller lossless original and serves matching type/name',async()=>{
 const buffer=await sharp({create:{width:800,height:900,channels:3,background:'#f0f0f0'}}).png({compressionLevel:0}).toBuffer();
 const response=await upload(buffer,'scan.png','image/png');assert.equal(response.status,201);
 const report=await response.json();assert.equal(report.fileName,'scan.webp');
 const [rows]=await pool.query('SELECT content,mime_type FROM report_files WHERE report_id=?',[report._id]);
 assert.ok(rows[0].content.length < buffer.length * .95);assert.equal(rows[0].mime_type,'image/webp');
 const served=await get('client','/'+report._id+'/file');assert.equal(served.status,200);assert.match(served.headers.get('content-disposition'),/scan.webp/);
 const result=Buffer.from(await served.arrayBuffer());assert.deepEqual(result,rows[0].content);
 assert.deepEqual(await sharp(result).raw().toBuffer(),await sharp(buffer).raw().toBuffer());
});
