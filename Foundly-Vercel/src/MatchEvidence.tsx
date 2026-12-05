import {useEffect,useState} from "react";
import {db,check} from "./client";

type Listing={id:string;owner:string;description:string};
function words(text:string) {
  return new Set(text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) || []);
}
export function descriptionSimilarity(a:string,b:string) {
  const left=words(a), right=words(b);
  if (!left.size || !right.size) return null;
  return Math.round(200*[...left].filter(word=>right.has(word)).length/(left.size+right.size));
}
async function photoVectors(item:Listing) {
  const bucket=db!.storage.from("photos"), folder=item.owner+"/"+item.id;
  const files=check(await bucket.list(folder)).filter(f=>f.id && f.name.endsWith(".webp"));
  return Promise.all(files.map(async f=>{
    const img=await createImageBitmap(check(await bucket.download(folder+"/"+f.name)));
    try {
      const canvas=document.createElement("canvas"); canvas.width=16; canvas.height=16;
      const ctx=canvas.getContext("2d")!;
      ctx.drawImage(img,0,0,16,16);
      return ctx.getImageData(0,0,16,16).data;
    } finally {img.close();}
  }));
}
export function MatchEvidence({source,target}:{source:Listing;target:Listing}) {
  const [photo,setPhoto]=useState("Comparing…");
  useEffect(()=>{
    let active=true;
    setPhoto("Comparing…");
    Promise.all([photoVectors(source),photoVectors(target)]).then(([left,right])=>{
      let best=-1;
      for(const a of left) for(const b of right) {
        let squared=0;
        for(let i=0;i<a.length;i++) if(i%4!==3) squared+=(a[i]-b[i])**2;
        best=Math.max(best,1-Math.sqrt(squared/(a.length*0.75))/255);
      }
      if(active)setPhoto(best<0 ? "Photos needed on both reports" : Math.round(best*100)+"%");
    }).catch(()=>{if(active)setPhoto("Photos unavailable");});
    return ()=>{active=false;};
  },[source.id,source.owner,target.id,target.owner]);
  const text=descriptionSimilarity(source.description||"",target.description||"");
  return <dl><dt>Photo similarity</dt><dd>{photo} <small>· Closest pair by colour and layout</small></dd>
    <dt>Description similarity</dt><dd>{text===null?"Description unavailable":text+"%"} <small>· Shared words in the descriptions</small></dd></dl>;
}
