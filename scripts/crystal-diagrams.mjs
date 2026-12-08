const diagramMarker=/\bdata-(?:crystal-diagram|outcome-object|economy-art|portability-art|identity-art|together-art|twin-art|moment-source)\b|\bclass="(?:learning-scene|vp-art|vp-attack-art|vp-pbi-art|vp-value-art)"/;

const materialByName={glass:'face',paper:'face',metal:'bevel',edge:'bevel',silver:'bevel',orb:'core'};
const stops={
  face:'<stop offset="0"/><stop offset=".36"/><stop offset="1"/>',
  bevel:'<stop offset="0"/><stop offset="1"/>',
  core:'<stop offset="0"/><stop offset="1"/>',
};

function labelPaint(attributes){
  if(/\bclass="scene-small"/.test(attributes))return '';
  const fill=/\bfill="#([a-f0-9]{3}|[a-f0-9]{6})"/i.exec(attributes)?.[1];
  if(fill){
    const [red,green,blue]=fill.length===3?[...fill].map(channel=>parseInt(channel+channel,16)):fill.match(/../g).map(channel=>parseInt(channel,16));
    if(.2126*red+.7152*green+.0722*blue>160)return '';
  }
  if(/\bfill="(?:white|currentColor)"/.test(attributes))return '';
  return ' data-crystal-label="ink"';
}

// Public presentation only. Keep the live diagram's nodes, routing and labels,
// and give their supporting faces and edges a coordinated optical material.
export function crystallizePublicDiagrams(html){
  return html.replace(/(<svg\b[^>]*>)([\s\S]*?)<\/svg>/g,(whole,tag,content)=>{
    if(!diagramMarker.test(tag))return whole;
    const opening=tag.includes('data-crystal-diagram')?tag:tag.replace('<svg','<svg data-crystal-diagram');
    const diagram=content
      .replace(/(<(?:linearGradient|radialGradient)\b[^>]*\bid="[^"]+-([a-z]+)"[^>]*>)[\s\S]*?(<\/(?:linearGradient|radialGradient)>)/g,(gradient,start,name,end)=>{
        const material=materialByName[name];
        return material?start.replace('>',` data-crystal-material="${material}">`)+stops[material]+end:gradient;
      })
      .replace(/<text(\s[^>]*?)>/g,(_,attrs)=>'<text'+attrs+labelPaint(attrs)+'>')
      .replace(/<(?:rect|path|ellipse)\b[^>]*>/gi,shape=>
        /\bstroke="(?:white|#fff|#ffffff)"/i.test(shape)&&shape.includes('stroke-opacity=')
          ?shape.replace(/\s*\/?>$/,end=>' data-crystal-reflection'+end):shape);
    return opening+diagram+'</svg>';
  });
}
