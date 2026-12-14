const panel = document.querySelector('.controls');
const inputs = [...panel.querySelectorAll('input')];
const circles = document.querySelectorAll('#corners circle');
const profile = document.querySelector('#outline');

function draw() {
  const values = inputs.map(input => {
    input.nextElementSibling.value = Number(input.value).toFixed(2);
    return Number(input.value);
  });
  const [ridge, left, right, bottomLeft, bottomRight] = values;
  const top = 2.655 / 2;
  const eave = (side, r) => {
    const x = 1.4 - r;
    return [side * x, top - ridge - x + Math.SQRT2 * (ridge - r), r];
  };
  const corners = [
    [0, top - ridge, ridge], eave(-1, left), eave(1, right),
    [-1.4 + bottomLeft, bottomLeft - top, bottomLeft],
    [1.4 - bottomRight, bottomRight - top, bottomRight],
  ];
  corners.forEach(([x, y, r], i) => {
    circles[i].setAttribute('cx', x);
    circles[i].setAttribute('cy', -y);
    circles[i].setAttribute('r', r);
  });
  // Each supporting line touches the outermost circle in its direction.
  const points = [];
  for (let i = 0; i < 720; i++) {
    const angle = i * Math.PI / 360;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const support = ([x, y, r]) => x * dx + y * dy + r;
    const [x, y, r] = corners.reduce((a, b) => support(a) > support(b) ? a : b);
    points.push((x + dx * r) + ',' + (-y - dy * r));
  }
  profile.setAttribute('points', points.join(' '));
  if (upload) upload(mesh(corners, values[5], values[6]));
}
panel.addEventListener('input', draw);
panel.querySelector('button').onclick = () => {
  inputs.forEach(input => input.value = input.defaultValue);
  draw();
};

function mesh(corners, bevel, depth) {
  // Adjacent arcs share a tangent at each end of a straight edge.
  const contour = [];
  for (const [index,start,end] of [[2,0,1],[0,1,3],[1,3,4],[3,4,6],[4,6,8]]) {
    const [x,y,r] = corners[index];
    for (let i=start*16; i<=end*16; i++) {
      const a=i*Math.PI/64;
      contour.push([x,y,r,Math.cos(a),Math.sin(a)]);
    }
  }
  const vertices=[];
  const ring=(inset,z,c,s)=>contour.map(([x,y,r,u,v])=>
    [x+(r-inset)*u,y+(r-inset)*v,z,u*c,v*c,s]);
  function strip(a,b) {
    for(let i=0;i<a.length;i++) {
      const j=(i+1)%a.length;
      vertices.push(...a[i],...a[j],...b[j],...a[i],...b[j],...b[i]);
    }
  }
  const halfDepth=depth/2;
  const h=halfDepth-bevel;
  strip(ring(0,-h,1,0),ring(0,h,1,0));
  for (const side of [-1,1]) {
    let edge=ring(0,side*h,1,0);
    for(let i=1;bevel && i<=12;i++) {
      const a=i*Math.PI/24,c=Math.cos(a),s=Math.sin(a);
      const next=ring(bevel*(1-c),side*(h+bevel*s),c,side*s);
      strip(edge,next);
      edge=next;
    }
    for(let i=0;i<edge.length;i++) {
      const p=edge[i],q=edge[(i+1)%edge.length];
      vertices.push(0,0,side*halfDepth,0,0,side,...p.slice(0,3),0,0,side,...q.slice(0,3),0,0,side);
    }
  }
  return new Float32Array(vertices);
}

const vertexSource=`
attribute vec3 position, normal;
uniform vec2 rotation, scale;
varying vec3 n, color;
vec3 rotate(vec3 p) {
  vec2 c=cos(rotation), s=sin(rotation);
  vec3 q=vec3(c.x*p.x+s.x*p.z,p.y,c.x*p.z-s.x*p.x);
  return vec3(q.x,c.y*q.y-s.y*q.z,s.y*q.y+c.y*q.z);
}
void main() {
  vec3 p=rotate(position);
  n=rotate(normal);
  color=mix(vec3(0.,.365,1.),vec3(0.,1.,.694),clamp(.5+.18*position.x+.27*position.y,0.,1.));
  gl_Position=vec4(p.xy*scale,-p.z*.2,1.-p.z*.10);
}`;
const fragmentSource=`
precision mediump float;
varying vec3 n, color;
void main() {
  vec3 N=normalize(n);
  vec3 L=normalize(vec3(-.55,.8,1.));
  float diffuse=max(dot(N,L),0.);
  float shine=pow(max(dot(N,normalize(L+vec3(0.,0.,1.))),0.),42.);
  float rim=pow(1.-clamp(N.z,0.,1.),3.);
  gl_FragColor=vec4(color*(.46+.64*diffuse)+vec3(.62*shine)+vec3(.1,.32,.45)*rim,1.);
}`;

function renderer(canvas,gl) {
  const program=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  for(const [name,offset] of [['position',0],['normal',12]]) {
    const index=gl.getAttribLocation(program,name);
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index,3,gl.FLOAT,false,24,offset);
  }
  const rotation=gl.getUniformLocation(program,'rotation');
  const scale=gl.getUniformLocation(program,'scale');
  let yaw,pitch,zoom,count=0;
  function paint() {
    if(!canvas.clientWidth || !count) return;
    const dpr=Math.min(devicePixelRatio,2);
    const w=Math.round(canvas.clientWidth*dpr),h=Math.round(canvas.clientHeight*dpr);
    if(canvas.width!==w || canvas.height!==h) {
      canvas.width=w; canvas.height=h;
    }
    const size=Math.min(w,h)*zoom*.53;
    gl.viewport(0,0,w,h);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(rotation,yaw,pitch);
    gl.uniform2f(scale,size/w,size/h);
    gl.drawArrays(gl.TRIANGLES,0,count);
  }
  function reset() { yaw=-.48; pitch=.28; zoom=1; paint(); }
  reset();
  panel.querySelector('button').addEventListener('click',reset);
  new ResizeObserver(paint).observe(canvas);
  let drag;
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    drag=[e.clientX,e.clientY,yaw,pitch];
  };
  canvas.onlostpointercapture=()=>drag=null;
  canvas.onpointermove=e=>{
    if(!drag) return;
    yaw=drag[2]+(e.clientX-drag[0])*.012;
    pitch=drag[3]+(e.clientY-drag[1])*.012;
    paint();
  };
  function magnify(step) {
    zoom=Math.max(.4,Math.min(3,zoom*Math.exp(step)));
    paint();
  }
  canvas.onwheel=e=>{
    e.preventDefault();
    magnify(-e.deltaY*(e.deltaMode ? .04 : .0015));
  };
  canvas.onkeydown=e=>{
    switch(e.key) {
      case 'ArrowLeft': yaw-=.1; break;
      case 'ArrowRight': yaw+=.1; break;
      case 'ArrowUp': pitch-=.1; break;
      case 'ArrowDown': pitch+=.1; break;
      case '+': case '=': magnify(.1); break;
      case '-': magnify(-.1); break;
      default: return;
    }
    e.preventDefault();
    paint();
  };
  return data=>{
    count=data.length/6;
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
    paint();
  };
}

const canvas=document.querySelector('.viewer canvas');
const [solid,flat]=document.querySelectorAll('.modes button');
const gl=canvas.getContext('webgl',{antialias:true});
const upload=gl && renderer(canvas,gl);
function mode(isSolid) {
  canvas.hidden=!isSolid;
  profile.ownerSVGElement.style.display=isSolid?'none':'block';
  solid.setAttribute('aria-pressed',String(isSolid));
  flat.setAttribute('aria-pressed',String(!isSolid));
  inputs[5].disabled=inputs[6].disabled=!isSolid;
  draw();
}
solid.disabled=!gl;
solid.onclick=()=>mode(true);
flat.onclick=()=>mode(false);
mode(Boolean(gl));
