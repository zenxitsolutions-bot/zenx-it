// Dedicated disposable database: never run integration writes against the application's data.
import 'dotenv/config';
import mysql from 'mysql2/promise';
import { randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
if (process.env.NODE_ENV === 'production') throw new Error('Tests cannot run in production');
const uri = new URL(process.env.MYSQL_URL || 'mysql://root:@127.0.0.1:3306/nourishly');
uri.pathname = '/';
const connection = await mysql.createConnection(uri.toString());
const database = `zenx_payment_test_${randomBytes(6).toString('hex')}`;
if (!/^zenx_payment_test_[a-f0-9]{12}$/.test(database)) throw new Error('Invalid temporary database name');
try {
  await connection.query(`CREATE DATABASE \`${database}\``);
  uri.pathname = `/${database}`;
  const env = { ...process.env, MYSQL_URL: uri.toString(), NODE_ENV: 'test', RUN_INTEGRATION_TESTS: '1', EMAIL_TRANSPORT: 'console', LEGACY_COMPANY_ID: '', COMPANY_PAYMENTS_ENCRYPTION_KEY: randomBytes(32).toString('hex') };
  await run(process.execPath, ['src/db/migrate.js'], { env, maxBuffer: 2e6 });
  const result = await run(process.execPath, ['--test', 'tests/integration/companyPayments.test.js'], { env, maxBuffer: 2e6 });
  console.log(result.stdout);
} catch (error) {
  console.error(error.stdout || error.code || 'Company payment integration tests failed');
  process.exitCode = 1;
} finally {
  await connection.query(`DROP DATABASE \`${database}\``);
  await connection.end();
}
