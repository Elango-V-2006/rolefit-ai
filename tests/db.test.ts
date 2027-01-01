import {PGlite} from '@electric-sql/pglite'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
test('PostgreSQL migration, owner isolation, role enforcement, foreign keys and cascade',async()=>{
const db=new PGlite()
await db.exec(`create schema auth;create role anon;create role authenticated;grant usage on schema auth to authenticated;create table auth.users(id uuid primary key,last_sign_in_at timestamptz);create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$;create function auth.jwt() returns jsonb language sql as $$select '{}'::jsonb$$;`)
await db.exec(readFileSync('supabase/migrations/001.sql','utf8').split('insert into storage.buckets')[0])
let a=crypto.randomUUID(),b=crypto.randomUUID()
await db.exec(`insert into auth.users(id) values('${a}'),('${b}');set role authenticated;set app.uid='${a}';insert into resumes(id,title) values('${a}','Private');set app.uid='${b}'`)
assert.equal((await db.query('select * from resumes')).rows.length,0)
await assert.rejects(db.exec(`insert into resume_sections(resumes_id) values('${a}')`))
await assert.rejects(db.exec('select metrics()'))
await db.exec(`set app.uid='${a}';select remove_account();reset role`)
assert.equal((await db.query('select * from resumes')).rows.length,0);await db.close()
})
