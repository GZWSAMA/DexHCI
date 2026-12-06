import {scenePackage} from './scene-manifest.js';
import {loadPackage} from './startup-assets.js';
export async function loadSceneAssets(){
 const bytes=globalThis.__palmSceneBytes??await loadPackage(scenePackage,'手部模型');
 const headerLength=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(0,true);
 if(headerLength>bytes.length-4)throw new Error('场景资源目录不完整');
 const entries=JSON.parse(new TextDecoder().decode(bytes.subarray(4,4+headerLength))),start=4+headerLength;
 const files=new Map(entries.map(e=>{if(!Number.isSafeInteger(e.offset)||!Number.isSafeInteger(e.bytes)||e.offset<0||e.bytes<0||start+e.offset+e.bytes>bytes.length)throw new Error('场景资源目录错误');return [e.path,bytes.subarray(start+e.offset,start+e.offset+e.bytes)];}));
 function read(path){const value=files.get(path);if(!value)throw new Error('场景资源不完整：'+path);return value;}
 return {json:path=>JSON.parse(new TextDecoder().decode(read(path))),buffer:path=>read(path).slice().buffer};
}
