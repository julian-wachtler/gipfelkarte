import {describe,expect,it} from 'vitest';
import {MAX_PX,fitSize} from '../src/photos.js';

describe('fitSize',()=>{
  it('shrinks the longer side to the limit and keeps the aspect ratio',()=>{
    expect(fitSize(4000,3000)).toEqual([MAX_PX,1200]);
    expect(fitSize(3000,4000)).toEqual([1200,MAX_PX]);
  });
  it('never enlarges small photos',()=>{
    expect(fitSize(800,600)).toEqual([800,600]);
  });
  it('keeps at least one pixel per side',()=>{
    expect(fitSize(10000,2,100)).toEqual([100,1]);
  });
});
