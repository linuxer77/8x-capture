#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
for pkg in "$HOME"/.npm/_npx/*/node_modules/playwright-core; do
  if [[ -f "$pkg/package.json" ]]; then
    export NODE_PATH="$(dirname "$pkg"):${NODE_PATH:-}"
    break
  fi
done
node <<'JS'
const { chromium } = require('playwright-core')
async function run() {
  const browser = await chromium.launch({executablePath:'/usr/bin/chromium'})
  try {
    for (const [name,host] of Object.entries({'screen-studio':'screen.studio',raycast:'www.raycast.com',vercel:'vercel.com'})) {
      const page = await browser.newPage({viewport:{width:1440,height:1000},colorScheme:'dark'})
      try {
        const response = await page.goto('https://'+host,{waitUntil:'domcontentloaded',timeout:45000})
        if (!response.ok()) throw Error('HTTP '+response.status())
        await page.waitForTimeout(3000)
        if (/just a moment|security checkpoint|access denied/i.test(await page.title())) throw Error('Blocked by site')
        await page.screenshot({path:name+'-hero.png'})
        for(let y=0;y<60000;y+=800) {
          const height = await page.evaluate(y=>{scrollTo(0,y);return document.documentElement.scrollHeight},y)
          await page.waitForTimeout(450)
          if(y+1000>=height) break
        }
        await page.evaluate(()=>scrollTo(0,0))
        await page.waitForTimeout(1500)
        await page.screenshot({path:name+'.png',fullPage:true})
      } catch(e) { console.error(host,e.message.split('\n')[0]); process.exitCode=1 }
      finally { await page.close() }
    }
  } finally { await browser.close() }
}
run().catch(e=>{console.error(e.message.slice(0,500));process.exitCode=1})
JS
