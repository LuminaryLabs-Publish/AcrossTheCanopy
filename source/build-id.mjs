import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

// Identify what was compiled, even when running from an exported worktree.
// Exclude local test outputs, benchmark reports, node_modules and dist.
export function buildId(){
  const root=fileURLToPath(new URL('.',import.meta.url));
  const files=['package.json','package-lock.json','index.html','vite.config.js','build-id.mjs'];
  for(const dir of ['src','public','data','production']){
    for(const entry of readdirSync(resolve(root,dir),{recursive:true,withFileTypes:true})){
      if(entry.isFile()){
        const path=resolve(entry.parentPath,entry.name).slice(root.length);
        files.push(path.replaceAll('\\','/'));
      }
    }
  }
  const hash=createHash('sha256');
  for(const path of files.sort()){
    const bytes=readFileSync(resolve(root,path));
    hash.update(JSON.stringify([path,bytes.byteLength])).update(bytes);
  }
  return hash.digest('hex');
}
