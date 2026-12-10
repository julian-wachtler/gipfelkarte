/* ---------- Sonne und Schatten im Gelände (ohne DOM, testbar) ----------
   Rechnet in Pixel-Koordinaten eines Höhenrasters: x nach Osten, y nach Süden, mpp Meter pro Pixel.
   ele(x,y) liefert die Geländehöhe in Metern (oder null außerhalb der Daten). */
const R=Math.PI/180,ER=6371000,REF=0.87;                 // Erdradius, Krümmung abzüglich Lichtbrechung (wie panocalc)

/* Richtung zur Sonne: dx/dy im Raster (Süden = +y), x/y/z als Einheitsvektor Ost/Nord/oben */
export function sunVec(az,alt){
  const a=az*R,h=alt*R;
  return{dx:Math.sin(a),dy:-Math.cos(a),tan:Math.tan(h),x:Math.sin(a)*Math.cos(h),y:Math.cos(a)*Math.cos(h),z:Math.sin(h),alt};
}

/* Licht an einem Punkt: 0 = im Schatten (Schlagschatten eines anderen Hangs oder Hang von der Sonne abgewandt),
   sonst der Kosinus des Einfallswinkels (1 = Sonne senkrecht auf den Hang).
   hmax: höchster Punkt im Umkreis – darüber kann der Strahl nichts mehr treffen. */
export function lightAt(ele,x,y,mpp,s,{hmax=4810,maxD=30000}={}){
  if(s.alt<=0)return 0;
  const e0=ele(x,y);if(e0==null)return null;
  const l=ele(x-1,y)??e0,r=ele(x+1,y)??e0,n=ele(x,y-1)??e0,so=ele(x,y+1)??e0;
  const gx=(r-l)/(2*mpp),gy=(n-so)/(2*mpp),k=1/Math.hypot(gx,gy,1);   // Anstieg nach Ost, nach Nord
  const cos=(-gx*s.x-gy*s.y+s.z)*k;
  if(cos<=0)return 0;
  /* Strahl zur Sonne: liegt das Gelände irgendwo darüber, ist der Punkt verdeckt */
  const h0=e0+1;
  for(let d=mpp*1.5;d<maxD;d+=Math.max(mpp,d*0.03)){
    const ray=h0+d*s.tan,drop=d*d/(2*ER)*REF;
    if(ray>hmax-drop)break;                               // höher als alles im Umkreis (wächst danach nur weiter)
    const e=ele(x+s.dx*d/mpp,y+s.dy*d/mpp);
    if(e!=null&&e-drop>ray)return 0;
  }
  return cos;
}

/* Zeiträume mit Sonne aus einer Reihe von Proben [{min, lit}] (gleichmäßiger Abstand step Minuten) */
export function sunSpans(samples,step){
  const out=[];let cur=null;
  for(const{min,lit}of samples){
    if(lit){if(!cur){cur=[min,min+step];out.push(cur)}else cur[1]=min+step}
    else cur=null;
  }
  return out;
}

/* Deckkraft der Schattenfarbe (0–255) aus dem Licht: Schatten voll, flach beschienene Hänge leicht abgedunkelt */
export const SHADE_A=150;
export const shadeAlpha=v=>v==null?0:v<=0?SHADE_A:Math.round(SHADE_A*0.6*Math.max(0,1-v/0.3));
