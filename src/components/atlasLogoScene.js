import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

export function mountAtlasLogo(element){
 const life=new AbortController(),media=matchMedia('(prefers-reduced-motion: reduce)');
 const listen=(target,type,handler,options={})=>target.addEventListener(type,handler,{...options,signal:life.signal});
 let disposed=false,visible=true,frame=0,time=0,pulse=0,previous=performance.now(),activeUntil=0,down=null,dragged=false;
 const pointer=new THREE.Vector2(),follow=new THREE.Vector2(),turn=new THREE.Vector2();
 const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power',failIfMajorPerformanceCaveat:true});
 // Decorative animation must not compete with the primary explorer on CPU-only graphics.
 const gl=renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');
 const device=info?String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)):String(gl.getParameter(gl.RENDERER));
 if(/swiftshader|llvmpipe|software|basic render driver/i.test(device)){renderer.dispose();renderer.forceContextLoss();throw Error('Static Atlas fallback on software graphics');}
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.setClearColor(0,0);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
 const canvas=renderer.domElement;canvas.setAttribute('aria-hidden','true');element.append(canvas);
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(38,1,.1,30);camera.position.set(0,.15,7);
 const pmrem=new THREE.PMREMGenerator(renderer),room=new RoomEnvironment(),environment=pmrem.fromScene(room,.04,.1,100,{size:64});scene.environment=environment.texture;scene.environmentIntensity=1.2;room.dispose();pmrem.dispose();
 const key=new THREE.DirectionalLight(0xffe2bd,5);key.position.set(-3,5,4);scene.add(key);
 const rim=new THREE.DirectionalLight(0xa7d5ef,4);rim.position.set(4,1,-3);scene.add(rim);
 const light=new THREE.PointLight(0xff905d,18,15);light.position.set(2,-1,2);scene.add(light);
 const root=new THREE.Group();scene.add(root);
 const gold=new THREE.MeshPhysicalMaterial({color:0xe0bd85,metalness:1,roughness:.27,clearcoat:1,clearcoatRoughness:.19});
 const bronze=new THREE.MeshPhysicalMaterial({color:0xb96e48,metalness:1,roughness:.26,clearcoat:.8});
 const dark=new THREE.MeshPhysicalMaterial({color:0x394954,metalness:.95,roughness:.25});
 const shine=new THREE.MeshPhysicalMaterial({color:0xe6d5bc,metalness:1,roughness:.16});
 const a=new THREE.Shape();a.moveTo(-.88,-.91);a.lineTo(-.29,1.04);a.lineTo(.29,1.04);a.lineTo(.88,-.91);a.lineTo(.35,-.91);a.lineTo(.20,-.36);a.lineTo(-.20,-.36);a.lineTo(-.35,-.91);a.closePath();
 const hole=new THREE.Path();hole.moveTo(0,.50);hole.lineTo(-.13,.03);hole.lineTo(.13,.03);hole.closePath();a.holes.push(hole);
 const geometry=new THREE.ExtrudeGeometry(a,{depth:.52,bevelEnabled:true,bevelSegments:5,steps:1,bevelSize:.055,bevelThickness:.055,curveSegments:16});geometry.center();
 const monogram=new THREE.Mesh(geometry,[gold,bronze]);root.add(monogram);
 monogram.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry,38),new THREE.LineBasicMaterial({color:0xf5d8ab,transparent:true,opacity:.2})));
 const rings=[];
 for(let i=0;i<3;i++){
  const pivot=new THREE.Group(),radius=1.48+i*.235;root.add(pivot);
  pivot.add(new THREE.Mesh(new THREE.TorusGeometry(radius,i===0?.025:i===1?.021:.014,8,100),i===0?gold:i===1?bronze:dark));
  const seed=new THREE.Mesh(new THREE.SphereGeometry(i===0?.065:.043,12,8),i===0?shine:gold);pivot.add(seed);
  const trail=new THREE.Mesh(new THREE.TorusGeometry(radius,.009,6,24,.65),new THREE.MeshBasicMaterial({color:i===1?0xe99b78:0xf4d7a4,transparent:true,opacity:.55}));pivot.add(trail);
  rings.push({pivot,radius,seed,trail,offset:i*2.2});
 }
 function render(dt){
  if(!media.matches)time+=dt*.85;pulse=Math.max(0,pulse-dt*.65);follow.lerp(pointer,1-Math.exp(-dt*5));
  monogram.position.y=Math.sin(time*.85)*.055;monogram.rotation.y=Math.sin(time*.36)*.14;monogram.rotation.z=Math.sin(time*.21)*.025;monogram.scale.setScalar(1+pulse*.035);
  root.rotation.y=-.42+turn.x+Math.sin(time*.15)*.23+follow.x*.20;root.rotation.x=.05+turn.y+Math.sin(time*.2)*.07+follow.y*.12;
  rings.forEach((r,i)=>{r.pivot.rotation.set(.65+i*.55+Math.sin(time*.23+i)*.16,.3+i*.8+time*(i%2===0?.12:-.09),i*.5+time*.06);r.pivot.scale.setScalar(1+pulse*(.08+i*.03));const theta=time*(.4+i*.13)+r.offset;r.seed.position.set(Math.cos(theta)*r.radius,Math.sin(theta)*r.radius,0);r.trail.rotation.z=theta-.65;r.trail.material.opacity=.38+pulse*.5;});
  key.position.set(-3+Math.sin(time*.24)*2.5,5,4+Math.cos(time*.2)*1.2);key.intensity=5+pulse*3;light.intensity=18+pulse*32;
  renderer.render(scene,camera);
 }
 function tick(now){frame=0;if(disposed||!visible||document.hidden)return;const dt=Math.min((now-previous)/1000,.05);previous=now;render(dt);if(!media.matches||pulse>0||down||now<activeUntil)frame=requestAnimationFrame(tick);}
 function start(){if(!frame&&!disposed&&visible&&!document.hidden){previous=performance.now();frame=requestAnimationFrame(tick);}}
 function energize(){pulse=1;activeUntil=performance.now()+1800;start();}
 function resize(){if(disposed)return;const width=element.clientWidth,height=element.clientHeight;renderer.setSize(Math.max(1,width),Math.max(1,height),false);camera.aspect=width/Math.max(1,height);camera.updateProjectionMatrix();render(0);start();}
 listen(canvas,'pointerdown',event=>{if(event.button!==0)return;event.preventDefault();down={id:event.pointerId,x:event.clientX,y:event.clientY};dragged=false;canvas.setPointerCapture(event.pointerId);activeUntil=performance.now()+1000;start();});
 listen(canvas,'pointermove',event=>{const r=canvas.getBoundingClientRect();if(down&&down.id===event.pointerId){const dx=event.clientX-down.x,dy=event.clientY-down.y;if(Math.abs(dx)+Math.abs(dy)>2)dragged=true;turn.x+=dx*.018;turn.y=THREE.MathUtils.clamp(turn.y+dy*.012,-1.2,1.2);down.x=event.clientX;down.y=event.clientY;}else pointer.set((event.clientX-r.left)/r.width*2-1,(event.clientY-r.top)/r.height*2-1);activeUntil=performance.now()+700;start();});
 const release=event=>{down=null;if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);};
 listen(canvas,'pointerup',release);listen(canvas,'pointercancel',release);listen(canvas,'lostpointercapture',()=>{down=null;});
 listen(canvas,'pointerleave',()=>{pointer.set(0,0);activeUntil=performance.now()+700;start();});
 listen(element,'click',event=>{if(dragged){event.preventDefault();event.stopPropagation();dragged=false;}else energize();});
 listen(canvas,'wheel',event=>{event.preventDefault();camera.position.z=THREE.MathUtils.clamp(camera.position.z+event.deltaY*.004,5.2,9);activeUntil=performance.now()+300;start();},{passive:false});
 const keyTarget=element.closest('a')??element;
 listen(keyTarget,'keydown',event=>{if(event.key===' '&&keyTarget.tagName==='A'){event.preventDefault();energize();}if(event.key.toLowerCase()==='r'){turn.set(0,0);camera.position.z=7;energize();}});
 listen(document,'visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;}else start();});
 listen(media,'change',start);
 const ro=new ResizeObserver(resize);ro.observe(element);
 const io=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(visible)start();else{cancelAnimationFrame(frame);frame=0;}});io.observe(element);
 const releaseResources=()=>{const geometries=new Set(),materials=new Set();scene.traverse(object=>{if(object.geometry)geometries.add(object.geometry);for(const material of Array.isArray(object.material)?object.material:object.material?[object.material]:[])materials.add(material);});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());environment.dispose();renderer.dispose();};
 listen(canvas,'webglcontextlost',event=>{event.preventDefault();element.dataset.atlasReady='false';cancelAnimationFrame(frame);frame=0;disposed=true;});
 resize();element.dataset.atlasReady='true';
 return ()=>{disposed=true;life.abort();cancelAnimationFrame(frame);ro.disconnect();io.disconnect();releaseResources();canvas.remove();delete element.dataset.atlasReady;};
}
