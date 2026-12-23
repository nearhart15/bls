// Render only when the scroll position changes. The sphere, resin veins and
// finger holes rotate together in object space while the studio lights stay put.
const fragment = `
precision highp float;
varying vec2 uv;
uniform float turn;
mat2 rotate(float a) {
    float c=cos(a), s=sin(a);
    return mat2(c,s,-s,c);
}
float hash(vec3 p) {
    p=fract(p*.1031);
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
}
float noise(vec3 p) {
    vec3 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    vec3 d=vec3(1.,0.,0.);
    vec4 v=mix(vec4(hash(i),hash(i+d.yxy),hash(i+d.yyx),hash(i+d.yxx)),
               vec4(hash(i+d.xyy),hash(i+d.xxy),hash(i+d.xyx),hash(i+d.xxx)),f.x);
    return mix(mix(v.x,v.y,f.y),mix(v.z,v.w,f.y),f.z);
}
float marble(vec3 p) {
    float a=noise(p*2.8);
    float b=noise(p*5.+a*2.);
    float c=noise(p*12.+b*3.);
    return a*.52+b*.31+c*.13+noise(p*46.)*.04;
}
void main() {
    float r=dot(uv,uv);
    if(r>1.) discard;
    vec3 n=vec3(uv,sqrt(1.-r));
    vec3 p=n;
    // Sample the surface about a tilted axle while the lights stay fixed.
    float tilt=mix(.65,.12,smoothstep(.5,2.2,turn));
    p.xz=rotate(-tilt)*p.xz;
    p.yz=rotate(turn)*p.yz;
    p.xz=rotate(tilt)*p.xz;
    float vein=marble(p);
    float silk=.5+.5*sin(vein*39.+p.y*4.);
    vec3 base=mix(vec3(.009,.018,.09),vec3(.028,.22,.76),smoothstep(.23,.7,vein)*(.4+.6*silk));
    base+=vec3(.02,.48,.72)*pow(silk,7.)*smoothstep(.37,.72,vein);
    float light=max(0.,dot(n,normalize(vec3(-.44,.78,.54))));
    vec3 color=base*(.23+light*1.32);
    float edge=pow(1.-n.z,2.4);
    color+=vec3(.12,.52,1.)*edge*(1.+n.y);
    color+=vec3(.15,.33,.89)*pow(max(0.,dot(n,normalize(vec3(.92,.46,.24)))),16.);
    vec3 refl=reflect(vec3(0.,0.,-1.),n);
    float strip=abs(refl.y-.73-refl.x*.17);
    color+=vec3(.6,.78,1.)*exp(-strip*10.)*smoothstep(-.3,.45,refl.z);
    color+=vec3(.9,.96,1.)*(1.-smoothstep(.035,.066,strip))*smoothstep(.16,.32,refl.z);
    color+=vec3(.3,.55,1.)*exp(-abs(refl.x+.92)*32.)*smoothstep(.0,.38,refl.z);
    float hole=min(length(p-normalize(vec3(-.43,.47,1.)))-.108,
                   length(p-normalize(vec3(-.08,.57,1.)))-.108);
    hole=min(hole,length(p-normalize(vec3(-.11,-.015,1.)))-.137);
    color+=vec3(.35,.7,1.)*exp(-abs(hole)*185.)*(1.-n.y);
    color=mix(vec3(.002,.005,.025)+vec3(.02,.07,.24)*exp(min(hole,0.)*38.),color,smoothstep(-.008,.005,hole));
    gl_FragColor=vec4(color,1.);
}`;

export function seasonBall(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl", {alpha:true, depth:false, antialias:false});
    if (!gl) return;
    const program = gl.createProgram();
    if (!program) return;
    function attach(type:number, source:string) {
        if (!gl || !program) return;
        const shader = gl.createShader(type);
        if (!shader) return;
        gl.shaderSource(shader,source);
        gl.compileShader(shader);
        gl.attachShader(program,shader);
        gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER, "attribute vec2 pos; varying vec2 uv; void main(){uv=pos;gl_Position=vec4(pos,0.,1.);}");
    attach(gl.FRAGMENT_SHADER,fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) {
        gl.deleteProgram(program);
        return;
    }
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const pos = gl.getAttribLocation(program,"pos");
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
    gl.useProgram(program);
    const turn = gl.getUniformLocation(program,"turn");
    return {
        paint(angle:number) {
            gl.uniform1f(turn,angle);
            gl.drawArrays(gl.TRIANGLES,0,3);
        },
        dispose() {
            gl.deleteBuffer(buffer);
            gl.deleteProgram(program);
        }
    };
}
