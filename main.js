import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {island} from './island.js'
import {board,group,panel,floor,elevator,box,desk,pitch,liftX} from './scene.js'
import {connect,initial,dispatch} from './api.js'
import {shanghai} from './clock.js'

const $=s=>document.querySelector(s),canvas=$('#world'),modal=$('dialog'),body=$('section')
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false})
const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.05,160)
const orbit=new OrbitControls(camera,canvas)
orbit.maxPolarAngle=Math.PI*.485;orbit.minPolarAngle=.17
orbit.minZoom=.4;orbit.maxZoom=10;orbit.enableDamping=true
const hemi=new T.HemisphereLight(0xfffafa,0xffdebe,2)
const sun=new T.DirectionalLight(0xffedd0,2);sun.position.set(5,10,6)
scene.add(hemi,sun)
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
sun.castShadow=true
sun.shadow.mapSize.set(1024,1024)
Object.assign(sun.shadow.camera,{left:-10,right:10,bottom:-10,top:10,near:.1,far:35})
sun.shadow.normalBias=.024
sun.shadow.bias=-.0004
const tide=island(scene)
const glass=new T.MeshPhysicalMaterial({color:0x89e9ff,roughness:.18,transparent:true,opacity:.14,depthWrite:false,side:T.DoubleSide})
const palette={
  working:['工作中','#37d4ad'],blocked:['受阻','#ff645c'],review:['待验收','#ffbe29'],
  idle:['空闲','#73caff'],returned:['退回','#f38ec0'],done:['已验收','#ac8aff'],unknown:['未知','#bdc6cf']
}
let data=initial,online=false,received=false,crew,mascot,house,levels=[],loops=[],selection=null,opened=null
let env=shanghai(),lastClock=0,time=0,flight=null,view=null
const clamp=x=>Math.min(1,Math.max(0,x)),ease=x=>x*x*(3-2*x)
const agents=()=>data.projects.flatMap(p=>p.rooms.flatMap(r=>r.agents))
function node(parent,tag,text){
  const n=document.createElement(tag);n.textContent=text;parent.append(n);return n
}
function badge(parent,status){
  const [name,color]=palette[status]
  const row=node(parent,'span','')
  node(row,'i','').style.setProperty('--c',color)
  return node(row,'b',name)
}
function counts(){
  $('#sync').textContent=online?'实时':received?'已断线':'未连接'
  $('#counts').replaceChildren()
  for(const s of ['working','blocked','review','returned']){
    const label=badge($('#counts'),s)
    label.append(' '+(received?agents().filter(a=>a.status===s).length:'–'))
  }
}
function show(action){
  opened=action;body.replaceChildren()
  const title=t=>node(body,'h2',t),info=t=>node(body,'p',t)
  const list=as=>as.forEach(a=>{
    const card=node(body,'article','')
    badge(card,a.status);node(card,'strong','　'+a.name)
    if(a.task)node(card,'p',a.task)
    if(a.blocker)node(card,'p','阻塞原因 · '+a.blocker)
  })
  if(action.type==='form'){
    title('提交到待确认箱')
    const form=node(body,'form',''),select=node(form,'select','')
    select.setAttribute('aria-label','所属项目')
    node(select,'option','＋ 新建项目（一项目一层）').value=''
    for(const p of data.projects)node(select,'option',p.name).value=p.id
    const nameInput=node(form,'input','')
    nameInput.placeholder='新项目名（选已有项目时不用填）'
    nameInput.setAttribute('aria-label','新项目名')
    const input=node(form,'textarea','')
    input.required=true;input.rows=4;input.placeholder='描述任务和验收要求'
    const button=node(form,'button','提交确认'),notice=node(form,'p','')
    button.dataset.busy='0'
    function syncForm(){
      if(button.dataset.busy==='1')return
      nameInput.hidden=!!select.value
      button.disabled=!online||(!select.value&&!nameInput.value.trim())
      if(button.disabled)notice.textContent=online?'填新项目名，或选已有项目':'尚未连接控制台，暂时无法提交。'
      else if(notice.textContent.startsWith('尚未连接'))notice.textContent=''
    }
    form.sync=syncForm;select.onchange=syncForm;nameInput.oninput=syncForm;syncForm()
    form.onsubmit=async e=>{
      e.preventDefault()
      if(!input.value.trim()||button.disabled)return
      button.dataset.busy='1';button.disabled=true;notice.textContent='等待回执…'
      try{
        const item=await dispatch(input.value,select.value,nameInput.value.trim())
        if(!data.pending.some(x=>x.id===item.id)){data.pending.push(item);build()}
        if(opened===action)show({type:'pending'})
      }catch{notice.textContent='未取得有效回执，请先核对待确认箱。';button.dataset.busy='0';syncForm()}
    }
  }else if(action.type==='pending'){
    title('待确认箱')
    if(!data.pending.length)info(received?'暂无待确认事项':'等待控制台连接')
    for(const item of data.pending)node(body,'article',(item.projectName||data.projects.find(p=>p.id===item.projectId)?.name||'项目')+' · '+item.text)
  }else if(action.type==='board'){
    title('总便利贴看板')
    for(const p of data.projects)for(const r of p.rooms){
      node(body,'h3',p.name+' / '+r.title);list(r.agents)
      if(!r.agents.length)info('暂无上报')
    }
  }else{
    const project=data.projects.find(p=>p.id===action.p)
    const room=project?.rooms.find(r=>r.id===action.r)
    title(room?.title||'房间已移除')
    const matching=room?.agents.filter(a=>!action.a||action.a===a.id)||[]
    list(matching)
    if(!matching.length)info('暂无上报')
  }
  if(!online&&received&&action.type!=='form')info('连接已中断，显示上次快照。')
  if(!modal.open)modal.showModal()
}
$('#send').onclick=()=>show({type:'form'})
$('#close').onclick=()=>modal.close()
modal.onclose=()=>opened=null
modal.onclick=e=>{if(e.target===modal)modal.close()}
function frame(reset=false){
  const aspect=canvas.clientWidth/canvas.clientHeight
  const height=Math.max((17.8+Math.max(0,levels.length-3)*pitch)*Math.max(1,1+(780/canvas.clientHeight-1)*.21),18.3/aspect)
  camera.left=-height*aspect/2;camera.right=-camera.left
  camera.top=height/2;camera.bottom=-height/2
  if(reset){
    orbit.target.set(0,4.8+(levels.length-3)*pitch/2,0)
    camera.position.copy(orbit.target).add(new T.Vector3(5,6,19))
    camera.zoom=1
  }
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
  orbit.update()
}
$('#overview').onclick=()=>focus(null)
// 左侧竖向苹果毛玻璃楼层选择器：总控/1F/2F 动态，项目层可右拖裁撤
const selector=document.createElement('nav');selector.className='floor-selector';selector.setAttribute('aria-label','楼层选择')
document.body.append(selector)
let revealed=null,demolish=null
function collapseSwipe(){revealed?.classList.remove('revealed');revealed=null}
document.addEventListener('pointerdown',e=>{if(revealed&&!selector.contains(e.target))collapseSwipe()},true)
async function dismissProject(p,row){
  if(!confirm(`裁撤「${p.name}」项目组？楼层将拆除，成果保留在奶使电脑上。`)){collapseSwipe();return}
  collapseSwipe()
  const i=data.projects.indexOf(p)
  demolish={id:p.id,start:time}
  try{await fetch('/api/remove-project',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({projectId:p.id})})}catch{}
  setTimeout(()=>{
    data.projects=data.projects.filter(x=>x.id!==p.id)
    data.pending=data.pending.filter(x=>x.projectId!==p.id)
    demolish=null;selection=null;build();frame(true);refresh()
  },1200)
  if(selection===i)selection=null
}
function renderSelector(){
  selector.replaceChildren()
  const mk=(label,idx,project)=>{
    const row=document.createElement('div');row.className='floor-swipe'
    if(project){
      const del=document.createElement('button');del.className='floor-dismiss';del.textContent='裁撤'
      del.onclick=()=>dismissProject(project,row);row.append(del)
    }
    const btn=document.createElement('button');btn.className='floor-btn'+(selection===idx?' active':'')
    btn.textContent=label;btn.setAttribute('aria-label',project?`飞到 ${label} ${project.name}`:'总控回全景')
    btn.onclick=()=>{if(row.classList.contains('revealed'))return collapseSwipe();collapseSwipe();focus(idx)}
    if(project){
      let sx=0,dx=0,drag=false
      btn.addEventListener('pointerdown',e=>{sx=e.clientX;dx=0;drag=true;btn.setPointerCapture(e.pointerId)})
      btn.addEventListener('pointermove',e=>{
        if(!drag)return;dx=e.clientX-sx
        if(dx>4){row.classList.add('dragging');btn.style.transform=`translateX(${Math.min(76,dx*.82)}px)`}
      })
      const end=()=>{
        if(!drag)return;drag=false;row.classList.remove('dragging');btn.style.transform=''
        if(dx>42){collapseSwipe();row.classList.add('revealed');revealed=row}
        else if(dx<-18)collapseSwipe()
      }
      btn.addEventListener('pointerup',end);btn.addEventListener('pointercancel',end)
    }
    row.append(btn);selector.append(row)
  }
  mk('总控',null,null)
  data.projects.forEach((p,i)=>mk((i+1)+'F',i,p))
}
function updateCutaway(){
  renderSelector()
  $('#overview').hidden=selection===null
  levels.forEach((g,n)=>{
    g.visible=selection===null||n<=selection
    if(g.userData.frontFrame)g.userData.frontFrame.visible=n!==selection
  })
}
function focus(i,close=false){
  selection=i
  const y=i===null?4.8+(levels.length-3)*pitch/2:i*pitch+1.05
  const target=new T.Vector3(0,close?y+.42:y,close?.75:0)
  const zoom=i===null?1:close?Math.min(orbit.maxZoom,camera.right*2/3.9,camera.top*2/4.5):Math.min(camera.right*2/15.8,camera.top*2/8)
  view={start:time,target,zoom,offset:camera.position.clone().sub(orbit.target),end:new T.Vector3(5,close?4:i===null?6:10,19),from:orbit.target.clone(),scale:camera.zoom}
  updateCutaway()
}
orbit.addEventListener('start',()=>view=null)
window.addEventListener('resize',()=>frame())
let down
canvas.addEventListener('pointerdown',e=>{down=e.isPrimary?[e.clientX,e.clientY]:null})
canvas.addEventListener('pointerup',e=>{
  if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>6)return
  const ray=new T.Raycaster()
  ray.setFromCamera(new T.Vector2(2*e.clientX/canvas.clientWidth-1,1-2*e.clientY/canvas.clientHeight),camera)
  const hit=ray.intersectObjects(levels.filter(x=>x.visible),true).find(h=>h.object.material!==glass)
  if(!hit){focus(null);return}
  let obj=hit.object,action
  while(obj&&obj.userData.index===undefined){action??=obj.userData.action;obj=obj.parent}
  if(!obj)return
  if(action?.type==='pending'||action?.type==='board')return show(action)
  const i=obj.userData.index
  if(action?.type==='mascot')return show({type:'form'})
  if(selection!==i)return focus(i)
  if(action)return show(action)
  const p=data.projects[i]
  if(!p)return show({type:'board'})
  const r=p.rooms[Math.min(p.rooms.length-1,Math.max(0,Math.floor((hit.point.x+6.5)/13*p.rooms.length)))]
  if(r)show({p:p.id,r:r.id})
})
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!modal.open)focus(null)})
const motion=new Map()
function character(g,a,x,z,index,arriving,preview,cell){
  const src=crew?.getObjectByName('Crew'+a.model)
  if(!src)return
  const person=group(g,x,.04,z),model=src.clone()
  const offset=g.parent.position.x
  person.add(model);model.rotation.y=.18;model.scale.multiplyScalar(1.21)
  const arms=[]
  model.traverse(o=>{if(/^Arm[LR]/.test(o.name))arms.push([o,o.rotation.z])})
  const idle=a.status==='idle',done=a.status==='done',back=a.status==='returned'
  const key=JSON.stringify([g.parent.userData.action,a.id])
  const previous=motion.get(key)
  const start=previous&&previous.status===a.status?previous.start:time
  motion.set(key,{status:a.status,start,build:house.id})
  const short=(s,n)=>Array.from(s).length>n?Array.from(s).slice(0,n-1).join('')+'…':s
  const tag=preview?null:panel(person,0,1.53,0,Math.min(cell,2.07),.43,short(a.name.replace(/^Muse子代理/,''),6)+' · '+palette[a.status][0],palette[a.status][1],'#113044')
  const summary=a.blocker||a.task
  const detail=summary?panel(person,0,1.97,0,Math.min(cell,2.65),.39,short(summary,11)):null
  const sign=a.status==='review'?panel(person,0,2.42,0,1.5,.42,'等 Sam 验收','#ffbe29','#113044')
    :a.status==='blocked'?panel(person,0,2.42,0,.55,.55,'！','#ff645c','#ffffff'):null
  loops.push(t=>{
    const u=t-start
    const f=arriving&&flight?clamp((t-flight.start)/4):1
    const away=idle?clamp((u-(arriving?3:0))/2.8):back?1-clamp(u/3):0
    const k=clamp((f-.73)/.27)
    // Leave the lift along the side, then follow the unobstructed front aisle.
    person.position.set(T.MathUtils.lerp(liftX-offset,x,ease(clamp((k-.23)/.77))),
      .052-(1-clamp(f/.73))*index*pitch,z*ease(clamp(k/.23)))
    if(away){
      const outside=ease(clamp((away-.23)/.45))
      person.position.x=T.MathUtils.lerp(x,liftX-offset,ease(clamp(away/.18)))+
        ease(clamp((away-.68)/.32))*(x+offset-liftX+.54*Math.sin(t*.72+a.model))
      person.position.y=.052-outside*index*pitch
      person.position.z=T.MathUtils.lerp(z,0,ease(clamp((away-.18)/.05)))+5.45*ease(clamp((away-.68)/.26))
    }
    const seated=(a.status==='working'||back)&&!away
    model.position.y=done?.36*Math.abs(Math.sin(u*5)):seated?-.34:idle||back&&away?.045*Math.abs(Math.sin(t*5)):0
    model.rotation.y=seated?Math.PI:.18
    model.rotation.z=idle?.06*Math.sin(t*5):a.status==='blocked'?.1:0
    model.rotation.x=seated?.12+.03*Math.sin(6*t):0
    for(const [arm,rest] of arms){
      arm.rotation.z=rest+(arm.name.startsWith('ArmL')?1:-1)*(done?2.25+.3*Math.sin(t*8):a.status==='review'||a.status==='blocked'?.92:0)
      // 坐工位敲键盘：双臂前伸、交替敲击
      arm.rotation.x=seated?-.95+.28*Math.sin(11*t+(arm.name.startsWith('ArmL')?0:Math.PI)):0
    }
    if(sign){sign.quaternion.copy(camera.quaternion);sign.position.y=2.42+.06*Math.sin(t*3)}
    if(tag){
      tag.quaternion.copy(camera.quaternion)
      if(done)tag.position.y=1.53+model.position.y
      if(detail){
        detail.visible=selection===index
        detail.position.y=tag.position.y+.44
        detail.quaternion.copy(camera.quaternion)
      }
    }
  })
}
function build(){
  if(house){
    house.traverse(o=>{
      if(o.userData.paint){o.material.map.dispose();o.material.dispose();o.geometry.dispose()}
      else if(o.isMesh&&o.material.isMeshBasicMaterial&&o.material!==glass)o.material.dispose()
    })
    scene.remove(house)
  }
  house=group(scene);loops=[];levels=[]
  const all=[]
  for(const [i,p] of [...data.projects,null].entries()){
    const g=floor(house,i,p,glass,env.sleep,mascot)
    g.userData.index=i;levels.push(g)
    if(!p){
      loops.push(g.userData.animate)
      const b=board(g,-2.78,1.22,.17,2.59,2.05,all,'总看板')
      b.userData.action={type:'board'}
      panel(g,3.56,1.5,.4,1.01,.41,received?data.pending.length+' 件':'–').userData.action={type:'pending'}
      continue
    }
    const n=p.rooms.length
    if(flight?.id===p.id){
      // 模拟经营式建层：脚手架 + 吊车，约 4 秒后撤场
      const site=group(g,0,0,2.95),pole='#e8873a'
      for(const x of [-6.2,-3.1,0,3.1,6.2])box(site,pole,x,1.6,0,.09,3.2,.09)
      for(const y of [.8,1.7,2.6,3.15])box(site,pole,0,y,0,12.6,.08,.08)
      for(const x of [-4.65,-1.55,1.55,4.65])box(site,'#f2b04e',x,1.7,0,.06,2.6,.06).rotation.z=.5
      const crane=group(site,6.9,0,-.4)
      box(crane,'#f5a623',0,2.6,0,.22,5.2,.22)
      const arm=group(crane,0,5.15,0)
      box(arm,'#f5a623',-2.6,0,0,5.6,.16,.16)
      box(arm,'#153d52',.5,-.35,0,.7,.7,.5)
      const hook=group(arm,-4.6,0,0)
      box(hook,'#153d52',0,-1,0,.05,2,.05)
      box(hook,'#ffcf87',0,-2.25,0,1.1,.5,.7)
      loops.push(t=>{
        const u=clamp((t-flight.start)/4)
        site.visible=u<1
        arm.rotation.y=.35*Math.sin(u*Math.PI*2)
        hook.position.y=-.6*Math.abs(Math.sin(u*Math.PI*3))
        site.position.y=-.4*(1-ease(clamp(u*1.4)))
      })
    }
    p.rooms.forEach((r,j)=>{
      const x=-6.5+13*(j+.5)/n
      const room=group(g,x,0,0)
      room.userData.action={p:p.id,r:r.id}
      if(flight?.id===p.id)loops.push(t=>{
        const u=ease(clamp(((t-flight.start)/4-.35-j*.12)/.45))
        room.scale.setScalar(Math.max(.001,u))
      })
      if(n>1){
        if(j)box(room,'#fff3ca',-6.5/n,1.27,-.48,.07,2.54,5.74)
        const columns=Math.max(1,Math.floor(6/n))
        for(let col=0;col<columns;col++)for(const z of [-2,.38]){
          const d=group(room,((col+.5)/columns-.5)*12/n,0,z)
          d.scale.setScalar(Math.min(1,7/n))
          desk(d,p.id==='lab',false)
        }
      }
      const notes=r.agents.map(a=>[palette[a.status][1],{p:p.id,r:r.id,a:a.id}])
      all.push(...notes)
      board(room,0,1.94,-3.19,Math.min(3.55,11/n),1.85,notes,n===1?'工作板':r.title)
      const preview=!received&&n===1
      const people=preview?[{model:p.id==='studio'?0:1}]:r.agents
      people.forEach((a,k)=>{
        const location=group(room)
        location.userData.action={p:p.id,r:r.id,a:a.id}
        const px=n===1&&people.length<=2?[-1.91,1.9][k]:((k+.5)/people.length-.5)*10.3/n
        // working 坐到工位椅子上（桌位与 scene.js 布局对应），其余站前排
        const seats=[[-2.65,-1.31],[-.97,-1.31],[.97,-1.31],[2.65,-1.31],[-2.65,1.08],[-.97,1.08],[.97,1.08],[2.65,1.08]]
        const seat=(a.status==='working'||a.status==='returned')&&n===1?seats[k%seats.length]:null
        character(location,a,seat?seat[0]:px,seat?seat[1]:1.85,i,flight?.id===p.id&&!k&&!j,preview,10/(n*people.length))
      })
    })
  }
  for(const [key,value] of motion)if(value.build!==house.id)motion.delete(key)
  const {g,car}=elevator(house,glass)
  const top=data.projects.length*pitch
  loops.push(t=>{
    if(demolish){
      const di=data.projects.findIndex(p=>p.id===demolish.id)
      const du=ease(clamp((t-demolish.start)/1.2))
      if(di>=0&&levels[di]){levels[di].scale.y=Math.max(.001,1-du);levels[di].position.y=di*pitch-du*.6}
      levels.at(-1).position.y=top-du*pitch
    }
    const u=flight?clamp((t-flight.start)/4):1
    const h=flight?pitch*(1-ease(clamp(u*2))):0
    levels.at(-1).position.y=top-h-(demolish?ease(clamp((t-demolish.start)/1.2))*pitch:0)
    g.scale.y=top+1.02-h
    car.position.y=flight?Math.max(0,top-pitch)*clamp(u/.73):.08
    if(flight&&levels.length>1){
      const newLevel=levels.at(-2)
      for(const child of newLevel.children){
        if(child.userData.action?.r)continue
        if(!child.userData.base)child.userData.base=[child.position.y,child.scale.y]
        const factor=Math.max(.001,1-h/pitch)
        child.position.y=child.userData.base[0]*factor
        child.scale.y=child.userData.base[1]*factor
      }
    }
  })
  house.traverse(o=>{
    if(o.isMesh&&!o.material.transparent&&!o.material.isMeshBasicMaterial){
      o.castShadow=true;o.receiveShadow=true
    }
  })
  if(selection!==null&&selection>=levels.length)selection=null
  updateCutaway()
}
function refresh(){
  counts()
  $('form')?.sync()
  if(opened&&opened.type!=='form')show(opened)
}
build();frame(true);refresh()
new GLTFLoader().load('./assets/naigua.glb',gltf=>{mascot=gltf.scene;build()})
new GLTFLoader().load('./assets/crew.glb',gltf=>{crew=gltf.scene;build()})
const stop=connect(snapshot=>{
  online=true
  const wasReceived=received
  const changed=!received||JSON.stringify(snapshot)!==JSON.stringify(data)
  received=true
  if(changed){
    const fresh=wasReceived?snapshot.projects.find(p=>!data.projects.some(x=>x.id===p.id)):null
    if(!snapshot.projects.some(p=>p.id===flight?.id))flight=null
    if(fresh){view=null;flight={id:fresh.id,start:time};selection=null}
    const grew=!!fresh
    data=snapshot;build();frame(grew)
  }
  refresh()
},()=>{if(online){online=false;refresh()}})
window.addEventListener('pagehide',e=>{if(!e.persisted)stop()})
function draw(ms){
  time=ms/1000
  if(time-lastClock>1){
    const next=shanghai()
    const rebuild=next.sleep!==env.sleep
    env=next;lastClock=time
    if(rebuild)build()
  }
  if(view){
    const t=ease(clamp((time-view.start)/.52))
    orbit.target.lerpVectors(view.from,view.target,t)
    camera.position.copy(orbit.target).add(view.offset.clone().lerp(view.end,t))
    camera.zoom=T.MathUtils.lerp(view.scale,view.zoom,t);camera.updateProjectionMatrix()
    if(t===1)view=null
  }
  orbit.update()
  glass.opacity=.082*clamp(2-camera.zoom)
  hemi.intensity=env.night?1.16:1.67
  hemi.color.set(env.night?0xadd7ff:0xfffafa)
  sun.intensity=env.night?.75:1.83
  scene.background=new T.Color(env.night?0x233e6e:0x93ddf9)
  tide(time,env.night,env.festival)
  for(const fn of loops)fn(time)
  renderer.render(scene,camera)
  requestAnimationFrame(draw)
}
requestAnimationFrame(draw)
