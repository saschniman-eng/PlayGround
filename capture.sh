#!/usr/bin/env bash
set -euo pipefail
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"
: "${CAPTURE_URL:?Set CAPTURE_URL to the exact preview URL.}"
: "${CAPTURE_DIR:?Set CAPTURE_DIR to an evidence directory outside the source tree.}"
case "$CAPTURE_URL" in http://*|https://*) ;; *) echo 'CAPTURE_URL must be an http(s) URL.' >&2; exit 1;; esac
case "$(realpath -m "$CAPTURE_DIR")/" in "$PROJECT_DIR"/*) echo 'CAPTURE_DIR must be outside the source tree.' >&2; exit 1;; esac
/usr/bin/time -p mkdir -p "$CAPTURE_DIR"
/usr/bin/time -p node <<'NODE'
const {createRequire}=require('node:module');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const requireFrom=createRequire(join(process.env.HOME,'.local/share/omgithub-playwright/package.json'));
const {chromium}=requireFrom('playwright');
const runtime=join(process.env.HOME,'.local/share/omgithub-playwright');
const config=JSON.parse(readFileSync(join(runtime,process.platform==='darwin'?'metal.json':'linux.json'),'utf8'));
const url=process.env.CAPTURE_URL,dir=process.env.CAPTURE_DIR;
if(process.platform==='linux'&&!process.env.DISPLAY)process.env.DISPLAY=':'+readFileSync(join(runtime,'display'),'utf8').trim();
const timed=async(label,fn)=>{const t=Date.now();try{return await fn()}finally{console.log(`${label}: ${(Date.now()-t)/1000}s`)}};
const fail=(message,code=1)=>Object.assign(new Error(message),{exitCode:code});
let browser;
(async()=>{
 try{
  browser=await timed('browser launch',()=>chromium.launch({...config.browser.launchOptions,timeout:30000})).catch(e=>{throw fail(`Browser launch failed: ${e.message}`,75)});
  for(const [name,viewport] of [['desktop',{width:1280,height:900}],['mobile',{width:390,height:844}]]){
   const context=await browser.newContext({viewport,isMobile:name==='mobile',hasTouch:name==='mobile'});
   const page=await context.newPage();page.setDefaultTimeout(25000);const defects=[];
   page.on('pageerror',e=>defects.push(`page error: ${e.message}`));
   page.on('response',r=>{if(r.status()>=400&&new URL(r.url()).origin===new URL(url).origin)defects.push(`HTTP ${r.status()} ${r.url()}`)});
   let response;
   try{response=await timed(`${name} navigation`,()=>page.goto(url,{waitUntil:'domcontentloaded',timeout:45000}))}
   catch(e){throw fail(`${name} navigation failed: ${e.message}`,75)}
   if(!response?.ok())throw fail(`Preview returned HTTP ${response?.status()}`,[408,429,500,502,503,504].includes(response?.status())?75:1);
   try{
    await page.locator('#slope').waitFor({state:'visible',timeout:15000});
    await page.waitForFunction(()=>{const c=document.querySelector('#slope');if(!c||c.width<1||c.height<1)return false;const ctx=c.getContext('2d');if(!ctx)return false;const p=ctx.getImageData(Math.floor(c.width*.5),Math.floor(c.height*.5),1,1).data;return p[3]>0},{timeout:15000});
    await page.waitForTimeout(400);
    const start=page.locator('#start');
    if(await start.isVisible())await start.click();
    await page.waitForFunction(()=>Number(document.querySelector('#speed')?.textContent)>0,{timeout:10000});
    await page.waitForTimeout(700);
   }catch(e){throw fail(`${name} rendering/gameplay defect: ${e.message}`,1)}
   if(defects.length)throw fail(`${name} page defects: ${defects.join('; ')}`,1);
   await timed(`${name} screenshot`,()=>page.screenshot({path:join(dir,`final-${name}.png`),fullPage:false,timeout:30000}).catch(e=>{throw fail(`Screenshot failed: ${e.message}`,browser.isConnected()?1:75)}));
   await context.close();console.log(`${name} rendered and captured.`);
  }
 }catch(e){console.error(e);process.exitCode=e.exitCode||1}
 finally{if(browser)try{await timed('browser close',()=>browser.close())}catch(e){console.error(e);process.exitCode||=75}}
})();
NODE
