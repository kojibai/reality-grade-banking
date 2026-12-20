import {readFileSync} from 'node:fs';

const report=JSON.parse(readFileSync(process.argv[2],'utf8'));
const cases=report.testResults.flatMap(suite=>suite.assertionResults);
const incomplete=cases.filter(test=>test.status!=='passed');
for(const test of incomplete)console.error(test.status,test.fullName);
if(!report.success||!cases.length||incomplete.length||report.numTotalTests!==cases.length||
   report.numPassedTests!==cases.length||report.numPendingTests||report.numTodoTests){
 throw Error('Every collected test must run and pass');
}
console.log(`All ${cases.length} tests passed without skips.`);
