import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export async function vendor(){
 const copy=async(a,b)=>{await fs.mkdir(path.dirname(path.join(root,b)),{recursive:true});await fs.copyFile(path.join(root,a),path.join(root,b));};
 for(const name of ['three.module.js','three.core.js'])await copy('node_modules/three/build/'+name,'web/vendor/three/'+name);
 await fs.cp(path.join(root,'node_modules/three/examples/jsm'),path.join(root,'web/vendor/three/jsm'),{recursive:true});
 await copy('node_modules/@dimforge/rapier3d-compat/rapier.mjs','web/vendor/rapier/rapier.mjs');
 await copy('node_modules/@mediapipe/tasks-vision/vision_bundle.mjs','web/vendor/mediapipe/vision_bundle.mjs');
 for(const name of ['vision_wasm_internal.js','vision_wasm_nosimd_internal.js','vision_wasm_internal.wasm','vision_wasm_nosimd_internal.wasm'])await copy('node_modules/@mediapipe/tasks-vision/wasm/'+name,'web/vendor/mediapipe/wasm/'+name);
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){await vendor();console.log('Pinned browser dependencies prepared from node_modules.');}
