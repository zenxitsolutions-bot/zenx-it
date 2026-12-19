// All writes are confined to a newly created disposable database.
import 'dotenv/config';
import mysql from 'mysql2/promise';
import { randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run=promisify(execFile);
if(process.env.NODE_ENV==='production') throw new Error('Tests cannot run in production');
const suites = {
  mealPlanner: 'tests/integration/mealPlanner.test.js',
  dateRangeFilters: 'tests/integration/dateRangeFilters.test.js',
  clientPlanOverview: 'tests/integration/clientPlanOverview.test.js',
  planTemplates: 'tests/integration/planTemplates.test.js',
  planTemplateActivities: 'tests/integration/planTemplateActivities.test.js',
  planTemplateMealState: 'tests/integration/planTemplateMealState.test.js',
  planSwapIsolation: 'tests/integration/planSwapIsolation.test.js',
  mealSwapTimezone: 'tests/integration/mealSwapTimezone.test.js',
  publicationDates: 'tests/integration/planPublicationDates.test.js',
};
const selected = process.argv.slice(2);
if (selected.some((name) => !Object.hasOwn(suites, name))) throw new Error('Unknown planner test suite');
const testFiles = (selected.length ? selected : Object.keys(suites)).map((name) => suites[name]);
const uri=new URL(process.env.MYSQL_URL||'mysql://root:@127.0.0.1:3306/nourishly');
uri.pathname='/';
const connection=await mysql.createConnection(uri.toString());
const database=`zenx_planner_test_${randomBytes(6).toString('hex')}`;
if(!/^zenx_planner_test_[a-f0-9]{12}$/.test(database)) throw new Error('Invalid temporary database');
try {
  await connection.query(`CREATE DATABASE \`${database}\``);
  uri.pathname=`/${database}`;
  const env={...process.env,MYSQL_URL:uri.toString(),NODE_ENV:'test',RUN_INTEGRATION_TESTS:'1',EMAIL_TRANSPORT:'console',LEGACY_COMPANY_ID:''};
  await run(process.execPath,['src/db/migrate.js'],{env,maxBuffer:2e6});
  const result=await run(process.execPath,['--test',...testFiles],{env,maxBuffer:2e6});
  console.log(result.stdout);
} catch(error) {console.error(error.stdout||error.code||'Planner tests failed');process.exitCode=1;}
finally {await connection.query(`DROP DATABASE \`${database}\``);await connection.end();}
