import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../dist');
if(!fs.existsSync(path.join(root,'index.html')))throw new Error('Run npm run build first.');
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json','.wasm':'application/wasm','.glb':'model/gltf-binary','.otf':'font/otf','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.mp4':'video/mp4','.bin':'application/octet-stream'};
const server=http.createServer((req,res)=>{
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
 let url;try{url=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}catch{res.writeHead(400);res.end();return;}
 if(url==='/health'){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({ok:true,app:'DexHCI',version:'1.0.0'}));return;}
 const file=path.resolve(root,'.'+(url.endsWith('/')?url+'index.html':url));
 if(!file.startsWith(root+path.sep)||url.split('/').some(s=>s.startsWith('.'))){res.writeHead(403);res.end();return;}
 fs.stat(file,(err,stat)=>{
  if(err||!stat.isFile()){res.writeHead(404);res.end('Not found');return;}
  const etag='W/"'+stat.size+'-'+Math.trunc(stat.mtimeMs)+'"';
  if(req.headers['if-none-match']===etag){res.writeHead(304,{'ETag':etag});res.end();return;}
  let start=0,end=stat.size-1,code=200;const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
  if(range){start=+range[1];end=range[2]?Math.min(+range[2],end):end;if(start>end){res.writeHead(416,{'Content-Range':`bytes */${stat.size}`});res.end();return;}code=206;}
  const headers={'Content-Type':types[path.extname(file)]||'application/octet-stream','Content-Length':end-start+1,'Accept-Ranges':'bytes','Cache-Control':/\.(html|js|mjs|json|css)$/.test(file)?'no-cache':'public, max-age=3600','ETag':etag,'X-Content-Type-Options':'nosniff','Permissions-Policy':'camera=(self), microphone=()','Referrer-Policy':'same-origin'};
  if(code===206)headers['Content-Range']=`bytes ${start}-${end}/${stat.size}`;res.writeHead(code,headers);if(req.method==='HEAD'){res.end();return;}fs.createReadStream(file,{start,end}).on('error',()=>res.destroy()).pipe(res);
 });
});
const port=Number(process.env.PORT||5173),host=process.env.HOST||'127.0.0.1';server.listen(port,host,()=>console.log(`DexHCI → http://${host}:${port}`));server.on('error',e=>{console.error(e.message);process.exit(1);});
