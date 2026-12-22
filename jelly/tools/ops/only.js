// 只跑 test 檔裡指定的段落：把其他 // N) 區塊換成空的
const fs=require('fs');const [src,out,...keep]=process.argv.slice(2);let s=fs.readFileSync(src,'utf8');
const parts=s.split(/\n(?=  \/\/ \d+\) )/);const head=parts.shift();
const tailIdx=parts[parts.length-1].indexOf('\n  await b.close();');const last=parts[parts.length-1];parts[parts.length-1]=last.slice(0,tailIdx);const tail=last.slice(tailIdx);
s=head+'\n'+parts.filter(p=>keep.includes(p.match(/^  \/\/ (\d+)\)/)[1])).join('\n')+tail;
fs.writeFileSync(out,s);
