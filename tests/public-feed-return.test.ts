import {expect,it} from 'vitest';import {assetReturnDestination,filmReturnDestination} from '../src/core/asset-return';
it.each(['/feed','/feed/'])('returns to %s with the correct Feed label',path=>{expect(assetReturnDestination({assetReturnPath:path})).toEqual({path,label:'Feed'});});
it('keeps film return context separate from Market, Feed and direct asset entrances',()=>{
 expect(filmReturnDestination({assetReturnPath:'/learn/',assetFilm:'Feed'})).toEqual({path:'/learn/',label:'Film feed'});
 expect(filmReturnDestination({assetReturnPath:'/learn/',assetFilm:'Film'})).toEqual({path:'/learn/',label:'Walkthrough'});
 expect(filmReturnDestination({assetReturnPath:'/guide/films/participant/',assetFilm:'Film'})).toEqual({path:'/guide/films/participant/',label:'Film'});
 for(const path of ['//example.com/','/learn/../','https://example.com/','/a?b/'])expect(filmReturnDestination({assetReturnPath:path,assetFilm:'Feed'})).toBeNull();
 expect(filmReturnDestination({assetReturnPath:'/feed/'})).toBeNull();
 expect(filmReturnDestination({assetReturnPath:'/#market'})).toBeNull();
});
