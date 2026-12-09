/* ---------- Quiz-Logik (ohne DOM, testbar) ---------- */
export const TRIES=3;
export const GRADES=['green','yellow','orange'];          // richtig im 1., 2., 3. Versuch; sonst 'red'

/* Note nach Fehlversuchen: 0 → grün, 1 → gelb, 2 → orange, aufgelöst → rot */
export const grade=(wrong,solved)=>solved&&wrong<TRIES?GRADES[wrong]:'red';

/* Schreibweise vereinheitlichen: Groß/klein, Leerzeichen, Bindestriche, ß */
export const norm=s=>String(s||'').toLowerCase().replace(/ß/g,'ss').replace(/[-‐–]/g,' ').replace(/\s+/g,' ').trim();

/* Damerau-Levenshtein-Abstand (Vertauschen zweier Nachbarbuchstaben zählt als ein Fehler) */
export function dist(a,b){
  const m=a.length,n=b.length,d=Array.from({length:m+1},(_,i)=>[i,...Array(n).fill(0)]);
  for(let j=1;j<=n;j++)d[0][j]=j;
  for(let i=1;i<=m;i++)for(let j=1;j<=n;j++){
    const c=a[i-1]===b[j-1]?0:1;
    d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+c);
    if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1);
  }
  return d[m][n];
}
/* Eingabe passt zu einem der Namen, höchstens ein Schreibfehler */
export const matches=(input,names)=>{const x=norm(input);return!!x&&names.some(n=>dist(x,norm(n))<=1)};

/* gemischte Reihenfolge (rand für Tests austauschbar) */
export function shuffle(list,rand=Math.random){
  const a=[...list];for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a;
}
