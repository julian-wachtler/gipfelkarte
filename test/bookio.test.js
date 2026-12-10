import {describe,expect,it} from 'vitest';
import {FORMAT,dataUrlToBlob,packBook,unpackBook} from '../src/bookio.js';

const JPG='data:image/jpeg;base64,/9j/4AAQ';
describe('gipfelbuch file',()=>{
  it('round-trips entries and photos',()=>{
    const c={a:{date:'2026-07-01'},w:{name:'Huascarán',lat:-9.1,lon:-77.6,ele:6768,land:'Peru'}};
    const f=JSON.parse(JSON.stringify(packBook(c,{a:JPG})));
    expect(f.format).toBe(FORMAT);
    expect(unpackBook(f)).toEqual({climbed:c,photos:{a:JPG}});
  });
  it('still reads old files without photos',()=>{
    expect(unpackBook({a:{date:'1970-08-01'},b:{}})).toEqual({climbed:{a:{date:'1970-08-01'},b:{}},photos:{}});
  });
  it('drops anything that is not an entry or an image',()=>{
    const r=unpackBook({format:FORMAT,climbed:{a:{},x:5,y:null},photos:{a:JPG,b:'javascript:alert(1)',c:'data:text/html;base64,PGI+',d:7}});
    expect(r).toEqual({climbed:{a:{}},photos:{a:JPG}});
  });
  it('rejects files that are no gipfelbuch',()=>{
    for(const v of [null,[],'x',{format:FORMAT,climbed:[]}])expect(()=>unpackBook(v)).toThrow();
  });
});
describe('dataUrlToBlob',()=>{
  it('decodes the bytes and type',async()=>{
    const b=dataUrlToBlob('data:image/png;base64,AAEC/w==');
    expect(b.type).toBe('image/png');
    expect([...new Uint8Array(await b.arrayBuffer())]).toEqual([0,1,2,255]);
  });
});
