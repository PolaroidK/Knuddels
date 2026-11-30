// Liest nur das tatsächlich verwendete RGB-PNG für geometrische Pixelprüfungen.
const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict');
function readBoard(file){
  const png=fs.readFileSync(file),width=png.readUInt32BE(16),height=png.readUInt32BE(20),parts=[];assert.equal(png[24],8);assert.equal(png[25],2);assert.equal(png[28],0);
  for(let at=8;at<png.length;){const length=png.readUInt32BE(at),type=png.toString('ascii',at+4,at+8);if(type==='IDAT')parts.push(png.subarray(at+8,at+8+length));at+=12+length;}
  const source=zlib.inflateSync(Buffer.concat(parts)),stride=width*3,pixels=Buffer.alloc(stride*height);let at=0;
  function paeth(a,b,c){const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;}
  for(let y=0;y<height;y++){const filter=source[at++];for(let x=0;x<stride;x++){const i=y*stride+x,a=x>=3?pixels[i-3]:0,b=y?pixels[i-stride]:0,c=y&&x>=3?pixels[i-stride-3]:0;const predicted=filter===0?0:filter===1?a:filter===2?b:filter===3?Math.floor((a+b)/2):paeth(a,b,c);pixels[i]=(source[at++]+predicted)&255;}}
  return {width,height,rgb(x,y){const at=(Math.round(y)*width+Math.round(x))*3;return [pixels[at],pixels[at+1],pixels[at+2]];}};
}
module.exports={readBoard};
