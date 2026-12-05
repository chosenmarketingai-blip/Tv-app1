import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const server=spawn('python',['-m','http.server','8765','--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
try {
  await new Promise(r=>setTimeout(r,1300));
  browser=await chromium.launch({headless:true, executablePath:process.env.STREAM_ONE_CHROMIUM || undefined});
  const page=await browser.newPage();
  await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8765/')?r.continue():r.abort());
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto('http://127.0.0.1:8765/index.html',{waitUntil:'domcontentloaded'});
  const rows=await page.evaluate(()=>data.filter(meetsReleaseYear).map(d=>({title:d[0],year:d[2],type:d[4],artwork:d[7]||null,...(tubiSources.has(d)?{source:tubiSources.get(d).url}:{}),embedded:filmMetadata.has(d)||episodeMap.has(d)||distributorSeasons.has(d[0])||d[0]==='Big Buck Bunny'})));
  const status=await page.locator('#streamVersion34').textContent().catch(()=>null);
  if(!status||!status.includes('Ready')||errors.length)throw new Error('Catalog initialization not clean: '+JSON.stringify({status,errors}));
  const unique=[...new Map(rows.filter(d=>['Movies','Series'].includes(d.type)&&typeof d.title==='string'&&Number.isInteger(d.year)).map(d=>[d.title+'|'+d.year,d])).values()];
  if(unique.length<75)throw new Error('Unexpectedly small runtime catalog: '+unique.length);
  fs.writeFileSync('runtime-catalog.json',JSON.stringify(unique,null,2)+'\n');
  console.log('Runtime catalog:',unique.length,'titles;',unique.filter(d=>d.embedded).length,'with configured embedded sources');
} finally {if(browser)await browser.close();server.kill();}
