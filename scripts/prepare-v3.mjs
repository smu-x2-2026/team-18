// Produce a fresh, local Next.js source tree. Never read environment files or copy build output.
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root=fileURLToPath(new URL("../",import.meta.url));
const dist=resolve(root,"dist");
mkdirSync(dist,{recursive:true});
const live=process.argv.includes("--live");
const version=live?"v3.1":"v3";
const output=mkdtempSync(join(dist,"seulseul-"+version+"-"));
function copy(file){
  mkdirSync(dirname(join(output,file)),{recursive:true});
  copyFileSync(join(root,file),join(output,file));
}
function sources(dir){
  for(const item of readdirSync(join(root,dir),{withFileTypes:true})){
    const file=dir+"/"+item.name;
    if(item.name.startsWith(".")||file==="app/page.tsx"||item.name==="node_modules")continue;
    if(live&&["app/plan","app/v3","app/v2/page.tsx"].includes(file))continue;
    if(!live&&file==="app/v3.1")continue;
    if(item.isDirectory())sources(file);
    else if(item.isFile()&&/\.(tsx?|css|test\.mjs)$/.test(file))copy(file);
  }
}
for(const dir of ["app","lib","tests"])sources(dir);
for(const file of [
  "package.json","package-lock.json","next.config.ts","postcss.config.mjs","tsconfig.json","eslint.config.mjs",
  ".gitignore","data/v2.json","data/demo.json","public/PretendardVariable.woff2","public/Pretendard-LICENSE.txt","public/journey.svg",
])copy(file);
// Preserve the original development entry point. The release root and /v3 share one storage key.
writeFileSync(join(output,"app/page.tsx"),'export { default, metadata } from "./'+version+'/page";\n');
writeFileSync(join(output,".env.example"),"KAKAO_REST_API_KEY=\n");
if(live)writeFileSync(join(output,"vercel.json"),JSON.stringify({
  framework:"nextjs",
  redirects:["/v2","/v3"].map(source=>({source,destination:"/",permanent:false})),
},null,2)+"\n");
copyFileSync(join(root,"docs/5-spec/"+version+"-release.md"),join(output,"README.md"));
console.log(output);
