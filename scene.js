import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
const cube=new T.BoxGeometry(),orb=new T.SphereGeometry(.5,16,12),cylinder=new T.CylinderGeometry(.5,.5,1,18)
const mats=new Map(),rounds=new Map()
const cream='#fff2cd',wood='#bc7244',ink='#153d52',green='#3bc69b',gold='#ffa731',white='#fffdf1'
export function group(parent,x=0,y=0,z=0){
  const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g
}
function mesh(p,geo,c,x,y,z,w,h,d){
  if(typeof c==='string'&&!mats.has(c))mats.set(c,new T.MeshStandardMaterial({color:c}))
  const m=new T.Mesh(geo,mats.get(c)||c)
  m.position.set(x,y,z);m.scale.set(w,h,d);p.add(m);return m
}
function box(p,c,x,y,z,w,h,d,r=0){
  if(!r)return mesh(p,cube,c,x,y,z,w,h,d)
  const key=[w,h,d,r].join()
  if(!rounds.has(key))rounds.set(key,new RoundedBoxGeometry(w,h,d,2,r))
  return mesh(p,rounds.get(key),c,x,y,z,1,1,1)
}
const ball=(p,c,...args)=>mesh(p,orb,c,...args)
const tube=(p,c,...args)=>mesh(p,cylinder,c,...args)
const bright=c=>new T.MeshBasicMaterial({color:c})
export function panel(p,x,y,z,w,h,label,bg=ink,fg=white,size=0){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
  canvas.width=Math.ceil(w*180);canvas.height=Math.ceil(h*180)
  const W=canvas.width,H=canvas.height
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace
  function paint(str){
    ctx.clearRect(0,0,W,H)
    if(bg){ctx.fillStyle=bg;ctx.beginPath();ctx.roundRect(1,1,W-2,H-2,H*.25);ctx.fill()}
    ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.font='900 '+(size||Math.floor(H*.59))+'px "Microsoft YaHei",sans-serif'
    if(!bg){
      ctx.lineJoin='round';ctx.shadowBlur=14;ctx.shadowColor='#ffae12'
      for(const [color,width] of [[ink,24],[white,16],['#e98008',6]]){
        ctx.strokeStyle=color;ctx.lineWidth=width;ctx.strokeText(str,W/2,H*.51,W-40)
      }
    }
    ctx.fillStyle=fg;ctx.fillText(str,W/2,H*.51,W-H*.4)
    tex.needsUpdate=true
  }
  paint(label)
  const m=mesh(p,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex,transparent:true,side:T.DoubleSide,depthWrite:false}),x,y,z,1,1,1)
  m.userData.paint=paint;m.renderOrder=4;return m
}
function plant(p,x,z,s=1){
  const g=group(p,x,0,z);g.scale.setScalar(s)
  tube(g,'#e78055',0,.22,0,.43,.44,.43);tube(g,cream,0,.41,0,.48,.08,.48)
  for(let i=0;i<7;i++){
    const b=group(g,0,.4,0);b.rotation.y=i*2.4
    ball(b,['#188a66','#8eca49','#37b669'][i%3],.15,.25,0,.22,.71,.19).rotation.z=-.3-i*.11
  }
}
function desk(p,tools,ghost,variant){
  // Subdivided rooms are populated later by main.js, in their own click groups.
  const kit=!ghost&&desk.kits?.get(tools)
  if(kit&&variant===undefined){
    for(const m of kit.children){
      const copy=m.clone()
      if(copy.material.isMeshBasicMaterial)copy.material=copy.material.clone()
      p.add(copy)
    }
    return
  }
  variant??=0
  const edge=tools?'#37627b':'#995339',accent=tools?'#61cad1':'#f58a51'
  const surface=tools?'#caa580':'#ebb57a',s=variant%2?1:-1
  for(const side of [-1,1]){
    box(p,edge,.61*side,.296,0,.07,.49,.48)
    box(p,ink,.61*side,.062,0,.16,.04,.52)
  }
  box(p,edge,0,.4,-.24,1.23,.19,.045)
  box(p,edge,0,.525,0,1.5,.065,.68)
  box(p,surface,0,.582,0,1.54,.066,.7,.03)
  box(p,cream,.44*s,.38,.04,.26,.24,.49)
  for(const y of [.325,.439]){
    box(p,white,.44*s,y,.292,.24,.1,.02)
    box(p,edge,.44*s,y,.306,.082,.018,.014)
  }
  box(p,tools?'#78999f':'#649e8d',0,.622,.134,.94,.012,.36)
  box(p,ink,0,.645,-.135,.35,.052,.17)
  box(p,ink,0,.778,-.17,.078,.23,.065)
  box(p,ink,0,.99,-.146,.86,.51,.09,.043)
  box(p,bright(ghost?'#789699':tools?'#164365':'#207576'),0,1,-.095,.775,.397,.014)
  box(p,bright(accent),0,1.17,-.085,.768,.044,.008)
  for(let i=0;i<4;i++){
    const w=[.31,.18,.265,.2][(i+variant)%4]
    box(p,bright(i===2?gold:'#aaf4ee'),-.32+w/2,.874+i*.07,-.084,w,.027,.008)
  }
  for(let i=0;i<4;i++){
    const h=.06+((variant+i*3)%5)*.044
    box(p,bright(i===3?'#ffcd68':'#49dcd6'),.103+i*.066,.856+h/2,-.084,.044,h,.008)
  }
  box(p,ink,0,.65,.18,.58,.043,.186)
  for(let i=-1;i<=1;i++)box(p,cream,0,.677,.18+i*.049,i?.52:.45,.012,.03)
  ball(p,white,.38*s,.648,.193,.097,.068,.146)
  tube(p,accent,-.59*s,.705,.13,.158,.18,.158)
  tube(p,'#6f402f',-.59*s,.795,.13,.119,.01,.119)
  if(variant%3===1){
    tube(p,cream,.58*s,.704,-.13,.18,.178,.18)
    for(let i=-1;i<=1;i++)ball(p,i?green:'#a2d551',(.58+i*.055)*s,.84,-.13,.083,i?.15:.21,.106).rotation.z=-i*s*.6
  }else{
    box(p,edge,.598*s,.638,-.16,.19,.046,.19)
    box(p,edge,.631*s,.857,-.16,.032,.44,.032)
    box(p,edge,.56*s,1.075,-.16,.17,.036,.036)
    tube(p,accent,.49*s,1.049,-.16,.169,.098,.169)
    tube(p,bright('#fff1a3'),.49*s,.992,-.16,.138,.023,.138)
  }
  chair(p,0,.695,0,tools?'#427599':variant%2?'#389d90':'#328681')
}
function chair(p,x,z,yaw,color){
  const seat=group(p,x,0,z)
  seat.rotation.y=yaw
  tube(seat,ink,0,.208,0,.084,.264,.084)
  for(const a of [-.72,.72])box(seat,ink,0,.083,0,.49,.052,.066).rotation.y=a
  box(seat,color,0,.354,0,.51,.117,.45,.053)
  box(seat,ink,0,.481,.193,.099,.24,.044)
  box(seat,color,0,.694,.219,.494,.345,.106,.05).rotation.x=.1
  box(seat,cream,0,.731,.27,.212,.036,.014)
}
function lounge(p,x,z,accent){
  if(accent){
    const g=group(p,x,0,z)
    box(g,'#b57350',0,.04,0,2.5,.035,2.48,.016)
    box(g,'#f3c67e',0,.061,0,2.4,.014,2.38)
    for(const side of [-1,1]){
      for(let i=0;i<3;i++)box(g,cream,0,.072,side*(.96+i*.066),2.35,.008,.031)
      const sofa=group(g,side*.87,0,0)
      box(sofa,'#924f3b',0,.156,0,.51,.16,1.76)
      box(sofa,accent,0,.307,0,.62,.25,1.95,.105)
      box(sofa,accent,side*.22,.589,0,.2,.643,1.92,.088)
      for(const i of [-1,1]){
        box(sofa,'#ffe0ae',-side*.086,.464,i*.419,.439,.157,.818,.076)
        box(sofa,accent,0,.494,i*.908,.597,.336,.144,.064)
      }
      box(sofa,side===1?'#69c0a6':'#ffb132',side*.033,.682,-.55,.177,.365,.404,.085).rotation.z=-side*.29
    }
    tube(g,ink,0,.291,0,.125,.44,.125)
    tube(g,wood,0,.503,0,.792,.094,1.32)
    tube(g,cream,0,.551,0,.78,.032,1.3)
    box(g,'#419a92',0,.592,.208,.354,.051,.385).rotation.y=.26
    box(g,white,0,.626,.208,.28,.018,.292).rotation.y=.26
    tube(g,ink,-.074,.666,-.246,.182,.2,.182)
    tube(g,'#ab6244',-.074,.765,-.246,.14,.014,.14)
    return
  }
  const g=group(p,x,0,z)
  box(g,'#f7db99',0,.04,0,2.36,.04,2.8,.02)
  for(const side of [-1,1]){
    box(g,'#d96142',side*.87,.32,0,.54,.56,2.19,.13)
    box(g,'#ff9369',side*1.05,.58,0,.19,.68,2.16,.09)
    for(const i of [-1,1])box(g,cream,side*.8,.61,i*.51,.46,.13,.97,.06)
  }
  tube(g,wood,0,.26,0,.16,.5,.16)
  tube(g,cream,0,.51,0,.85,.09,1.32)
  tube(g,green,0,.64,.21,.17,.19,.17)
}
function meeting(p,tools){
  const g=group(p,-5.07,0,-.18)
  tube(g,'#326d72',0,.039,0,2.79,.036,2.89)
  tube(g,'#9edac5',0,.06,0,2.65,.012,2.75)
  tube(g,'#509e97',0,.073,0,2.55,.016,2.65)
  tube(g,ink,0,.122,0,.666,.08,.71)
  tube(g,wood,0,.37,0,.32,.48,.32)
  tube(g,wood,0,.626,0,1.48,.11,1.57)
  tube(g,'#ffd79a',0,.687,0,1.46,.028,1.55)
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2
    chair(g,Math.sin(a),1.048*Math.cos(a),a,tools?'#e78a58':'#265767')
  }
  const plan=group(g,-.1,.71,.016)
  plan.rotation.y=.33
  box(plan,white,0,0,0,.62,.016,.795)
  box(plan,'#61b8c1',0,.012,0,.54,.01,.58)
  for(let i=-1;i<=1;i++)box(plan,cream,0,.021,i*.15,.39,.009,.027)
  box(plan,gold,.375,.016,0,.039,.04,.46)
  for(const s of [-1,1])tube(g,s>0?green:gold,s*.447,.789,-s*.32,.149,.176,.149)
}
function racks(p){
  for(const j of [-1,1]){
    const g=group(p,j*.472,0,0)
    box(g,ink,0,.959,0,.901,1.865,.73,.07)
    box(g,'#6997ad',0,1.87,0,.875,.083,.712)
    for(let i=0;i<6;i++){
      const y=.244+i*.263
      box(g,'#46657d',0,y,.372,.776,.212,.052)
      box(g,'#18354a',.102,y,.403,.479,.098,.022)
      for(let k=0;k<2;k++)box(g,bright((i+k)%4?green:gold),-.305+.088*k,y,.408,.058,.058,.025)
    }
    for(const k of [-1,1]){
      const wire=group(g,k*.139,1.89,0)
      box(wire,k>0?green:gold,0,.141,0,.05,.282,.055)
      box(wire,k>0?green:gold,0,.272,-.194,.05,.052,.434)
    }
  }
}
function model(p){
  const g=group(p,0,0,0)
  tube(g,wood,0,.416,0,.744,.787,.744)
  tube(g,ink,0,.164,0,.829,.158,.829)
  tube(g,cream,0,.822,0,1.53,.127,1.53)
  tube(g,'#49c3d1',0,.9,0,1.409,.057,1.409)
  ball(g,'#ffda86',0,.926,0,1.17,.189,1.05)
  ball(g,'#90ce59',0,.966,0,1.033,.211,.843)
  box(g,cream,-.153,1.186,.019,.415,.31,.38)
  for(const s of [-1,1])box(g,'#ec6142',-.153+s*.136,1.423,.019,.36,.074,.486).rotation.z=-s*.577
  box(g,ink,-.153,1.16,.213,.122,.242,.023)
  tube(g,wood,.261,1.328,-.061,.076,.61,.076)
  for(let i=0;i<6;i++){
    const b=group(g,.261,1.633,-.061);b.rotation.y=i*1.047
    ball(b,i%2?green:'#5da846',.154,0,0,.428,.107,.188).rotation.z=-.288
  }
  for(let i=0;i<4;i++)box(g,wood,.038,.993,.342+i*.093,.23,.034,.075)
  for(const s of [-1,1])box(g,white,.492*s,.94,.278,.15,.025,.036)
}
function frog(p,mascot){
  const g=group(p,0,.069,.75)
  g.rotation.y=.255
  g.userData.action={type:'mascot'}
  if(mascot)g.add(mascot.clone())
  if(p.userData.sleep){
    const sign=panel(g,0,.72,1.05,1.95,.48,'该休息啦',ink)
    sign.rotation.x=-.26
  }
  return t=>{g.scale.y=1+.007*Math.sin(t*2)}
}
export const pitch=3.55,liftX=7.32
export function floor(parent,index,project,glass,sleep,mascot){
  const roof=!project,tools=project?.id==='lab',p=group(parent,0,index*pitch,0)
  const trim=roof?'#159688':tools?'#4074a1':'#ed8b40'
  box(p,trim,0,-.21,0,13.6,.31,7.12,.14)
  box(p,cream,0,-.08,0,13.68,.18,7.18,.088)
  box(p,roof?'#abdfb1':tools?'#acc9d2':'#f5cc98',0,0,0,13.34,.04,6.96)
  if(!roof){
    // Only bake the fixed, opaque interior. Keep glass, signage and interactive
    // rooms separate. The two meshes inherit the level's Y growth in main.js.
    function bake(source){
      source.updateMatrixWorld(true)
      const result=new T.Group()
      // Small bevels only need one arc segment at phone scale.
      const shapes=new Map([[orb,new T.SphereGeometry(.5,10,7)],[cylinder,new T.CylinderGeometry(.5,.5,1,12)]])
      const v=new T.Vector3(),normals=new T.Matrix3()
      for(const flat of [false,true]){
        const parts=[]
        let vertices=0,indices=0
        source.traverse(m=>{
          if(!m.isMesh||!!m.material.isMeshBasicMaterial!==flat)return
          const original=m.geometry
          if(original instanceof RoundedBoxGeometry&&!shapes.has(original)){
            const {width,height,depth,radius}=original.parameters
            shapes.set(original,new RoundedBoxGeometry(width,height,depth,1,radius))
          }
          const geo=shapes.get(original)??original
          parts.push([m,geo])
          vertices+=geo.attributes.position.count
          indices+=geo.index?.count??geo.attributes.position.count
        })
        if(!vertices)continue
        const pos=new Float32Array(vertices*3),normal=new Float32Array(vertices*3)
        const rgb=new Float32Array(vertices*3)
        const ids=vertices>65535?new Uint32Array(indices):new Uint16Array(indices)
        let base=0,cursor=0
        for(const [m,geo] of parts){
          const count=geo.attributes.position.count
          normals.getNormalMatrix(m.matrixWorld)
          for(let j=0;j<count;j++){
            const offset=(base+j)*3
            v.fromBufferAttribute(geo.attributes.position,j).applyMatrix4(m.matrixWorld).toArray(pos,offset)
            v.fromBufferAttribute(geo.attributes.normal,j).applyNormalMatrix(normals).toArray(normal,offset)
            m.material.color.toArray(rgb,offset)
          }
          const src=geo.index?.array
          for(let j=0;j<(src?.length??count);j++)ids[cursor++]=base+(src?src[j]:j)
          base+=count
        }
        const geo=new T.BufferGeometry()
        for(const [name,array] of [['position',pos],['normal',normal],['color',rgb]])
          geo.setAttribute(name,new T.BufferAttribute(array,3))
        geo.setIndex(new T.BufferAttribute(ids,1))
        geo.computeBoundingSphere()
        const material=flat?new T.MeshBasicMaterial({vertexColors:true}):
          new T.MeshStandardMaterial({vertexColors:true,roughness:.79})
        result.add(new T.Mesh(geo,material))
      }
      return result
    }
    const open=project.rooms.length<=1
    const key=(tools?'tech':open&&project.id==='studio'?'isle':'office')+(open?'':'-split')
    const cache=floor.interiors??=new Map()
    if(!open){
      const kits=desk.kits??=new Map()
      if(!kits.has(tools)){
        const sample=new T.Group()
        desk(sample,tools,false,0)
        kits.set(tools,bake(sample))
      }
    }
    if(!cache.has(key)){
      const room=new T.Group()
      const wall=tools?'#65899d':'#8bc2a8',rail=tools?'#395d76':'#9c5536'
      const oak=tools?'#bd926d':'#ce8954',honey=tools?'#dca776':'#ecb577'
      const carpet=tools?'#48718a':'#428f84'
      const lamp=bright('#fff3bf')
      box(room,wall,0,1.59,-3.39,13.29,3.18,.14)
      box(room,rail,0,.408,-3.284,13.1,.79,.068)
      for(let i=-16;i<=16;i++)box(room,oak,i*.394,.42,-3.24,.369,.71,.039)
      box(room,honey,0,.815,-3.217,13.1,.081,.147)
      box(room,cream,0,3.073,-3.22,13.1,.145,.204)
      // Board centre is reserved for the interactive pins added by main.js.
      if(open){
        box(room,rail,0,1.9,-3.293,3.833,2.153,.048)
        box(room,honey,0,.949,-3.146,3.823,.087,.292)
        for(const s of [-1,1]){
          const win=group(room,s*4.215,0,-3.24)
          box(win,rail,0,1.907,0,4.354,2.066,.116)
          box(win,bright(tools?'#93cfea':'#9adfe5'),0,1.9,.065,4.179,1.9,.032)
          box(win,bright(tools?'#bde4f0':'#ffdfad'),0,1.48,.091,4.16,1.032,.022)
          if(s===1)ball(win,bright('#fff3bd'),.616,2.502,.113,.422,.422,.021)
          else for(const k of [-1,0,1])ball(win,bright('#fffbed'),-.53+k*.23,2.52,.116,.4,k?.135:.263,.018)
          for(let i=0;i<14;i++){
            const h=.42+((i*7+(s+1)*2)%9)*.082
            box(win,bright(i%2?'#78acbd':'#729fb1'),-1.922+i*.296,.95+h/2,.121,.296,h,.021)
          }
          for(let i=-2;i<=2;i++)box(win,cream,i*1.049,1.911,.152,.075,1.964,.13)
          box(win,cream,0,2.342,.153,4.229,.068,.127)
          box(win,honey,0,.922,.151,4.387,.085,.308)
          for(let i=0;i<3;i++)box(win,i?oak:honey,0,2.858-i*.081,.159,4.365,.061,.142)
          box(win,lamp,0,2.991,.18,3.92,.054,.074)
          const pendant=group(room,s*5.08,0,-.22)
          tube(pendant,ink,0,2.969,0,.042,.418,.042)
          tube(pendant,rail,0,2.774,0,.314,.102,.314)
          tube(pendant,tools?'#d68142':'#e59a42',0,2.671,0,.714,.138,.714)
          tube(pendant,lamp,0,2.583,0,.63,.063,.63)
          ball(pendant,lamp,0,2.563,0,.351,.189,.351)
        }
        // Recessed left library and pin labels, clear of the rear desks.
        const library=group(room,-4.69,0,-2.684)
        box(library,rail,0,.794,-.207,2.167,1.521,.086)
        for(const s of [-1,1])box(library,honey,s*1.05,.788,0,.074,1.498,.495)
        for(const y of [.134,.603,1.071,1.535])box(library,honey,0,y,0,2.191,.074,.528)
        for(let j=0;j<2;j++)for(let i=0;i<10;i++){
          const h=.262+((i+j*3)%4)*.036
          const x=-.894+i*.197,y=.64+j*.468
          box(library,[ink,'#d46346',green,cream,gold][(i+j*3)%5],x,y+h/2,.018,.172,h,.302)
          box(library,white,x,y+.085,.174,.111,.027,.017)
        }
        for(let i=-1;i<=1;i++){
          box(library,carpet,i*.646,.363,0,.601,.367,.44)
          box(library,cream,i*.646,.386,.227,.181,.065,.02)
        }
        plant(room,-6.16,-2.64,.891)
        if(tools)racks(group(room,4.842,0,-2.536))
        else if(project.id==='studio')model(group(room,4.85,0,-2.181))
        else plant(room,4.77,-2.411,1.54)
        plant(room,6.079,-2.497,.941)
        meeting(room,tools)
        lounge(room,5.102,-.178,tools?'#467e9d':'#db6948')
        for(const s of [-1,1]){
          const x=s*1.81
          box(room,rail,x,.028,-.604,3.34,.012,3.994)
          box(room,carpet,x,.038,-.604,3.263,.009,3.919)
          for(const z of [-2.474,1.266])box(room,'#afd5bb',x,.045,z,3.174,.004,.032)
          for(const side of [-1,1]){
            const dx=x+side*.84
            for(const z of [-2,.38])desk(group(room,dx,0,z),tools,false,(z<0?0:2)+(side>0?1:0)+(s>0?1:0))
          }
        }
      }else{
        box(room,lamp,0,2.971,-3.137,12.683,.064,.128)
      }
      // Long clear front path at z=1.85, with a narrow inlaid balcony border.
      box(room,rail,0,.026,1.902,12.908,.01,.937)
      box(room,tools?'#7396ab':'#e5aa66',0,.0355,1.902,12.842,.009,.862)
      for(const s of [-1,1]){
        box(room,cream,0,.0415,1.902+s*.361,12.78,.003,.035)
        for(const z of [-3.277,-.52,2.392]){
          box(room,cream,s*6.55,1.59,z,.164,3.18,.167)
          box(room,rail,s*6.55,.18,z,.209,.31,.201)
          box(room,honey,s*6.55,2.982,z,.203,.304,.202)
        }
        box(room,honey,s*6.554,3.097,-.444,.199,.156,5.861)
        box(room,cream,s*6.554,2.541,-.444,.081,.067,5.774)
      }
      for(let i=-16;i<=16;i++)box(room,i%2?honey:oak,i*.394,.028,2.905,.383,.015,.989)
      cache.set(key,bake(room))
    }
    // Geometry and lit materials live in the finite layout cache. main.js
    // disposes each instance's basic material when a snapshot is rebuilt.
    for(const m of cache.get(key).children){
      const copy=m.clone()
      if(copy.material.isMeshBasicMaterial)copy.material=copy.material.clone()
      p.add(copy)
    }
    for(const s of [-1,1])box(p,glass,s*6.58,1.59,-.48,.04,3.18,5.74)
    const frame=group(p)
    p.userData.frontFrame=frame
    for(const s of [-1,1]){
        box(frame,cream,s*3.27,1.59,2.4,.05,3.18,.054)
        box(frame,tools?'#395d76':'#9c5536',s*3.27,3.105,2.4,6.536,.127,.114)
        box(frame,bright('#fff3bf'),s*3.27,3.024,2.4,5.964,.036,.089)
    }
    box(frame,glass,0,1.59,2.4,13.0,3.18,.035)
  }else{
    // The dispatch desk stands on a two-tone inset with a plank promenade.
    for(let j=0;j<11;j++)box(p,j%2?'#ecc18a':'#e8b77c',0,.027,-2.98+j*.596,13.17,.014,.583)
    tube(p,'#338879',0,.043,.73,3.92,.018,3.47)
    tube(p,'#ffe4a5',0,.056,.73,3.73,.012,3.28)
    tube(p,'#75c7ac',0,.065,.73,3.59,.008,3.14)
    for(const s of [-1,1]){
      const bed=group(p,s*3.93,0,-2.65)
      box(bed,cream,0,.26,0,2.61,.45,.83,.09)
      box(bed,wood,0,.482,0,2.44,.045,.72)
      for(let j=-3;j<=3;j++){
        const h=.47+.128*Math.cos(j*3)
        ball(bed,j%2?'#399572':'#9dcc51',j*.334,.53,0,.51,h,.61)
        if(j%2)ball(bed,gold,j*.334,.76,.07,.17,.16,.17)
      }
    }
    lounge(p,-5.03,-.53)
    for(const i of [-1,1])plant(p,i*5.88,-2.62,2)
    plant(p,5.84,1.45,1.24)
  }
  for(const i of [-1,1]){
    box(p,glass,i*6.63,.42,0,.055,.8,6.95)
    box(p,cream,i*6.63,.82,0,.102,.102,6.95)
    for(const x of [.05,2.21,4.42,6.63])box(p,cream,i*x,.31,3.45,.085,.62,.085)
  }
  box(p,glass,0,.31,3.45,13.26,.61,.04)
  box(p,trim,0,.62,3.45,13.36,.085,.105)
  panel(p,-4.53,index?.06:.325,3.62,3.94,.73,(roof?'RF':index+1+'F')+'  '+(roof?'调度大厅':project.name),ink)
  if(tools)panel(p,-1.92,.06,3.63,1.06,.58,'只读','#ffce62',ink)
  if(roof){
    for(let x of [-2,2])tube(p,ink,x,1.48,-2.63,.1,2.96,.1)
    panel(p,0,3.11,-2.54,6.5,1.76,'奶蛙公司',null,'#ffda2e',210).material.side=T.FrontSide
    const mail=group(p,3.56,0,.37)
    box(mail,'#ed7243',0,.56,0,1.24,1.11,.89,.12)
    box(mail,gold,0,1.1,0,1.4,.19,.99,.08)
    box(mail,ink,0,.91,.45,.82,.13,.05)
    panel(mail,0,.57,.47,1.13,.39,'待确认',cream,ink)
    mail.userData.action={type:'pending'}
    p.userData.sleep=sleep
    p.userData.animate=frog(p,mascot)
  }
  if(!roof||!sleep){
    const light=new T.PointLight('#ffcf86',roof?.22:5.6,roof?3:5,1.5)
    light.position.set(0,1.84,1.63);p.add(light)
  }
  return p
}
export function elevator(parent,glass){
  const g=group(parent,liftX,0,0)
  for(let i of [-1,1])for(let j of [-1,1])tube(g,ink,i*.57,.5,j*.68,.078,1,.078)
  const car=group(parent,liftX,0,0)
  for(let y of [0,1.72])box(car,gold,0,y,0,1.28,.16,1.52,.07)
  box(car,glass,0,.89,0,1.19,1.66,1.42)
  panel(car,0,1.14,.73,.55,.5,'▲',ink,gold)
  return {g,car}
}
export function board(p,x,y,z,w,h,items,heading){
  const g=group(p,x,y,z)
  box(g,wood,0,0,0,w,h,.13,.055)
  box(g,'#e6ab6d',0,0,.07,w-.14,h-.14,.03)
  panel(g,0,h*.295,.11,w*.9,h*.26,heading)
  const cols=Math.max(3,Math.ceil(Math.sqrt(items.length*1.6))),rows=Math.max(2,Math.ceil(items.length/cols))
  items.forEach(([color,action],i)=>{
    let a=w*.83/cols,b=h*.57/rows
    const note=box(g,bright(color),(i%cols-(cols-1)/2)*a,h*.1-(Math.floor(i/cols)+.5)*b,.115,a*.83,b*.86,.035)
    note.rotation.z=.07*Math.sin(i*7);note.userData.action=action
  })
  if(!items.length)panel(g,0,-h*.14,.11,w*.79,h*.31,'暂无上报',cream,ink)
  return g
}
export {box,desk}
