// ペットホテルの全国のページ（/pet-hotel/）：2026-12-11 時点で見えていた165施設は、あとの取り込みやカードの形の変更で減らさない（増えるのは自由）。
// 理由：カードの重さの見積もりを超えると tools/cardpolicy.py の県ごとの件数の絞り込みが動き、tools/faccard.py の _HOTEL_NATIONAL_KEEP で固定した施設まで落ちて、市の行が見出しだけの空になった（#1280）。
// 一致を求めるのではなく「入っていること」だけを見るので、あとの取り込みで施設が増えても、基準の見直しは要らない。
// 2026-12-17：PHkda18d7（ホテルビワドッグ）は飼い主と一緒に泊まる宿で、公式サイトに「お預かりは行っておりません」とあるため掲載から外し、ここからも外した。
// 2026-12-20：PH-HT207（PAW TSURUOKA・公式サイトがなく商店街のページだけ）も同じく外した。
// 2026-12-20：PHcac0a3a（RamuKan・訪問のシッターだけでそれも休業）と PHc5115f0（Le Lien・一時休業）は公式サイトの内容で掲載から外し、ここからも外した。
// 2026-12-20：PHc77c7a4・PHc012bc5（公式サイトは訪問のペットシッターだけで、店で預かるホテルがない）は掲載から外し、ここからも外した。
// 2026-12-20：PHc607846（ペットシッター リトル・サマー）は公式サイトは訪問のペットシッターだけで、預かりのホテルがない（2026-12-20）ので掲載から外し、ここからも外した。
const fs=require('node:fs'),assert=require('node:assert/strict');
const BASE=["PH-HT002", "PH-HT068", "PH-HT082", "PH-HT179", "PH-HT182", "PH-HT189", "PH-HT196", "PH-HT200", "PH-HT201", "PH-HT202", "PH-HT203", "PH-HT204", "PH-HT205", "PH-HT206", "PH-HT212", "PH-HT215", "PH-HT224", "PH-HT226", "PH-HT228", "PH-HT230", "PH-HT231", "PH-HT232", "PH-HT238", "PH-HT239", "PH-HT240", "PH-HT242", "PH-HT246", "PH-HT248", "PH-HT253", "PH-HT254", "PH-HT255", "PH-HT257", "PH-HT264", "PH-HT268", "PH-HT271", "PH-HT314", "PH-HT315", "PH-HT316", "PH-HT317", "PH-HT318", "PH-HT319", "PH-SK057", "PH-ST0457", "PH-ST1153", "PH064", "PH079", "PH093", "PH095", "PH096", "PH098", "PH106", "PH107", "PH110", "PH111", "PH114", "PH115", "PH128", "PH129", "PH132", "PH134", "PH135", "PH136", "PH137", "PH138", "PH140", "PH141", "PH150", "PH153", "PH154", "PH155", "PH156", "PH157", "PH158", "PH159", "PH160", "PHC069", "PHC149", "PHC212", "PHc132d21", "PHc16e0b4", "PHc18c90b", "PHc1c1433", "PHc2087b8", "PHc210829", "PHc23339e", "PHc2d11c9", "PHc2d1ab7", "PHc38431b", "PHc3a4540", "PHc3bd14e", "PHc43c60b", "PHc4ff5d7", "PHc651809", "PHc6ca595", "PHc6fbec1", "PHc75111e", "PHc86a576", "PHc8cf917", "PHc8fcb1a", "PHc942d38", "PHc956026", "PHc98048a", "PHc9d1b6b", "PHc9ffa80", "PHcab2f56", "PHcab5281", "PHcaf5f12", "PHcc2cedd", "PHcc9494f", "PHcd10359", "PHcd2834e", "PHcd2c49d", "PHcd2d0e0", "PHcd43d48", "PHcd445a8", "PHcd508b7", "PHcd57c04", "PHcdb891e", "PHce28b0e", "PHcecbe3e", "PHced4dc8", "PHcef2933", "PHcf630b4", "PHcfa9126", "PHcfe6b21", "PHcff2497", "PHk0a1d76", "PHk27c333", "PHk4bf5ba", "PHk573959", "PHk63dbd3", "PHk75001f", "PHk7df2ef", "PHk88a04f", "PHk8c2d1f", "PHk9e4c92", "PHka14084", "PHkb42f51", "PHkc09d73", "PHkc8f8b5", "PHkf73a2d", "PHkf8380f", "PHkf9d9f9", "PHnk015", "PHnk021", "PHnk063", "PHnk070", "PHnk075", "PHnk082", "PHnk096", "PHnk121", "PHnk128", "PHt04f3ecb", "PHt0f527d6", "PHt475672a", "PHt522556c", "PHt836209c", "PHtda461fb"];
const h=fs.readFileSync('pet-hotel/index.html','utf8');
const have=new Set([...h.matchAll(/data-fid="([A-Za-z0-9-]+)"/g)].map(m=>m[1]));
const missing=BASE.filter(i=>!have.has(i));
assert.deepEqual(missing,[],'全国のページから消えた施設：'+missing.join(','));
// 県の箱の中の市の行：見出し（○件）だけで中身のカードがない空の行は出さない（#1280）
const empty=[...h.matchAll(/<h3 class="fr-h">([^<]*<small>(\d+)件<\/small>)<\/h3><div class="fr-s"><\/div>/g)].map(m=>m[1]);
assert.deepEqual(empty,[],'見出しだけの空の行：'+empty.join(','));
console.log('pet-hotel national baseline preserved:',BASE.length,'of',have.size);
