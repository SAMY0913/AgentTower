import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {join,extname} from 'node:path'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('.',import.meta.url))
const three=join(root,'node_modules','three')
if(!existsSync(join(three,'build','three.module.js')))throw Error('请先运行 npm ci')
const mime={'.js':'text/javascript','.html':'text/html','.css':'text/css','.glb':'model/gltf-binary'}
export const server=createServer(async(req,res)=>{
  const url=req.url.split('?')[0]
  const name=url==='/'?'index.html':url.slice(1)
  try{
    const vendor=/^three\/(build|examples\/jsm)\/[a-zA-Z0-9_./-]+\.js$/.test(name)&&!name.includes('..')
    if(!vendor&&!/^(index\.html|style\.css|main\.js|scene\.js|island\.js|api\.js|clock\.js|assets\/(crew|naigua)\.glb)$/.test(name))throw Error()
    const data=await readFile(vendor?join(three,name.slice(6)):join(root,name))
    res.writeHead(200,{'Content-Type':mime[extname(name)],'Cache-Control':'no-store'}).end(data)
  }catch{res.writeHead(404).end()}
}).listen(Number(process.env.PORT||4173),'127.0.0.1',()=>console.log('AgentTower http://127.0.0.1:'+server.address().port))
