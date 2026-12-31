// Local, intentionally defective demo. No production app or customer data is involved.
export class ParcelFixture {
 constructor(){this.count=0;this.clicks=0}
 reset(){this.count=0;this.clicks=0}
 markDelivered(){this.clicks++;this.count+=2} // deliberate double increment in the toy app
}
function round(ctx,x,y,w,h,r,fill,stroke){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.stroke()}}
export function drawFixture(canvas,fixture,annotation=''){
 const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
 c.fillStyle='#eef2ee';c.fillRect(0,0,w,h); c.fillStyle='#25362e';c.fillRect(0,0,w,45);
 c.font='bold 16px system-ui';c.fillStyle='#d1fca0';c.fillText('▣  Parcelboard',18,29);
 c.font='10px system-ui';c.fillStyle='#d5e4d5';c.fillText('LOCAL QA SANDBOX',w-128,28);
 c.font='bold 19px system-ui';c.fillStyle='#243529';c.fillText('Delivery overview',20,79);c.font='11px system-ui';c.fillStyle='#59665b';c.fillText('Mark one parcel delivered. The delivery count should increase by one.',20,98);
 round(c,20,115,w-40,99,12,'#fff','#cbd5cb');c.fillStyle='#69776b';c.font='bold 10px system-ui';c.fillText('DELIVERED',36,137);
 c.fillStyle=fixture.count>fixture.clicks?'#c44635':'#2c422d';c.font='bold 43px system-ui';c.fillText(String(fixture.count),35,183);c.font='13px system-ui';c.fillStyle='#647267';c.fillText('total',77,183);
 c.font='11px system-ui';c.fillStyle='#788477';c.fillText('Clicks: '+fixture.clicks,36,201);
 round(c,w-205,145,163,44,9,'#d6f5ab');c.font='bold 13px system-ui';c.fillStyle='#233524';c.fillText('Mark delivered',w-191,171);
 round(c,20,227,w-40,61,8,'#fff','#cbd5cb');c.fillStyle='#304135';c.font='bold 12px system-ui';c.fillText('Parcel #A-104',35,249);c.fillStyle='#727e73';c.font='11px system-ui';c.fillText(fixture.clicks?'Marked delivered':'Awaiting delivery',35,269);
 if(fixture.count>fixture.clicks){round(c,w-235,239,190,32,6,'#ffe4d8');c.fillStyle='#a63c2e';c.font='bold 11px system-ui';c.fillText('Count mismatch: +2 on 1 click',w-223,259)}
 c.fillStyle='#27352b';c.fillRect(0,305,w,55);c.font='bold 11px system-ui';c.fillStyle='#c4ef95';c.fillText('QA OBSERVATION',18,325);c.font='12px system-ui';c.fillStyle='#f1f7ec';c.fillText(annotation||'Click “Mark delivered” once to reproduce the issue.',18,344);
}
