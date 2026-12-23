// Installe-t-il vraiment la dernière version publiée ? usage : node tests/maj.cjs <exécutable d'une vieille version installée> <version attendue>
const {_electron}=require('playwright-core');const {execFileSync}=require('child_process');
const exe=process.argv[2],want=process.argv[3],wait=ms=>new Promise(r=>setTimeout(r,ms));
const ver=()=>{try{return execFileSync('powershell',['-NoProfile','-Command',`(Get-Item '${exe}').VersionInfo.ProductVersion`]).toString().trim()}catch(e){return '?'}};
(async()=>{
 console.log('avant :',ver());
 const a=await _electron.launch({executablePath:exe,args:['--no-sandbox'],timeout:60000});const p=await a.firstWindow();
 for(let i=0;i<60;i++){if(await p.evaluate("typeof addRoom==='function'&&typeof doc==='object'").catch(()=>false))break;await wait(1000)}await p.waitForTimeout(1500);await p.evaluate("addRoom({x:0,y:0},{x:400,y:300});commit()");
 await p.waitForSelector('#upd:not([hidden])',{timeout:240000});console.log(await p.textContent('#updv'));
 p.click('#updgo').catch(()=>{});
 for(let i=0;i<60;i++){await wait(3000);if(ver().startsWith(want))break}
 console.log('après :',ver());if(!ver().startsWith(want))process.exit(1);
 await wait(8000);try{execFileSync('taskkill',['/F','/T','/IM','Koalaplan.exe'])}catch(e){console.log('KO : pas relancée');process.exit(1)}
 await wait(1500);const b=await _electron.launch({executablePath:exe,args:['--no-sandbox'],timeout:60000});const q=await b.firstWindow();await q.waitForTimeout(1500);
 const n=await q.evaluate('doc.walls.length'),v=await q.evaluate('APP_VERSION');console.log('plan conservé :',n,'murs, version',v);await b.close();process.exit(n===4&&v===want?0:1);
})().catch(e=>{console.error(e);process.exit(1)});
