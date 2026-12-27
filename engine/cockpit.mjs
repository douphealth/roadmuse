// Procedurally shaded instrument panels. Wheel and handlebars steer with track curvature.
export function cockpit(c,w,h,mode,steer,speed,shown){
  c.save();
  const scale=Math.min(h/810,Math.max(w/1320,h/1360));
  const a=w/(2*scale);
  c.translate(w*.5,h-Math.min(h*.26,w<680?170:125)*shown+(1-shown)*h*.42);
  c.scale(scale,scale);
  function paint(color,line=0){
    if(line){c.lineWidth=line;c.strokeStyle=color;c.stroke()}else{c.fillStyle=color;c.fill()}
  }
  function path(d,color,line){c.beginPath();c[line?'strokeStyle':'fillStyle']=color;if(line)c.lineWidth=line;c[line?'stroke':'fill'](new Path2D(d))}
  function circ(x,y,r,color,line){c.beginPath();c.arc(x,y,r,0,Math.PI*2);paint(color,line)}
  function box(x,y,w,h,r,color){c.beginPath();c.roundRect(x,y,w,h,r);paint(color)}
  function grad(y,height,...stops){const g=c.createLinearGradient(0,y,0,y+height);stops.forEach((v,i)=>g.addColorStop(i/(stops.length-1),v));return g}
  function gauge(x,y,r,dial){
    const s=r/61;c.save();c.translate(x,y);c.scale(s,s);
    circ(0,0,64,'#11191e');circ(0,0,61,grad(-62,122,'#ced3c8','#474548','#aba596'));circ(0,0,58,'#090f15');
    circ(0,0,55,grad(-54,108,'#3b4146','#12191e','#0f181a'));circ(0,0,51,'#8fa69955',1);
    c.save();c.rotate(-2.37);
    for(let i=0;i<41;i++){
      const high=i>33;c.fillStyle=high?'#ff7850':'#eef1d9';c.fillRect(-.9,-50,1.8,i%5?4:9);
      if(!(i%5)){c.save();c.translate(0,-34);c.rotate(2.37-i*.118);c.font='bold 10px sans-serif';c.textAlign='center';c.fillText(String(i*(dial?4:.2)),0,3);c.restore()}
      c.rotate(.118)
    }
    c.restore();c.save();c.rotate(-2.37+Math.min(4.7,speed/(dial?160:81)*4.7));
    path('M-3 9 L0 -47 L3 9Z','#ff773e');c.restore();circ(0,0,7,'#c7c0b4');circ(0,0,5,'#12181c');
    c.restore()
  }
  c.lineCap=c.lineJoin='round';
  const black=grad(-195,215,'#687275','#242930','#0c1219','#070b0e'),metal=grad(-120,200,'#625f5a','#ece9da','#6d7274','#21282d');
  if(mode==='auto'){
    // Hood, pillars, dash, stitched leather, vents.
    path('M'+(-a)+' -104 Q0 -236 '+a+' -104 V210 H'+(-a)+'Z',grad(-180,112,'#ffe8ab','#e98233','#ae4c27'));
    for(const dir of [-1,1]){
      c.save();c.scale(dir,1);
      path('M'+a+' -480 L'+(a-64)+' -155 L'+(a-138)+' -122 L'+a+' -620Z',black);
      path('M'+(a-62)+' -153 L'+a+' -375','#877f70',4);
      c.restore()
    }
    path('M'+(-a)+' -119 Q-360 -171 -254 -167 C-185 -171 -215 -214 -46 -215 C150 -217 180 -184 232 -178 Q410 -171 '+a+' -126 V290 H'+(-a)+'Z',black);
    path('M'+(-a)+' -102 Q-372 -138 -206 -136 Q0 -234 236 -144 L'+a+' -111','#968371',2);
    path('M-245 -40 Q-230 -184 -155 -188 Q0 -219 158 -185 Q209 -172 250 -40Z','#0a1013');
    for(let d of [-1,1]){
      c.save();c.scale(d,1);
      box(254,-81,a,65,10,metal);box(257,-79,a,60,8,'#070d12');
      for(let i=0;i<6;i++)box(260,-77+i*10,a,3,1,'#3b444a');
      box(402,-79,6,56,3,metal);
      c.restore()
    }
    gauge(-125,-107,45,false);gauge(0,-123,60,true);gauge(125,-107,45,false);
    c.translate(0,-26);c.rotate(steer*.87);
    for(const [size,color] of [[37,'#080c0f'],[30,grad(-205,390,'#5b5148','#181c21','#0a0f15')],[21,grad(-198,360,'#241e1a','#151a1d','#080b11')]])circ(0,0,184,color,size);
    c.setLineDash([3,5]);circ(0,0,172,'#a2967c',1.8);c.setLineDash([]);
    for(let d of [-1,1]){
      c.save();c.scale(d,1);
      path('M37 -19L169 -57L177 -18L50 31Z',metal);path('M55 -8L158 -39L161 -26L63 9Z','#0c1519');
      c.restore()
    }
    path('M-35 33L-20 174H20L35 33Z',metal);
    circ(0,0,61,'#090e10');circ(0,0,56,metal);circ(0,0,53,black);circ(0,0,29,'#080e10');circ(0,0,27,'#cfc4aa',1.5);
    path('M-13 12L-3 -12H7Q19 -12 12 0L6 4L12 12H3L-2 2L5 -4L1 -5L-6 12Z','#d6fc65')
  }else{
    const bike=mode==='bicycle';
    c.translate(0,-64);c.rotate(steer*.16);
    for(let d of [-1,1]){
      c.save();c.scale(d,1);
      if(!bike){
        path('M195 -10 L247 -151 L314 -188','#161f21',11);
        path('M196 -11 L250 -146 L309 -182','#a5aa9b',2);
        c.translate(312,-190);c.rotate(-.16);
        box(-77,-40,159,86,33,'#0e171c');box(-69,-34,140,68,29,grad(-35,70,'#72b0c9','#f6dfbd','#5e8380','#323d3e'));
        path('M-24 34 L5 4 L47 34Z','#737d7e');path('M-50 -26L-25 -26L-51 26L-64 8Z','#ffffff41');c.rotate(.16);c.translate(-312,190)
      }
      const bar='M0 60 C120 62 119 -25 239 -23 L352 -19';
      path(bar,'#101416',34);path(bar,metal,26);path(bar,'#77746e',12);
      path('M211 -44 Q267 -99 363 -90','#172226',12);
      path('M211 -45 Q267 -100 363 -91','#a1a7a5',4);
      box(226,-46,138,49,10,'#161c20');
      for(let i=0;i<23;i++)box(232+i*5.5,-43,2,43,1,'#3a4242');
      box(189,-56,46,74,8,black);box(199,-43,24,16,5,d===1?'#e46536':'#797a74');
      if(bike)path('M203 -58 Q8 -122 -47 90','#15191a',5);
      c.restore()
    }
    if(!bike){
      path('M-206 300L-213 -19 Q-197 -154 0 -141 Q194 -149 214 -19 L206 300Z',grad(-141,200,'#fbd093','#e97330','#a43821'));
      box(-161,-114,322,185,72,'#17232b');gauge(0,-26,76,true);for(const d of [-1,1])circ(112*d,-27,8,'#87d9a1')
    }else{
      box(-29,4,58,214,11,black);box(-62,-90,124,159,24,'#0c1416');box(-52,-79,104,121,15,'#cedeae');
      c.fillStyle='#15362c';c.font='bold 40px monospace';c.textAlign='center';c.fillText(String(Math.round(speed)),-1,-15);c.font='bold 14px monospace';c.fillText('KM/H',0,10)
    }
  }
  c.restore()
}
