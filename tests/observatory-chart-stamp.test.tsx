import {expect,it} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {ChartInspector,ChartTooltip} from '../src/observatory/ChartScrub';

it.each([
 ['2026-09-30T23:59:00Z','Sep 30, 2026, 11:59 PM UTC'],
 ['2026-10-01T00:04:00Z','Oct 1, 2026, 12:04 AM UTC'],
 ['2026-12-18T12:00:00Z','Dec 18, 2026, 12:00 PM UTC'],
 ['2026-12-18T13:56:00Z','Dec 18, 2026, 1:56 PM UTC'],
])('keeps the same UTC reading in the prepared tooltip and slider at %s',(iso,expected)=>{
 const at=Date.parse(iso),point={at,value:'12'};
 expect(renderToStaticMarkup(<ChartTooltip {...point} x={50}/>)).toContain('>'+expected+'</time>');
 expect(renderToStaticMarkup(<ChartInspector label="Records" points={[point]}><svg/></ChartInspector>))
  .toContain('aria-valuetext="12 · '+expected+'"');
});
