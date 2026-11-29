// しつけ初回比較の一覧（dog-trainer/first-lesson-data.js）は容量を守るため、キー名を1回だけ・同じ文を表にして小さく書いてある。
// ブラウザで戻した一覧が tools/trainer_compare.json と1件も欠けずに同じことを守る（件数・キー・値・並び）。
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('packed first-lesson-data.js decodes to exactly trainer_compare.json', ()=>{
  const src=fs.readFileSync('dog-trainer/first-lesson-data.js','utf8'), win={}; vm.runInNewContext(src,{window:win});
  const want=JSON.parse(fs.readFileSync('tools/trainer_compare.json','utf8')), got=win.trainerFirstLessonMenus;
  assert.ok(Array.isArray(got)&&got.length===want.length&&want.length>=30,'row count '+(got&&got.length)+' vs '+want.length);
  want.forEach((w,i)=>assert.deepStrictEqual(JSON.parse(JSON.stringify(got[i])),w,'row '+i+' ('+w.id+') differs'));
  assert.ok(Buffer.byteLength(src)<=24576,'first-lesson-data.js is '+Buffer.byteLength(src)+' bytes (limit 24576)');
});
