# [B] SEO：犬・猫の暮らしの記事 第28弾（2026-12-06）。
# 犬の記事はあるのに猫の記事がなかったものの猫版：「猫 熱」「猫 水 たくさん飲む」「猫 食べてはいけないもの」「猫 けいれん」「猫 ひも 飲み込んだ」。
# 説明は MSD Veterinary Manual・コーネル大学・Today's Veterinary Practice・学術書（Consultations in Feline Internal Medicine）にあることだけ。
from guides_topics2 import L_HOSP, L_NIGHT, L_CATH

L_DFEVER = ("犬の体温と熱（平熱・熱の目安）", "/guide/dog-fever/")
L_DDRINK = ("犬が水をよく飲む・おしっこが多い", "/guide/dog-drinking-water/")
L_DTOXIC = ("犬が食べてはいけないもの", "/guide/dog-toxic-foods/")
L_DSEIZE = ("犬のけいれん・てんかん", "/guide/dog-seizure/")
L_DSWALLOW = ("犬の誤飲・誤食", "/guide/dog-swallowed/")
L_DONION = ("犬が玉ねぎ・ねぎを食べたら", "/guide/dog-onion/")

L_CFEVER = ("猫の熱（平熱と熱の目安）", "/guide/cat-fever/")
L_CDRINK = ("猫が水をたくさん飲む", "/guide/cat-drinking-water/")
L_CTOXIC = ("猫が食べてはいけないもの", "/guide/cat-toxic-foods/")
L_CSEIZE = ("猫のけいれん・発作", "/guide/cat-seizure/")
L_CSWALLOW = ("猫がひも・糸を飲みこんだら", "/guide/cat-swallowed/")

L_CDEHY = ("猫の脱水", "/guide/cat-dehydration/")
L_CKD = ("猫の慢性腎臓病", "/guide/cat-kidney-disease/")
L_CDM = ("猫の糖尿病", "/guide/cat-diabetes/")
L_THY = ("猫の甲状腺機能亢進症", "/guide/cat-hyperthyroid/")
L_LILY = ("猫とユリ", "/guide/cat-lily/")
L_CVOMIT = ("猫が吐く", "/guide/cat-vomiting/")
L_CNOTEAT = ("猫がごはんを食べない", "/guide/cat-not-eating/")
L_HAIR = ("猫の毛玉（毛球症）", "/guide/cat-hairball/")
L_CHEAT = ("猫の熱中症", "/guide/cat-heatstroke/")
L_CCOLD = ("猫の風邪", "/guide/cat-cold/")
L_CFOOD = ("猫のごはんの基本", "/guide/cat-food-basics/")
L_CINDOOR = ("猫の室内飼い", "/guide/cat-indoor/")
L_CHTN = ("猫の高血圧", "/guide/cat-hypertension/")

SRC_MSD_TEMP = ("MSD Veterinary Manual「Normal Rectal Temperature Ranges」", "https://www.msdvetmanual.com/special-subjects/reference-guides/normal-rectal-temperature-ranges")
SRC_MSD_CFUO = ("MSD Veterinary Manual「Fever of Unknown Origin in Cats」", "https://www.msdvetmanual.com/cat-owners/metabolic-disorders-of-cats/fever-of-unknown-origin-in-cats")
SRC_MSD_OTC = ("MSD Veterinary Manual「Poisoning from Human Over-the-Counter Drugs」", "https://www.msdvetmanual.com/special-pet-topics/poisoning/poisoning-from-human-over-the-counter-drugs")
SRC_TVP_PUPD = ("Today's Veterinary Practice「Companion Animal Polyuria and Polydipsia」（2023年）", "https://todaysveterinarypractice.com/internal-medicine/companion-animal-polyuria-and-polydipsia/")
SRC_CORNELL_HYDRATION = ("Cornell Feline Health Center「Hydration」", "https://www.vet.cornell.edu/departments-centers-and-institutes/cornell-feline-health-center/health-information/feline-health-topics/hydration")
SRC_MSD_ALLIUM = ("MSD Veterinary Manual「Garlic and Onion (Allium spp) Toxicosis in Animals」", "https://www.msdvetmanual.com/toxicology/food-hazards/allium-spp-toxicosis-in-animals")
SRC_CORNELL_POISONS = ("Cornell Feline Health Center「Poisons」", "https://www.vet.cornell.edu/departments-centers-and-institutes/cornell-feline-health-center/health-information/feline-health-topics/poisons")
SRC_MSD_FOOD = ("MSD Veterinary Manual「Food Hazards」", "https://www.msdvetmanual.com/special-pet-topics/poisoning/food-hazards")
SRC_MERCK_EPI = ("Merck Veterinary Manual「Epilepsy in Small Animals」", "https://www.merckvetmanual.com/nervous-system/epilepsy-in-small-animals/epilepsy-in-small-animals")
SRC_KLINE = ("Kline KL「Seizure Disorders and Treatment Options」（Consultations in Feline Internal Medicine、2009年）", "https://pmc.ncbi.nlm.nih.gov/articles/PMC7149571/")
SRC_MSD_GIOBS = ("MSD Veterinary Manual「Gastrointestinal Obstruction in Small Animals」", "https://www.msdvetmanual.com/digestive-system/diseases-of-the-stomach-and-intestines-in-small-animals/gastrointestinal-obstruction-in-small-animals")

TOPIC_GUIDES28 = [

dict(slug="cat-fever",
 title="猫の熱：平熱は38.1〜39.2℃、39.5℃をこえたら熱。人の解熱剤は飲ませない",
 seo_title="猫の熱｜平熱38.1〜39.2℃、何度から熱か・原因・人の薬が危ない理由",
 desc="猫の平熱はおしりで測って38.1〜39.2℃。39.5〜41.1℃は熱で、猫では感染がいちばん多い原因です。41.1℃をこえるのは熱中症やけいれんなどで、熱とは別の危ない状態。人の解熱剤は猫にとても危ないので飲ませず、動物病院へ。",
 lede="猫の体が熱い気がする。何度から熱なのか、家でできることはあるのか。猫の平熱と熱の目安、病院でする検査を、MSD獣医マニュアルからまとめました。",
 published="2026-12-06", modified="2026-12-06", category="care", checked="2026年12月6日",
 sections=[
  ("結論：39.5℃をこえたら熱。41.1℃をこえたら急いで病院", [
   ("bars", {"title": "猫の体温の目安（おしりで測る）", "rows": [("平熱", 39.2, "38.1〜39.2℃"), ("熱", 41.1, "39.5〜41.1℃"), ("熱中症・けいれんなど", 42, "41.1℃より上")], "hi": {2}, "max": 42, "note": "出どころ：MSD獣医マニュアル"}),
   ("ul", ["平熱はおしりで測って38.1〜39.2℃（MSD獣医マニュアル）",
           "39.5〜41.1℃は、体が熱を上げている状態（熱）",
           "41.1℃をこえるのは、熱中症・けいれん・麻酔のあとの高体温などで、熱とは別の危ない状態（同）"]),
   ("links", [L_NIGHT, L_CATH]),
  ]),
  ("猫の熱でよくある原因", [
   ("checks", [("shield", "感染", "猫ではいちばん多い原因（MSD獣医マニュアル）"),
               ("eye", "ほかの病気", "炎症・免疫の病気・がんなども熱の原因になる"),
               ("heart", "熱で起こること", "食欲がなくなる・元気がなくなる・脱水になる")]),
   ("links", [L_CCOLD, L_CDEHY, L_CNOTEAT]),
  ]),
  ("病院でする検査", [
   ("flow", [("血液検査", "血球の数などを調べる"),
             ("ウイルスの検査", "猫白血病ウイルス・猫免疫不全ウイルス"),
             ("尿の検査", "尿検査と尿の培養"),
             ("レントゲン", "胸とおなか。必要なら超音波・CT・MRIなど")]),
   "出どころ：MSD獣医マニュアル。原因が見つからないときは、検査を重ねていきます。",
  ]),
  ("家でしないこと", [
   ("checks", [("cross", "人の解熱剤を飲ませない", "猫はアセトアミノフェンにとても弱い。人の市販薬は獣医師に聞かずに使わない（MSD獣医マニュアル）"),
               ("cross", "水につけて冷やさない", "体が熱を上げているときに水で冷やすと、体の調整にさからう（同）"),
               ("doc", "メモして相談", "測った体温と時刻、食欲・元気・水を飲む量を病院に伝える")]),
   ("links", [L_CHEAT, L_DFEVER]),
  ]),
 ],
 faq=[
  ("猫の平熱は何度ですか？", "おしりで測って38.1〜39.2℃です（MSD獣医マニュアル）。"),
  ("何度から熱ですか？", "39.5〜41.1℃が熱です。41.1℃をこえるのは熱中症などで、急いで病院へ（MSD獣医マニュアル）。"),
  ("人の解熱剤を少しなら飲ませてもいいですか？", "いけません。猫はアセトアミノフェンにとても弱く、人の市販薬は獣医師に聞かずに使わないでください（MSD獣医マニュアル）。"),
  ("熱の原因で多いのは？", "猫では感染がいちばん多い原因です（MSD獣医マニュアル）。"),
 ],
 sources=[SRC_MSD_TEMP, SRC_MSD_CFUO, SRC_MSD_OTC],
 related=[L_DFEVER, L_CCOLD, L_CHEAT, L_NIGHT],
),

dict(slug="cat-drinking-water",
 title="猫が水をたくさん飲む：体重1kgあたり1日100mLをこえたら多い。腎臓・糖尿病・甲状腺を調べる",
 seo_title="猫が水をたくさん飲む｜1日の目安量と「多すぎ」の基準、考えられる病気",
 desc="猫が1日に飲む水は、体重2.3kgあたり120mLが目安です。体重1kgあたり1日100mLをこえると「飲みすぎ」とされ、猫では慢性腎臓病・糖尿病・甲状腺機能亢進症がよくある原因。1日に飲んだ量を測って、尿の検査と血液検査を受けましょう。",
 lede="最近、猫がよく水を飲む。おしっこも多い気がする。どこからが「飲みすぎ」で、何の病気が考えられるのか。目安の量と病院で調べることを、コーネル大学と獣医学の専門誌からまとめました。",
 published="2026-12-06", modified="2026-12-06", category="care", checked="2026年12月6日",
 sections=[
  ("結論：体重1kgあたり1日100mLをこえたら飲みすぎ", [
   ("table", [["体重", "ふだんの目安（1日）", "飲みすぎ（1日）"],
              ["2.3kg", "120mL", "230mLより多い"],
              ["4.6kg", "240mL", "460mLより多い"],
              ["6.9kg", "360mL", "690mLより多い"]]),
   "ふだんの目安は体重2.3kgあたり1日120mL（コーネル大学）。体重1kgあたり1日100mLをこえると「多飲」、尿が1kgあたり1日50mLをこえると「多尿」とされます（Today's Veterinary Practice）。",
   ("links", [L_CATH, L_HOSP]),
  ]),
  ("猫でよくある原因", [
   ("checks", [("heart", "慢性腎臓病", "年をとった猫に多い"),
               ("star", "糖尿病", "尿に糖が出て、水をよく飲む"),
               ("eye", "甲状腺機能亢進症", "よく食べるのにやせる")]),
   "この3つが、猫で水をよく飲む原因としていちばん多いものです（Today's Veterinary Practice）。",
   ("links", [L_CKD, L_CDM, L_THY]),
  ]),
  ("家でできること：1日の量を測る", [
   ("flow", [("量を決めて入れる", "計量カップで水を入れ、24時間後に残りを測る"),
             ("器はぜんぶ", "家にある水の器をすべて数える"),
             ("ごはんも書く", "ウェットフードは水分が多いので、ごはんの種類も書いておく"),
             ("病院へ", "測った量と尿の回数・量を伝える")]),
  ]),
  ("病院で調べること", [
   ("ul", ["尿の検査：尿の濃さ・糖・たんぱく・細菌（Today's Veterinary Practice）",
           "血液検査：腎臓の値・血糖・甲状腺のホルモン（同）",
           "必要なら尿の培養・超音波など"]),
   ("tip", "水を減らして様子を見るのはやめましょう。病気で水が要るときに減らすと、脱水になります。"),
   ("links", [L_CDEHY, L_DDRINK]),
  ]),
 ],
 faq=[
  ("猫は1日にどれだけ水を飲みますか？", "体重2.3kgあたり1日120mLが目安です（コーネル大学）。"),
  ("何mLから飲みすぎですか？", "体重1kgあたり1日100mLをこえると飲みすぎとされます。4.6kgの猫なら1日460mLより多いと飲みすぎです（Today's Veterinary Practice）。"),
  ("考えられる病気は？", "猫では慢性腎臓病・糖尿病・甲状腺機能亢進症がよくある原因です（Today's Veterinary Practice）。"),
  ("水を減らしたほうがいいですか？", "減らさず、病院で原因を調べてもらいましょう。"),
 ],
 sources=[SRC_CORNELL_HYDRATION, SRC_TVP_PUPD],
 related=[L_CKD, L_CDM, L_THY, L_DDRINK],
),

dict(slug="cat-toxic-foods",
 title="猫が食べてはいけないもの：玉ねぎ・にんにく・ユリ・チョコレート・ぶどう",
 seo_title="猫が食べてはいけないもの｜玉ねぎ・にんにく・ユリ・チョコ・ぶどう、量と症状",
 desc="猫は玉ねぎにいちばん弱い動物で、加熱した玉ねぎ小さじ1杯に満たない量でも症状が出た例があります。にんにくは玉ねぎの3〜5倍の毒性で、症状は3〜5日後に。ユリはほんの少しで腎不全に。食べたら家で吐かせず、動物病院に電話を。",
 lede="猫が人の食べ物や花をかじってしまった。どれが危なくて、どれだけの量で症状が出るのか。猫に危ない食べ物と植物を、MSD獣医マニュアルとコーネル大学からまとめました。",
 published="2026-12-06", modified="2026-12-06", category="care", checked="2026年12月6日",
 sections=[
  ("結論：玉ねぎ・にんにく・ユリは少しでも危ない", [
   ("table", [["食べ物・植物", "危ない量・時間", "おもに起こること"],
              ["玉ねぎ（加熱も）", "加熱した玉ねぎ小さじ1杯に満たない量・生で体重1kgあたり5g", "赤血球がこわれる（貧血）"],
              ["にんにく", "玉ねぎの3〜5倍の毒性", "同じく貧血"],
              ["ユリ", "ほんの少し", "腎不全"],
              ["チョコレート（とくに製菓用）", "量は書かれていない", "不整脈・ふるえ・けいれん"],
              ["ぶどう・レーズン", "猫で腎不全の報告が1例", "腎臓の障害"]]),
   "出どころ：MSD獣医マニュアル・コーネル大学。",
   ("links", [L_NIGHT, L_LILY]),
  ]),
  ("玉ねぎ・にんにくは猫がいちばん弱い", [
   ("stats", [("5g/kg", "猫で症状が出た生の玉ねぎの量"), ("15〜30g/kg", "犬で症状が出た生の玉ねぎの量"), ("3〜5日", "赤血球がこわれるまで")]),
   ("ul", ["猫は玉ねぎ・にんにくの中毒にいちばんかかりやすい動物で、次が犬（MSD獣医マニュアル）",
           "生・加熱・乾燥・顆粒のどれでも中毒になる。粉末・乾燥フレーク・オニオンスープの素がとくに多い（同）",
           "24時間ほどで血液に変化が出て、3〜5日後に赤血球がこわれる。症状は数日たってから（同）",
           "症状：元気がない・食べない・息が速い・ふらつく・歯ぐきや白目が黄色い・赤茶色の尿"]),
   ("links", [L_DONION]),
  ]),
  ("ほかに危ないもの", [
   ("checks", [("cross", "キシリトール入りのガム", "猫にも危ないものとして挙げられている（コーネル大学）"),
               ("cross", "アボカド", "コーネル大学は猫に危ないものに挙げている"),
               ("eye", "チューリップ・ジギタリス・フィロデンドロン", "猫に毒になる植物（同）"),
               ("star", "ポインセチア", "葉1枚で具合が悪くなり、多く食べると命にかかわる（同）")]),
   ("links", [L_DTOXIC, L_CINDOOR]),
  ]),
  ("食べてしまったら", [
   ("flow", [("メモ", "何を・どれだけ・いつ食べたか。袋や花の残りを取っておく"),
             ("電話", "かかりつけか、夜なら夜間の病院に電話する"),
             ("吐かせない", "専門家に言われないかぎり、家で吐かせない（コーネル大学）")]),
   "よだれ・ふらつき・息が荒い・下痢・けいれん・急に吐くのは中毒のしるしです（コーネル大学）。",
   ("links", [L_CSWALLOW, L_CVOMIT]),
  ]),
 ],
 faq=[
  ("猫に玉ねぎは少しでもだめですか？", "だめです。猫は玉ねぎにいちばん弱く、加熱した玉ねぎ小さじ1杯に満たない量でも症状が出た例があります（MSD獣医マニュアル）。"),
  ("症状はいつ出ますか？", "玉ねぎ・にんにくは数日たってから。赤血球がこわれるのは3〜5日後です（MSD獣医マニュアル）。"),
  ("ユリは少しでも危ないですか？", "ほんの少しで腎不全を起こすことがあります（コーネル大学）。"),
  ("家で吐かせてもいいですか？", "専門家に言われないかぎり、吐かせないでください（コーネル大学）。"),
 ],
 sources=[SRC_MSD_ALLIUM, SRC_CORNELL_POISONS, SRC_MSD_FOOD],
 related=[L_LILY, L_DTOXIC, L_CSWALLOW, L_NIGHT],
),

dict(slug="cat-seizure",
 title="猫のけいれん・発作：猫の2%に起こる。動画をとって、続くときは夜でも病院へ",
 seo_title="猫のけいれん・発作｜原因・年齢ごとのちがい、薬を始める目安と家でできること",
 desc="猫の発作は2%ほどに起こると報告されています。猫では脳の病気など原因のある発作が、原因不明のてんかんより多く、3分の1までの猫が重積や群発（24〜48時間に何度も）に進みます。発作の動画と記録をとり、続く・くり返すときは夜でも病院へ。",
 lede="猫が急に倒れてけいれんした。何が原因で、どうすればいいのか。猫の発作の原因と、薬を始める目安、家でできる記録のしかたを、獣医学の手引きと専門書からまとめました。",
 published="2026-12-06", modified="2026-12-06", category="care", checked="2026年12月6日",
 sections=[
  ("結論：止まらない・続けて起きるときは夜でも病院へ", [
   ("stats", [("2%", "猫で報告されている発作の割合"), ("3分の1", "重積・群発に進む猫（最大）"), ("24〜48時間", "この間に何度も起きる＝群発")]),
   ("ul", ["発作が止まらずに続く（てんかん重積）・24〜48時間に何度も起きる（群発）ときは、夜でも病院へ（Merck獣医マニュアル）",
           "3分の1までの猫が、重積や群発に進む（Kline、2009年）"]),
   ("links", [L_NIGHT, L_CATH]),
  ]),
  ("猫の発作の原因", [
   ("table", [["年齢", "よくある原因"],
              ["4歳より下", "生まれつき・炎症・感染・中毒・代謝の病気"],
              ["5歳より上", "血管・腫瘍・感染や炎症"],
              ["7〜10歳", "リンパ腫"],
              ["8歳より上", "髄膜腫（オスに多い）"]]),
   ("ul", ["猫では、脳の病気など原因のある発作が、原因不明のてんかんより多い（Kline、2009年）",
           "体の外の原因（中毒・代謝の病気など）で起こる発作もある。6歳より上では甲状腺機能亢進症も（同）"]),
   ("links", [L_THY, L_CTOXIC]),
  ]),
  ("薬を始める目安", [
   ("checks", [("doc", "6か月に2回より多い", "発作がくり返すとき（Merck獣医マニュアル）"),
               ("moon", "群発・重積", "1回でも起きたら"),
               ("chat", "獣医師と話して", "薬のよい点・副作用・検査の回数を話し合ってから")]),
   ("ul", ["猫ではフェノバルビタールが最初の薬としてすすめられ、血液の濃さが落ち着くまで2〜3週間かかる（Merck獣医マニュアル）",
           "臭化カリウムは、猫では呼吸の副作用があるのですすめられない（同）",
           "6〜12か月発作がなければ、薬をやめることを考えることもある（Kline、2009年）"]),
  ]),
  ("家でできる記録", [
   ("flow", [("時刻と長さ", "始まった時刻と、終わった時刻"),
             ("動画", "発作のようすを動画にとる（Kline、2009年）"),
             ("日記", "発作の日と薬を飲ませた記録をつける（同）"),
             ("受診", "動画と日記を見せて相談する")]),
   ("links", [L_DSEIZE]),
  ]),
 ],
 faq=[
  ("猫のてんかんとは？", "24時間以上あけて、原因のない発作が2回以上起きることです（Merck獣医マニュアル）。"),
  ("猫の発作はめずらしいですか？", "猫の2%ほどに起こると報告されています（Merck獣医マニュアル）。"),
  ("いつ薬を始めますか？", "6か月に2回より多い発作、群発、重積のときが目安です。獣医師と話し合って決めます（Merck獣医マニュアル）。"),
  ("家で何をすればいいですか？", "時刻と長さを記録し、動画をとって病院で見せましょう（Kline、2009年）。"),
 ],
 sources=[SRC_MERCK_EPI, SRC_KLINE],
 related=[L_DSEIZE, L_THY, L_NIGHT, L_CATH],
),

dict(slug="cat-swallowed",
 title="猫がひも・糸を飲みこんだら：引っぱらない。舌の下にかかっていることも",
 seo_title="猫がひも・糸を飲みこんだら｜引っぱらない理由、症状、手術になる目安",
 desc="猫の腸がつまる原因でいちばん多いのは、ひも・毛糸・糸・デンタルフロスのような細長い物です。舌のつけ根にかかっていることがあり、引っぱると腸が破れることも。口から出ていても引っぱらず、動物病院へ。若い猫に多く起こります。",
 lede="猫がひもや糸で遊んでいて、飲みこんでしまったかもしれない。口から出ているひもは引っぱっていいのか。猫の誤飲で多い物と、病院でする検査・手術の目安を、MSD獣医マニュアルからまとめました。",
 published="2026-12-06", modified="2026-12-06", category="care", checked="2026年12月6日",
 sections=[
  ("結論：ひもは引っぱらずに病院へ", [
   ("checks", [("cross", "引っぱらない", "腸にくいこんでいると、引っぱって腸が破れることがある（MSD獣医マニュアル）"),
               ("eye", "舌の下を見てもらう", "ひもが舌のつけ根にかかっていることがある"),
               ("doc", "何を・いつ", "飲みこんだ物と時刻、残りの長さを伝える")]),
   ("links", [L_NIGHT, L_CATH]),
  ]),
  ("猫が飲みこみやすい物", [
   ("ul", ["ひも・毛糸・糸・デンタルフロス。遊んでいて飲みこむことが多い（MSD獣医マニュアル）",
           "毛玉も、腸をつまらせることがある（同）",
           "消しゴムのような小さい物でも、小さな猫ではつまることがある（同）",
           "若い猫ほど、誤飲で腸がつまりやすい（同）"]),
   ("links", [L_HAIR, L_CINDOOR]),
  ]),
  ("症状", [
   ("checks", [("heart", "食べない", "ごはんを食べなくなる"),
               ("star", "吐く・下痢", "腸の奥がつまると、吐かないこともある"),
               ("moon", "元気がない", "ぐったりする。重いとショックに")]),
   "出どころ：MSD獣医マニュアル。",
   ("links", [L_CVOMIT, L_CNOTEAT]),
  ]),
  ("病院でする検査と手術の目安", [
   ("flow", [("口の中", "舌のつけ根まで見る"),
             ("レントゲン・超音波", "腸のひだのよりかた・ふくらみを見る"),
             ("様子を見るなら", "写る物で状態が落ち着いていれば、レントゲンを重ねて見る"),
             ("手術", "36〜48時間で出てこない・悪くなるときは手術")]),
   ("ul", ["ひものような物は、内視鏡では取らない（MSD獣医マニュアル）",
           "手術のあと3〜5日は、縫った所がひらいていないかに気をつける時期（同）",
           "早く見つけて治療すれば、見通しはよい（同）"]),
   ("links", [L_DSWALLOW]),
  ]),
 ],
 faq=[
  ("口から出ているひもを引っぱっていいですか？", "引っぱらないでください。腸にくいこんでいると破れることがあります（MSD獣医マニュアル）。"),
  ("どんな物を飲みこみやすいですか？", "ひも・毛糸・糸・デンタルフロスが多く、遊んでいて飲みこみます（MSD獣医マニュアル）。"),
  ("様子を見てもいいですか？", "病院で判断してもらいましょう。写る物で落ち着いていればレントゲンを重ねて見ますが、36〜48時間で出ないときは手術になります（MSD獣医マニュアル）。"),
  ("どんな症状が出ますか？", "食べない・吐く・下痢・元気がないなどです（MSD獣医マニュアル）。"),
 ],
 sources=[SRC_MSD_GIOBS],
 related=[L_DSWALLOW, L_HAIR, L_CVOMIT, L_NIGHT],
),

]

HUBS28 = {
    "cat-fever": ("/hospital/cat/", "猫を診る動物病院", "猫を診てもらえる近くの病院をさがす"),
    "cat-drinking-water": ("/hospital/cat/", "猫を診る動物病院", "猫を診てもらえる近くの病院をさがす"),
    "cat-toxic-foods": ("/hospital/night/", "夜間・救急の動物病院", "夜も相談できる病院をさがす"),
    "cat-seizure": ("/hospital/night/", "夜間・救急の動物病院", "夜も診てもらえる病院をさがす"),
    "cat-swallowed": ("/hospital/night/", "夜間・救急の動物病院", "夜も診てもらえる病院をさがす"),
}
