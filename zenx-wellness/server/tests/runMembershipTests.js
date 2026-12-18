// Membership enrolment writes only to a uniquely named, disposable database.
import 'dotenv/config';
import mysql from 'mysql2/promise';
import { randomBytes, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
if (process.env.NODE_ENV === 'production') throw new Error('Tests cannot run in production');
const uri = new URL(process.env.MYSQL_URL || 'mysql://root:@127.0.0.1:3306/nourishly');
uri.pathname = '/';
const connection = await mysql.createConnection(uri.toString());
const database = `zenx_membership_test_${randomBytes(6).toString('hex')}`;
if (!/^zenx_membership_test_[a-f0-9]{12}$/.test(database)) throw new Error('Invalid disposable database name');
try {
  await connection.query(`CREATE DATABASE \`${database}\``);
  // Exercise an existing pre-defaults membership table as well as fresh schema creation.
  await connection.query(`CREATE TABLE \`${database}\`.program_plans (
    id VARCHAR(36) PRIMARY KEY, company_id VARCHAR(36) NOT NULL,
    name VARCHAR(255) NOT NULL, description TEXT NULL, active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    KEY idx_program_plans_company (company_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  const company = randomUUID(), legacyPlan = randomUUID();
  await connection.query(`INSERT INTO \`${database}\`.program_plans (id,company_id,name) VALUES (?,?,?)`, [legacyPlan, company, 'Legacy membership before defaults']);
  uri.pathname = `/${database}`;
  const env = { ...process.env, MYSQL_URL: uri.toString(), NODE_ENV: 'test', RUN_INTEGRATION_TESTS: '1',
    EMAIL_TRANSPORT: 'console', LEGACY_COMPANY_ID: '', COMPANY_PAYMENTS_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
    MEMBERSHIP_TEST_COMPANY: company, MEMBERSHIP_TEST_LEGACY_PLAN: legacyPlan };
  await run(process.execPath, ['src/db/migrate.js'], { env, maxBuffer: 2e6 });
  await run(process.execPath, ['src/db/migrate.js'], { env, maxBuffer: 2e6 });
  const result = await run(process.execPath, ['--test', 'tests/integration/membershipDefaults.test.js', 'tests/integration/enquiryClientFields.test.js'], { env, maxBuffer: 3e6 });
  console.log(result.stdout);
} catch (error) {
  console.error(error.stdout || error.code || 'Membership integration tests failed');
  if (error.stderr) console.error(error.stderr);
  process.exitCode = 1;
} finally {
  await connection.query(`DROP DATABASE \`${database}\``);
  await connection.end();
}
