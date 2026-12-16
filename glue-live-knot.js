/* A sweep along a torus knot, with a rotation-minimising frame and baked proximity shading. */
(function () {
  'use strict';
  const tau = 2 * Math.PI, sin = Math.sin, cos = Math.cos;
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const add = (a,b,k=1) => [a[0]+k*b[0], a[1]+k*b[1], a[2]+k*b[2]];
  const unit = a => { const k = 1/Math.sqrt(dot(a,a)); return [a[0]*k,a[1]*k,a[2]*k]; };
  const clamp = (v,lo=0,hi=1) => Math.min(hi,Math.max(lo,v));
  const palettes = {
    mint:   [.045,.081,.195, .23,.35,.77, .08,.79,.79, .73,1,.91, .69,.57,1],
    violet: [.092,.051,.23, .36,.20,.74, .69,.49,1, .95,.83,1, .32,.85,1],
    amber:  [.15,.045,.086, .56,.15,.13, .97,.50,.13, 1,.94,.70, .97,.46,.53]
  };
  const defaults = { p:2,q:3,radius:.28,twist:3,color:'mint' };
  function sweep({p,q,radius:r,twist}, software) {
    const m = 224 + q*40, n = software ? 168 : 88;
    const c=[],t=[],a=[],b=[],s=[0], samples=[];
    let length=0;
    for(let i=0;i<=m;i++){
      const u=tau*i/m,v=u*p,w=u*q,h=1+.53*cos(w),dh=-.53*q*sin(w);
      c.push([h*cos(v),h*sin(v),.64*sin(w)]);
      t.push(unit([dh*cos(v)-p*h*sin(v),dh*sin(v)+p*h*cos(v),.64*q*cos(w)]));
      if(i){
        const d=add(c[i],c[i-1],-1);
        length+=Math.sqrt(dot(d,d));s.push(length);
        const f=add(t[i-1],t[i]);
        a.push(unit(add(a[i-1],f,-2*dot(a[i-1],f)/dot(f,f))));
      } else a.push([1,0,0]);
      b.push(cross(t[i],a[i]));
    }
    const turn=Math.atan2(dot(a[0],b[m]),dot(a[0],a[m])) + twist*tau;
    for(let i=0;i<m;i+=4) samples.push([c[i],(s[i+4]-s[i])*r*.41]);
    const vertices=new Float32Array((m+1)*(n+1)*10);
    const indices=software?new Uint32Array(m*n*6):new Uint16Array(m*n*6);
    let at=0,ii=0;
    for(let i=0;i<=m;i++){
      const others=[];
      for(const [pt,weight] of samples) {
        const d=add(pt,c[i],-1),dd=dot(d,d);
        if(dd>r*r && dd<3.6) others.push(dot(d,a[i]),dot(d,b[i]),dd+r*r,weight);
      }
      for(let j=0;j<=n;j++){
        const angle=tau*j/n+turn*s[i]/length,x=cos(angle),y=sin(angle);
        let shade=0;
        for(let l=0;l<others.length;l+=4){
          const h=others[l]*x+others[l+1]*y;
          if(h>r){
            const d2=Math.max(.012,others[l+2]-2*r*h);
            shade+=(h-r)*others[l+3]/(d2*Math.sqrt(d2));
          }
        }
        for(let k=0;k<3;k++) vertices[at+k]=c[i][k]+r*(x*a[i][k]+y*b[i][k]);
        for(let k=0;k<3;k++) vertices[at+3+k]=x*a[i][k]+y*b[i][k];
        for(let k=0;k<3;k++) vertices[at+6+k]=t[i][k];
        vertices[at+9]=j/n;
        // The magnitude of the unit normal carries the occlusion term.
        const visibility=.18+.82*Math.exp(-shade*1.65);
        for(let k=3;k<6;k++) vertices[at+k]*=visibility;
        at+=10;
        if(j<n && i<m){
          const u=i*(n+1)+j,v=u+n+1;
          indices[ii++]=u;indices[ii++]=u+1;indices[ii++]=v;
          indices[ii++]=v;indices[ii++]=u+1;indices[ii++]=v+1;
        }
      }
    }
    return {vertices,indices,centres:c,n,m,r};
  }

  const vs=`
  attribute vec3 position,normal,tangent;
  attribute float u;
  uniform mat3 rotation;
  uniform vec4 fit;
  varying vec3 N,T;
  varying float U,Z;
  void main(){
    vec3 P=rotation*position;
    N=rotation*normal; T=rotation*tangent;
    U=u; Z=P.z;
    gl_Position=vec4((P.xy-fit.xy)*fit.zw,-.32*P.z,1.);
  }`;
  const fs=`
  precision highp float;
  varying vec3 N,T;
  varying float U,Z;
  uniform vec3 ink,blue,base,light,edge;
  const float tau=6.28318530718;
  void main(){
    float ao=clamp(length(N),.1,1.);
    vec3 n=normalize(N), t=normalize(T);
    vec3 b=normalize(cross(t,n));
    float f=U*72.;
    float spread=WIDTH;
    float fine=1.-smoothstep(.2,.68,spread);
    float phi=tau*f;
    float rib=cos(phi);
    float gap=pow(max(0.,.5-.5*rib),4.);
    float streak=.5+.5*cos(phi*.25+.7*sin(6.*tau*U));
    float band=cos(12.*tau*U);
    float groove=mix(.15,gap,fine);
    vec3 v=normalize(n+b*(.065*sin(tau*12.*U)+.25*sin(phi)*fine));
    vec3 key=normalize(vec3(-.55,.76,.68));
    float diffuse=dot(v,key);
    float soft=dot(n,key);
    float h=clamp(.42+.33*soft+.18*diffuse+.10*Z+.04*band,0.,1.);
    vec3 c=mix(ink,blue,smoothstep(.03,.46,h));
    c=mix(c,base,smoothstep(.34,.72,h));
    c=mix(c,light,smoothstep(.66,1.,h));
    float rim=pow(1.-clamp(n.z,0.,1.),2.);
    float lower=max(dot(v,normalize(vec3(.48,-.72,.38))),0.);
    c=mix(c,edge,.57*pow(lower,5.)+.19*rim);
    c*=.81+.13*streak+.052*band+.08*rib*fine;
    float spec=pow(max(dot(v,normalize(vec3(-.38,.54,1.))),0.),44.);
    float silk=pow(max(dot(v,normalize(vec3(.78,.28,.7))),0.),18.);
    float glint=pow(max(dot(v,normalize(vec3(-.34,-.88,.5))),0.),65.);
    c+=light*(.60*spec+.37*silk+.56*glint);
    c+=edge*rim*(.25+.35*max(0.,v.y));
    c*=1.-.53*groove;
    c*=(.89+.14*Z)*ao;
    c+=vec3(.008,.015,.04);
    gl_FragColor=vec4(c,1.);
  }`;
  function webGL(gl) {
    const p=gl.createProgram();
    function attach(type,src){
      const sh=gl.createShader(type);
      gl.shaderSource(sh,src);gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(p,sh);gl.deleteShader(sh);
    }
    const derivatives=gl.getExtension('OES_standard_derivatives');
    attach(gl.VERTEX_SHADER,vs);
    attach(gl.FRAGMENT_SHADER,(derivatives?'#extension GL_OES_standard_derivatives : enable\n':'')+fs.replace('WIDTH',derivatives?'fwidth(f)':'.2'));
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
    gl.useProgram(p);
    const vb=gl.createBuffer(),ib=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,vb);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);
    for(const [name,count,offset] of [['position',3,0],['normal',3,12],['tangent',3,24],['u',1,36]]){
      const a=gl.getAttribLocation(p,name);
      gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,count,gl.FLOAT,false,40,offset);
    }
    const [rot,fit,...colors]=['rotation','fit','ink','blue','base','light','edge'].map(k=>gl.getUniformLocation(p,k));
    gl.enable(gl.DEPTH_TEST);
    let previous;
    return {
      draw(mesh,R,F,C,w,h){
        if(previous!==mesh){
          gl.bufferData(gl.ARRAY_BUFFER,mesh.vertices,gl.STATIC_DRAW);
          gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);
          previous=mesh;
        }
        gl.viewport(0,0,w,h);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.uniformMatrix3fv(rot,false,R);gl.uniform4fv(fit,F);
        colors.forEach((v,k)=>gl.uniform3fv(v,C.slice(k*3,k*3+3)));
        gl.drawElements(gl.TRIANGLES,mesh.indices.length,gl.UNSIGNED_SHORT,0);
      },
      destroy(){gl.deleteBuffer(vb);gl.deleteBuffer(ib);gl.deleteProgram(p);}
    };
  }
  // Software path uses the same surface, occlusion values and camera.
  function software(ctx){
    let frame,depth,screen;
    return {
      draw({vertices:V,indices:I,n},R,F,C,w,h){
        if(!frame||w!==frame.width||h!==frame.height){
          frame=ctx.createImageData(w,h);depth=new Float32Array(w*h);
        }
        const pixels=frame.data;
        pixels.fill(0);depth.fill(-10);
        if(!screen||screen.length<V.length)screen=new Float32Array(V.length);
        const S=screen;
        for(let i=0;i<V.length;i+=10){
          for(let k=0;k<3;k++){
            S[i+k]=R[k]*V[i]+R[k+3]*V[i+1]+R[k+6]*V[i+2];
            S[i+k+3]=R[k]*V[i+3]+R[k+3]*V[i+4]+R[k+6]*V[i+5];
          }
          S[i]=w*.5*(1+(S[i]-F[0])*F[2]);
          S[i+1]=h*.5*(1-(S[i+1]-F[1])*F[3]);
          const ao=Math.sqrt(S[i+3]**2+S[i+4]**2+S[i+5]**2);
          const x=S[i+3]/ao,y=S[i+4]/ao,z=S[i+5]/ao;
          const u=V[i+9]*tau,rib=cos(u*n/4);
          const sh=clamp(.405+.45*(-.55*x+.76*y+.68*z)+.115*S[i+2]+.051*cos(7*u)+.05*sin(u*n/4),0,.9999)*3;
          const ix=Math.floor(sh),frac=sh-ix;
          const highlight=.58*clamp(-.32*x+.45*y+.83*z)**36+.33*clamp(.69*x+.25*y+.67*z)**14;
          const glow=.21*(1-clamp(z))**2+.53*clamp(.51*x-.76*y+.4*z)**6;
          const gain=ao*(.9+.13*S[i+2])*(.84+.08*rib-.33*Math.max(0,-rib)+.06*cos(11*u))*255;
          for(let k=0;k<3;k++){
            const main=C[ix*3+k]*(1-frac)+C[(ix+1)*3+k]*frac;
            S[i+3+k]=gain*(main*(1-.65*glow)+C[k+12]*glow+highlight*C[9+k])+k*4;
          }
        }
        for(let i=0;i<I.length;i+=3){
          const a=10*I[i],b=10*I[i+1],c=10*I[i+2];
          const ax=S[a],ay=S[a+1],bx=S[b],by=S[b+1],cx=S[c],cy=S[c+1];
          const dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay;
          const det=dx*ey-dy*ex;
          if(det>=-1e-6)continue;
          const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(w-1,Math.max(ax,bx,cx));
          const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(h-1,Math.max(ay,by,cy));
          for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
            const v=((x-ax)*ey-(y-ay)*ex)/det;
            const l=((y-ay)*dx-(x-ax)*dy)/det;
            const u=1-v-l;
            if(v<-.00001||l<-.00001||u<-.00001)continue;
            const z=u*S[a+2]+v*S[b+2]+l*S[c+2],idx=y*w+x;
            if(depth[idx]>=z)continue;
            depth[idx]=z;
            for(let k=0;k<3;k++)pixels[4*idx+k]=u*S[a+3+k]+v*S[b+3+k]+l*S[c+3+k];
            pixels[4*idx+3]=255;
          }
        }
        ctx.putImageData(frame,0,0);
      }, destroy(){frame=depth=screen=null;}
    };
  }
  window.createGlueKnot=function(canvas,{interactive=true,animate=true,zoomable=false,onZoom}={}){
    const gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true,premultipliedAlpha:true});
    let renderer=gl?webGL(gl):software(canvas.getContext('2d'));
    let state={...defaults}, mesh=null, time=0,last=0,raf=0,visible=true,dirty=true,lost=false,dead=false;
    // Orthographic presets in Y-up coordinates. The default retains the cover's pose.
    const views={
      default:[-.16,.08,1.2], front:[0,0,0],
      top:[Math.PI/2,0,0], side:[0,-Math.PI/2,0],
      iso:[Math.asin(1/Math.sqrt(6)),-Math.atan(Math.sqrt(1.5)),-Math.atan(.5)]
    };
    let [pitch,yaw,roll]=views.default;
    let zoom=1,drag=null,pinch=null;
    const reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
    const initialStyle=[canvas.style.touchAction,canvas.style.cursor];
    function redraw(){dirty=true;queue();}
    function queue(){
      if(!raf&&!dead&&!lost&&visible&&!document.hidden)raf=requestAnimationFrame(draw);
    }
    function draw(now){
      raf=0;
      const moving=animate&&!reduce.matches&&!drag;
      if(moving&&!dirty&&last&&now-last<(gl?26:62)){queue();return;}
      if(moving&&last)time+=Math.min(.08,(now-last)/1000);
      last=now;dirty=false;
      const rect=canvas.getBoundingClientRect();
      if(!rect.width||!rect.height)return;
      const dpr=Math.min(window.devicePixelRatio||1,gl?2.5:2,(gl?1950:1080)/Math.max(rect.width,rect.height));
      const w=Math.max(1,Math.round(rect.width*dpr)),h=Math.max(1,Math.round(rect.height*dpr));
      if(canvas.width!==w)canvas.width=w;
      if(canvas.height!==h)canvas.height=h;
      if(!mesh)mesh=sweep(state,!gl);
      const ax=pitch+.14*sin(time*.45),ay=yaw+.18*sin(time*.32);
      const az=roll+time*.049;
      const X=cos(ax),Y=cos(ay),Z=cos(az),x=sin(ax),y=sin(ay),z=sin(az);
      const R=[Y*Z+y*x*z,X*z,-y*Z+Y*x*z,-Y*z+y*x*Z,X*Z,y*z+Y*x*Z,y*X,-x,Y*X];
      let l=Infinity,r=-Infinity,t=-Infinity,b=Infinity;
      for(const [a,d,e] of mesh.centres){
        const xx=a*R[0]+d*R[3]+e*R[6],yy=a*R[1]+d*R[4]+e*R[7];
        l=Math.min(l,xx);r=Math.max(r,xx);b=Math.min(b,yy);t=Math.max(t,yy);
      }
      const scale=zoom*1.84*Math.min(w/(r-l+2*mesh.r),h/(t-b+2*mesh.r));
      renderer.draw(mesh,R,[(l+r)/2,(t+b)/2,scale/w,scale/h],palettes[state.color],w,h);
      if(moving)queue();
    }
    function update(args={}){
      const o={...state,...args};
      o.p=clamp(Math.round(Number(o.p)||2),1,9);o.q=clamp(Math.round(Number(o.q)||3),1,9);
      o.radius=clamp(Number(o.radius)||.28,.12,.4);
      o.twist=clamp(Number(o.twist)||0,0,10);
      if(!Object.hasOwn(palettes,o.color))o.color='mint';
      if(['p','q','radius','twist'].some(k=>o[k]!==state[k]))mesh=null;
      state=o;redraw();
    }
    function setZoom(value){
      if(dead||!Number.isFinite(value))return zoom;
      const next=clamp(value,.55,2);
      if(zoom!==next){
        zoom=next;
        redraw();
        if(typeof onZoom==='function')onZoom(zoom);
      }
      return zoom;
    }
    function setView(name){
      if(!Object.hasOwn(views,name))return;
      [pitch,yaw,roll]=views[name];
      time=last=0;
      redraw();
    }
    function setAnimation(enabled){
      animate=!!enabled;
      last=0;
      redraw();
    }
    const clean=[];
    function on(el,key,fn,opts){
      el.addEventListener(key,fn,opts);
      clean.push(()=>el.removeEventListener(key,fn,opts));
    }
    if(zoomable){
      on(canvas,'wheel',e=>{
        // Let horizontal scrolling and vertical scroll at the zoom limits pass through.
        if(!e.cancelable||e.metaKey||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
        const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1);
        const next=clamp(zoom*Math.exp(-dy*.0025),.55,2);
        if(zoom===next)return;
        e.preventDefault();
        setZoom(next);
      },{passive:false});
    }
    if(interactive){
      canvas.style.touchAction=zoomable?'pan-y':'none';canvas.style.cursor='grab';
      const distance=()=>Math.max(1,Math.hypot(drag.x-pinch.x,drag.y-pinch.y));
      on(canvas,'pointerdown',e=>{
        if(e.button||pinch)return;
        if(drag){
          if(!zoomable||e.pointerType!=='touch'||drag.type!=='touch')return;
          canvas.setPointerCapture(e.pointerId);
          pinch={id:e.pointerId,x:e.clientX,y:e.clientY,type:e.pointerType};
          pinch.scale=zoom/distance();
          return;
        }
        canvas.setPointerCapture(e.pointerId);
        drag={id:e.pointerId,x:e.clientX,y:e.clientY,type:e.pointerType};canvas.style.cursor='grabbing';
      });
      on(canvas,'pointermove',e=>{
        if(pinch){
          const point=e.pointerId===drag.id?drag:e.pointerId===pinch.id?pinch:null;
          if(!point)return;
          point.x=e.clientX;point.y=e.clientY;
          setZoom(pinch.scale*distance());
          return;
        }
        if(e.pointerId!==drag?.id)return;
        const k=4/Math.max(160,canvas.clientHeight);
        yaw+=(e.clientX-drag.x)*k;pitch+=(e.clientY-drag.y)*k;
        drag.x=e.clientX;drag.y=e.clientY;redraw();
      });
      const drop=e=>{
        if(e.pointerId===pinch?.id){pinch=null;return;}
        if(e.pointerId!==drag?.id)return;
        drag=pinch;pinch=null;
        if(!drag){canvas.style.cursor='grab';redraw();}
      };
      ['pointerup','pointercancel','lostpointercapture'].forEach(name=>on(canvas,name,drop));
    }
    if(window.IntersectionObserver){
      const obs=new IntersectionObserver(([e])=>{visible=e.isIntersecting;last=0;if(visible)redraw();});
      obs.observe(canvas);clean.push(()=>obs.disconnect());
    }
    if(window.ResizeObserver){
      const obs=new ResizeObserver(redraw);
      obs.observe(canvas);clean.push(()=>obs.disconnect());
    }
    on(window,'resize',redraw);
    on(document,'visibilitychange',()=>{last=0;redraw();});
    on(reduce,'change',redraw);
    if(gl){
      on(canvas,'webglcontextlost',e=>{e.preventDefault();lost=true;});
      on(canvas,'webglcontextrestored',()=>{renderer=webGL(gl);lost=false;redraw();});
    }
    redraw();
    return {
      update,setView,setZoom,setAnimation,
      reset(){setView('default');setZoom(1);update(defaults);},
      destroy(){
        if(dead)return;dead=true;cancelAnimationFrame(raf);
        for(const f of clean)f();
        [canvas.style.touchAction,canvas.style.cursor]=initialStyle;
        renderer.destroy();mesh=null;
      }
    };
  };
})();
