import {withAppAppearance} from './app-appearance.mjs';
import {filmFeedScript} from './film-originals.mjs';
import {guideContent,guideStyles,guideFilmEntries} from './user-guide-page.mjs';
import {learnArticle} from './learn-template.mjs';
import {escapeMetadata} from './public-page-metadata.mjs';
import {governanceGuide} from '../src/content/governance-guide.mjs';

export function userGuidePageDevPlugin(){
  return {
    name:'bankeiz-user-guide-public-page',
    configureServer(server){
      server.middlewares.use(async(req,res,next)=>{
        const path=(req.url??'').split('?')[0].replace(/\/$/,'');
        if(['/creators','/circle','/creator-circle'].includes(path)){
          try{
            const {creatorPage}=await import('./film-routes.mjs');
            const {head,content}=await creatorPage();
            const css=await (await import('node:fs/promises')).readFile('src/styles/site-footer-appearance.css','utf8');
            res.setHeader('Content-Type','text/html; charset=utf-8');
            res.end(withAppAppearance('<!doctype html><html><head>'+head+'<style>'+css+'</style><script type="module" src="/learn/film-feed.js"></script><script type="module" src="/creator-circle/circle.js"></script></head><body data-bank-surface="learn" style="margin:0">'+content+'</body></html>'));
          }catch(error){next(error);}
          return;
        }
        if(path==='/learn/film-feed.js'){
          try{res.setHeader('Content-Type','text/javascript; charset=utf-8');res.end(await filmFeedScript(guideFilmEntries));}
          catch(error){next(error);}
          return;
        }
        if(path!=='/guide' && path!=='/learn/governance')return next();
        try{
          const governance=path==='/learn/governance';
          const content=governance?learnArticle(governanceGuide,[],escapeMetadata):guideContent();
          const styles=governance?'<link rel="stylesheet" href="/learn/governance-guide.css">':`<link rel="stylesheet" href="/learn/films.css"><link rel="stylesheet" href="/learn/film-origin.css"><style data-public-page-style="guide">${guideStyles}</style>`;
          const html=`<!doctype html><html lang="en" class="learn-surface"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${governance?'Governance':'User guide'} | Bankeiz</title><link rel="stylesheet" href="/learn/learn.css"><link rel="stylesheet" href="/src/styles/site-footer.css">${styles}<script src="/learn/learn.js" defer></script></head><body data-bank-surface="learn"><div id="public-learn-root">${content}</div></body></html>`;
          res.statusCode=200;
          res.setHeader('content-type','text/html; charset=utf-8');
          res.end(await server.transformIndexHtml(path+'/',html));
        }catch(error){next(error);}
      });
    },
  };
}
