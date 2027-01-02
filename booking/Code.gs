/**
 * ペットタクシー予約窓口 自動手配システム（Google Apps Script）
 *
 * 流れ
 *   1. LPのフォーム → doPost で「予約」シートに1行追加
 *   2. そのエリアの提携先へ一斉にお知らせ。お名前・電話は伏せる
 *        メールの会社      → 自動で送信
 *        こちらのLINEに登録済み → 自動で送信
 *        先方のLINE公式だけ   → 運営者が「手配ページ」のボタンを押して送信（文面は入力済み）
 *        電話だけ        → 対象外
 *   3. 提携先がリンクを開き「確定料金（一般道／高速利用時）」を入れて引き受け（日時はお客さまの希望で固定。日付だけの依頼は時刻も）（先着1社）
 *      返信で答えてきた場合は、運営者が手配ページで決定を入力
 *   4. お客さまへ「決まりました」を自動送信。引き受けた提携先にだけお客さまの連絡先を送る
 *   5. 決まらないとき：一定時間で近くのエリア・全国対応の提携先にも送る → それでもだめならお詫びを自動送信
 *
 * 設定は下の CONFIG だけ触ればOKです。
 */

var CONFIG = {
  SERVICE_NAME: 'ペットタクシー予約窓口',
  SITE_URL: 'https://pet.shiokonbu.com/',
  // メールのリンク（引き受け・取り消し・手配ページ）を開くページ。LPの中に表示して、Googleの注意書きを出さない
  // 空にすると、今までどおり script.google.com のページを直接開く
  PAGE_URL: 'https://pet.shiokonbu.com/go/',

  // ウェブアプリとして公開したあとのURL（https://script.google.com/macros/s/〇〇/exec）
  WEB_APP_URL: 'https://script.google.com/macros/s/AKfycbyy-cTvD-t8DFGhEyA2IbFiXWoB50kl_2_97WiVdMlXec8sIbI2NVUkkyn-45VkIMc_5g/exec',

  // 運営者（Noriさん）のメール。空なら、このスクリプトを動かしているGoogleアカウント
  ADMIN_EMAIL: 'pettaxi.yoyaku@gmail.com',
  // お客さま・会社へのメールの差出人。Gmailの「他のメールアドレスを追加」で登録すると使われる（未登録なら今のアドレスから送る）
  FROM_EMAIL: 'pettaxi.yoyaku@gmail.com',
  // 返信先。空なら FROM_EMAIL
  REPLY_TO: '',
  // 新しい受付・決定・見つからずのたびに運営者へメールする
  ADMIN_NOTIFY: true,
  MAIL_RESERVE: 20, // メールの残りがこれより少ない日は、運営者あての通知を送らない
  // テスト：true にすると、すべての依頼で会社あての連絡を運営者のメールに送る（会社には届かない）
  // false のままでも、お名前が「テスト」で始まる依頼／メールが運営者と同じ依頼はテスト扱いになる
  TEST_MODE: false,

  // 候補カードに、提携先シートの会社に加えて「掲載候補」の会社（tools/display_companies.json）も表示だけで出す（Nori 2026-10-31）
  // true のあいだは、提携先シートの会社（P002・P003）も含めて全社「準備中」：予約の依頼は誰にも送れない（ボタンは押せず、サーバーでも断る。Nori「その2社もまだ準備中。送信はできないように」）
  // false にすると今までの状態（提携先の2社だけ・依頼できる）に戻る
  SHOW_ALL_CANDIDATES: true,
  // 掲載をOKしてくれた会社（表示だけの会社の ID）。全社準備中のあいだも、社名・口コミつきで出す（問い合わせはまだ送れない。「提携」の印は 2026-11-08 にやめた）
  // いま問い合わせを受け付けている会社（OPEN_PARTNERS）は、ここに入れなくても社名・口コミつきで出る
  // Nori 2026-11-08「aiai掲載していいって。掲載して」
  LISTED_IDS: [],
  // 全社準備中のあいだも、問い合わせを受け付ける会社（提携先シートのID → 料金・口コミ・特長に使う表示だけの会社のID）
  // ここの会社にだけは、設定 B1 が「止める」のままでも本物の会社あてに送る。ほかの会社は今までどおり送らない
  // Nori 2026-11-08「aiaiはOPENにしていい」。ペッタク（P061）も同日「サイトでも、受付開始して」。
  // COCOタク練馬杉並店（P030）・cocoタク福岡東（P062）は 2026-11-10「須藤さんと生形さんのところ、サイトでも受付開始して」
  // PETTA東京（P063）は 2026-11-12 提携の申し込み（中津川さん）、Nori「受付開始して、メール送っておいて」
  // ペットタクシーおさんぽ（P064、フロムハート株式会社）は 2026-11-12 提携の申し込み（三浦さん、黒ナンバー）。お迎えは目安50kmまで（11-13 三浦さんの返事）
  // ふわふわペットタクシー【横浜】（P066、平さん）は 2026-11-14 提携の確認ページで申し込み。お迎えの距離に上限なし（行けない地域・乗る距離が短い依頼・関東を通らない依頼で外す）。黒ナンバーの車だけ
  OPEN_PARTNERS: {'P060': 'D13b7c6f', 'P061': 'D225080e', 'P030': 'De308905', 'P062': 'D0ec95b6', 'P063': 'D3661eb1', 'P064': 'Dcb3b5a2', 'P065': 'Dd472236', 'P068': 'D26c69f3', 'P070': 'Dd2aef92', 'P071': 'D01478c8', 'P072': 'D33912e1', 'P073': 'D6e81a18'},
  // 表示だけの会社は、お店からお迎えの場所までが直線でこのkmを超えると出さない（都道府県が合っていても遠すぎる会社を外す）
  DISPLAY_MAX_KM: 80,
  // 県の外へのお迎えを公式サイトに書いている会社（display_companies.json の far）は、その県ではこのkmまで出す（Nori 2026-11-14）
  DISPLAY_FAR_KM: 250,
  // 道のりを聞く道路データの入口（OSRM と同じ形）。ページの ROAD_API と同じにする。いまの公開デモは非営利だけが条件なので、手数料を始める前に商用で使える入口へ替える
  ROAD_API: 'https://router.project-osrm.org',
  GMAP_DAILY: 800, // 受付中の会社のお迎え・回送の距離を Google の経路で測る1日の回数（Apps Script の地図の上限より少なく）。0 で止める

  // 決まらないときの待ち時間（分）。会社が動いている時間（OPEN_HOURS）だけ数える。夜の依頼は朝から数え始める
  OPEN_HOURS: '8-20',
  WAVE2_MIN: 20,   // これを過ぎたら、近くのエリア・全国対応の提携先にも送る
  GIVE_UP_MIN: 60, // これを過ぎたら、お客さまにお詫びを送って終了
  // 会社のお返事（空き状況と確定料金）で予約できる期限：お返事から QUOTE_VALID_HOURS 時間、ただしお迎えの QUOTE_CUTOFF_MIN 分前まで
  // （何日もたってから「予約する」を押され、会社の空きがもう無い、を防ぐ。2026-11-01 法的な点検）
  QUOTE_VALID_HOURS: 24,
  QUOTE_CUTOFF_MIN: 60,
  // 個人情報を残す期間（日）。お迎えの日（なければ受付日）からこれだけたったら、お名前・連絡先・場所を消す（手数料の計算に要る日時・会社・料金は残す）。個人情報の取り扱いの文と合わせる
  KEEP_PERSONAL_DAYS: 365,
  MIN_LEAD_HOURS: 3, // お迎えは受付から3時間より先だけ（LPと同じ。入力にかかる時間を見て15分は大目に見る）
  URGENT_HOURS: 3, // 希望時刻まで3時間を切っている依頼は、待ち時間を半分にする
  // 送迎のあと、飼い主さんに「無事に送迎できましたか？」を聞く（送り届けた時刻の目安からこの時間たったら。往復は帰りのあと。送るのは RIDE_CHECK_SEND_HOURS の時間帯だけ）
  RIDE_CHECK_AFTER_HOURS: 12,
  RIDE_CHECK_SEND_HOURS: '9-20',

  // 提携先シートの「営業時間」「何時間前まで」が空欄のとき。メールは営業時間に読まれる前提で、読める時刻からお迎えまでこれだけ必要
  DEFAULT_PARTNER_HOURS: '8-18',
  DEFAULT_LEAD_HOURS: 3,

  LARGE_DOG_KG: 30, // Nori 2026-11-10「大型犬は30kg以上にして」
  // この体重以上は「大型犬OK」の提携先にだけ送る
  ASK_KG: 30, // この体重以上の子は、上限が分からない会社に乗れるかを引き受けるときに確かめる（Nori 2026-10-31「30kg以上は予約時に要確認」）
  VAN_BIG_DOGS: 2, // 軽バン（エブリイ・N-VAN など）は大型犬2頭まで乗れる（Nori 2026-10-31）
  // 提携先シートの車の情報が空欄のときは、いちばん小さい車（軽バン）とみなす
  DEFAULT_CAR: { riders: 2, pets: 2, big: true, luggage: false }, // 使っていない（空欄は外さず、引き受けるときに会社が確かめる。2026-10-31）

  // LINE公式アカウント（作ったら入れる。空ならメールだけで動きます）
  LINE_CHANNEL_ACCESS_TOKEN: '',
  LINE_ADD_URL: '', // 友だち追加URL（https://lin.ee/〇〇）

  // 会社カードの口コミの点数（地図サービスから正式に取り寄せる。規約で書き写し・保存はできない）
  // キーはここに書かず、スクリプトのプロパティ PLACES_API_KEY に入れる。空なら点数は出さず「口コミを見る」リンクだけ
  REVIEW_MONTHLY_LIMIT: 900, // 1か月に取り寄せる回数の上限（無料の範囲 1,000回に収める。超えたら月末までリンクだけ）
  REVIEW_EMG_MONTHLY_LIMIT: 500, // そのうち緊急タブの搬送の会社・病院に使ってよい回数（予約の候補カードのぶんを残すため）
  PHOTO_MONTHLY_LIMIT: 600, // 施設の写真を取り寄せる回数の上限（場所の詳しい情報1回＋写真1枚ごとに1回。押したときだけ。2026-11-14 Nori「施設の写真とか追加したほうがいいんじゃない？」）
  REVIEW_DASH_MONTHLY_LIMIT: 200, // そのうち社内用の事業者一覧（a=dash）で使ってよい回数
  REVIEW_SEARCH_MONTHLY_LIMIT: 3000,
  PLACES_TEXT_DAY: 150, // 地図の検索（Text Search）の1日の割り当て（Cloud の SearchTextRequest per day。太平洋時間の0時＝日本時間17時に戻る。2026-11-29 に確かめた値）
  FAC_AUDIT_RESERVE: 25, // 1日のうち、押したときの検索と会社カードの検索に残す分（照合はこれを使わない）
  FAC_SEARCH_TOTAL: 4500, // 全件の照合（facAuditTick）と押したときの検索を合わせた月の検索の上限。地図の検索（Pro）の無料は月5,000回なので、その内側で止める // 施設カードの口コミ：地図で場所を探す回数の上限（名前・住所つきの検索。無料の範囲 5,000回に収める。1施設につき最初の1回だけ）
  FAC_REC_BASE: 'https://pet.shiokonbu.com/rv/' // 施設カードの照合データ（tools/gmap_reviews.py が作る /rv/<n>.json）
};

var TZ = 'Asia/Tokyo';
// 2026-10-27 最初は首都圏4都県だけで受け付ける（大阪・兵庫・福岡は休止。戻すときはここに足す）
var PREFS = ['東京', '神奈川', '千葉', '埼玉'];
var PREF_FULL = { '東京': '東京都', '神奈川': '神奈川県', '千葉': '千葉県', '埼玉': '埼玉県', '大阪': '大阪府', '兵庫': '兵庫県', '福岡': '福岡県' };
// 最初の提携先で決まらなかったとき、次に声をかけるエリア
var NEIGHBORS = {
  '東京': ['神奈川', '埼玉', '千葉'], '神奈川': ['東京'], '千葉': ['東京', '埼玉'], '埼玉': ['東京', '千葉'],
  '大阪': ['兵庫'], '兵庫': ['大阪'], '福岡': []
};

var SHEET_REQ = '予約';
var SHEET_PARTNER = '提携先';
var SHEET_LOG = 'ログ';
var SHEET_AGREE = '規約の同意'; // 提携規約への同意の記録（agreePage_。消さない・書き換えない）

var REQ_HEADERS = [
  '受付番号', '受付日時', '状態', '都府県', 'お迎えの場所', '行き先', '希望日時', '片道・往復',
  '種類', '犬種・猫種', '体重kg', '年齢', '性別', 'キャリー', '介助', '同乗人数',
  'お名前', '電話番号', 'メール', '連絡方法', 'メモ',
  '通知段階', '通知した提携先', '決定した提携先ID', '決定した提携先', 'お迎え予定', '料金の目安', '提携先から一言', '決定日時',
  'お客さまLINE', '終了日時', 'ペット数', 'ペット詳細', '日付のみ', '経由地', 'ペットJSON', '概算km', '概算料金', '荷物', '高速利用時の料金', '帰りの日時', '帰りのお迎え', '帰りの行き先', '待ち時間（分）', '概算料金の表示', '帰りのやり方', '指定した提携先ID', '指定した提携先', '区間', 'ペアの受付番号',
  // 2026-10-31 Nori「複数社に予約・見積もりを依頼できるように。どちらかはお客さまが選ぶ」。依頼の種類＝予約／見積もり、見積もりJSON＝届いた見積もり
  '依頼の種類', '見積もりJSON',
  // 2026-11-01 Nori「キャンセルを直接事業者に伝えられたら、こっちは判断できない」→ 送迎のあとに飼い主さんにも確かめる（手数料の照らし合わせ用）
  '送迎確認', '送迎確認日時',
  // 2026-11-09 Nori「会社の返事の入力欄に、電話とメールアドレスを入れる欄を作ろう」→ お客さまにお伝えする会社の連絡先（会社あての送信先は提携先シートのまま）
  '会社の連絡先（電話）', '会社の連絡先（メール）'
];
var PARTNER_HEADERS = [
  'ID', '事業者名', '担当者名', '対応エリア', 'メール', '電話番号', 'LINE公式ID（先方）', '受付中', '大型犬OK', '介助OK',
  'LINE登録コード', 'LINE userId', '引き受け件数', 'メモ',
  '車のタイプ', '同乗できる人数', '乗せられるペット数', '荷物多めOK',
  'ケージ必須', 'ケージ貸し出し', '支払い方法', '支払いのタイミング', '営業時間', '何時間前まで',
  // 2026-10-31 追加（空欄＝まだ分からない。分からない条件は候補に出し、引き受けるときに会社がチェックして確かめる）
  '送迎できる時間', '大型犬の最大kg', '大型犬の最大頭数', '貸し出しケージの最大kg', 'ペットだけOK', 'ワクチン必須',
  // 2026-11-01 追加：「犬・猫」「犬・猫・うさぎ・鳥」「すべて」など。書いてあればそれ以外の動物の依頼は送らない（列がなくても動く。空欄＝確かめてもらう）
  '乗せられる動物',
  // 2026-11-01 追加：確定のあとのキャンセル料など（例「前日まで無料・当日は運賃の50%」）。書いてあれば予約する前のお客さまに見せる
  'キャンセル規定',
  // 2026-11-10 追加（Nori「お客さまのフォームのあらゆる組み合わせに、マッチングさせられる事業者の情報を」）。提携の申し込み（/partner/）からそのまま入る（applyPartner_）
  // ○＝受けられる／×＝受けられない／空欄・「相談」＝分からない（引き受けるときに確かめる）
  // 組み合わせ（Nori 2026-11-10「大型犬4頭乗せられて、さらに大人2人乗せられるってほんと？」）：大きい子の頭数ごとに一緒に乗れる大人の人数
  '行き先の範囲', '行き先の上限km', '大型犬1頭のときの大人', '大型犬2頭のときの大人', '大型犬3頭のときの大人', '大型犬4頭以上のときの大人',
  '小型だけで最大頭数のときの大人', '大型犬と大きな荷物',
  // お迎えのエリア（Nori 2026-11-10「都道府県以下のレベルの対応エリアももっと工夫して」）：お店の位置とお迎えに行ける範囲（km）。お迎えの場所がお店から範囲の外なら送らない
  'お店の住所', 'お店の緯度経度', 'お迎えの範囲km', '介護でできること', '介護で伺える人数', '介護で運べる体重', '介護の道具', '介護の大型犬', '途中で寄る', 'ワクチンの証明', '申し込みの内容',
  // 2026-11-14 事業者フォームの設計し直し：行けない地域（都道府県・離島）、受けない依頼（乗る距離がお迎えより短い など）、当日の受付の締め切り時刻、大型犬と大きな荷物
  '行けない地域', '受けない依頼', '当日の締め切り時刻'
];

var ST = { OPEN: '手配中', DONE: '決定', NONE: '見つからず', CANCEL: '取り消し' };
// 1回に問い合わせできる会社の数の上限はない（Nori 2026-11-01「最大5社の上限はなくていい」）。同じ会社が2回入っていたら1回にする

// お客さまが選んだ会社（カンマ区切り）。1社のときも同じ形
function pickedIds_(r) { return String(r['指定した提携先ID'] || '').split(',').filter(String); }
function isQuoteReq_(r) { return r['依頼の種類'] === '見積もり'; }
// 2026-11-01 Nori「事業者を選んでサブミット→事業者が空きと料金を連絡→それを見てお客さまが予約するか決める」。
// 新しい依頼はすべて「問い合わせ」（空き状況と料金の問い合わせ）。1社でも、お客さまが「この内容で予約する」を押すまで決まらない
function isAsk_(r) { return r['依頼の種類'] === '問い合わせ'; }
// お客さまがあとで決める依頼：問い合わせ（いまの依頼すべて）と、前の形の見積もり依頼・複数社への予約依頼。前の形の1社だけの予約依頼は、引き受けた時点で決まる
function needsChoice_(r) { return isAsk_(r) || isQuoteReq_(r) || pickedIds_(r).length > 1; }
// お返事で予約できる期限（ミリ秒）。お返事から QUOTE_VALID_HOURS 時間か、お迎えの QUOTE_CUTOFF_MIN 分前の早いほう
function cutoffText_() { var m = CONFIG.QUOTE_CUTOFF_MIN; return m % 60 ? m + '分' : (m / 60) + '時間'; }
function quoteUntil_(qt) {
  var t = Number(qt && qt.time) || Date.now(), at = Number(qt && qt.at) || Infinity;
  return Math.min(t + CONFIG.QUOTE_VALID_HOURS * 3600000, at - CONFIG.QUOTE_CUTOFF_MIN * 60000);
}
// 予約する前のお客さまに見せるキャンセルの決まり（当サイトはキャンセル料をいただかない）
// キャンセル規定から、アピールに出せる短い言い方（かからない・前日まで無料のときだけ）
function cancelFree_(t) {
  t = String(t || '');
  if (/キャンセル料(なし|は(かかりません|いただきません|無料))|かからない/.test(t)) return 'キャンセル料なし';
  if (/前日まで[^、。]*無料/.test(t)) return '前日までキャンセル無料';
  return '';
}
function cancelRuleText_(pt) {
  var c = String((pt && pt.cancelRule) || '').trim();
  return c ? c + '（' + pt.name + 'の規定）' : pt.name + 'のキャンセル規定によります。予約の前に、' + pt.name + 'の公式サイトなどでご確認ください';
}
function quotesOf_(r) { try { return JSON.parse(r['見積もりJSON'] || '[]') || []; } catch (e) { return []; } }
// 複数社を選んだとき：picks＝[{id, token, expires}]（LPのカードの見積もりの署名）。1社のときは partner_id などをそのまま使う
function picksOf_(p) {
  var list = [];
  try { list = JSON.parse(p.picks || '[]') || []; } catch (e) { list = []; }
  if (!Array.isArray(list)) list = [];
  if (!list.length && p.partner_id) list = [{id:p.partner_id, token:p.quote_token, expires:p.quote_expires}];
  return list.filter(function (x, i, a) { return x && x.id && a.map(function (y) { return y && y.id; }).indexOf(x.id) === i; });
}

/* ───────── 初回だけ実行 ───────── */

function setup() {
  var ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetTimeZone(TZ);
  ensureSheet_(ss, SHEET_REQ, REQ_HEADERS);
  var p = ensureSheet_(ss, SHEET_PARTNER, PARTNER_HEADERS);
  ensureSheet_(ss, SHEET_LOG, ['日時', '内容']);
  if (p.getLastRow() === 1) {
    // 動作確認用のサンプル（自分のメールに変えてテストし、本番前に消してください）
    p.appendRow(['P001', 'テスト用ペットタクシー', 'テスト', '東京', adminEmail_(), '', '', '○', '○', '○', makeCode_(), '', 0, '本番前に消す']);
  }
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SECRET')) props.setProperty('SECRET', Utilities.getUuid() + Utilities.getUuid());

  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'checkPending') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('checkPending').timeBased().everyMinutes(5).create();
  log_('setup 完了');
}

// 貼り直したあと1回だけ実行：Gmailの権限を許可して、差出人の登録を確かめる
function checkSender() {
  var ok = fromOk_();
  Logger.log(ok ? '差出人 ' + CONFIG.FROM_EMAIL + ' から送れます' : '差出人 ' + CONFIG.FROM_EMAIL + ' はまだGmailに登録されていません（今のアドレスから送ります）');
  log_('差出人の確認: ' + (ok ? 'OK' : '未登録'));
}

function ensureSheet_(ss, name, headers) {
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.appendRow(headers);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#fff1e6');
    sh.setFrozenRows(1);
  }
  return sh;
}

/* ───────── 受付（LPフォーム / LINE） ───────── */

function doPost(e) {
  if ((e.parameter || {}).kind === 'pconf') {
    JSON_PAGE = false;
    try {
      var q = e.parameter;
      var repeated = Object.keys(e.parameters || {}).some(function(k) { return (e.parameters[k] || []).length !== 1; });
      if (e.queryString || repeated) { log_('提携の確認：未送信として却下（queryString=' + (e.queryString ? 'あり' : 'なし') + '、重複=' + (repeated ? 'あり' : 'なし') + '）'); return page_('未送信', '<p>送信内容を正しく受け取れませんでした。お手数ですが、届いたメールのリンクを開き直して、もう一度送ってください。くり返しこの画面が出る場合は、メールの返信でその旨をお知らせください。</p>'); }
      return pconfPage_(q, true);
    } catch (err) {
      log_('提携の確認：受付エラー');
      return page_('受付結果を確認できませんでした', '<p>再送する前に、お手数ですが運営者にご確認ください。</p>');
    }
  }
  var body = e && e.postData && e.postData.contents;
  if (body && body.charAt(0) === '{') {
    try { handleLine_(JSON.parse(body)); } catch (err) { log_('LINEエラー: ' + err); }
    return json_({ ok: true });
  }
  if ((e.parameter || {}).kind === 'pinfo_photo') {
    try { return json_(pinfoPhoto_(e.parameter)); } catch (err) { log_('掲載情報の写真：エラー ' + err); return json_({ ok: false, error: 'うまく送れませんでした。時間をおいてもう一度お試しください' }); }
  }
  if ((e.parameter || {}).kind === 'demo') {
    try { return json_(demoInfo_(e.parameter.demo)); } catch (err) { return json_({ok:false}); }
  }
  if ((e.parameter || {}).kind === 'quotes') {
    try { return json_(selectionQuotes_(e.parameter)); } catch (err) { return json_({ok:false,error:'quotes_unavailable'}); }
  }
  if ((e.parameter || {}).kind === 'emg_scores') {
    try { return json_(emgScores_(String(e.parameter.ids || ''))); } catch (err) { return json_({ok:false,error:'reviews_unavailable'}); }
  }
  if ((e.parameter || {}).kind === 'scores') {
    try { return json_(selectionScores_(String(e.parameter.ids || ''), demoId_(e.parameter.demo))); } catch (err) { return json_({ok:false,error:'reviews_unavailable'}); }
  }
  if ((e.parameter || {}).kind === 'photos') {
    try { return json_(facilityPhotos_(String(e.parameter.partner_id || ''), demoId_(e.parameter.demo))); } catch (err) { return json_({ok:false,error:'photos_unavailable'}); }
  }
  if ((e.parameter || {}).kind === 'fac_ask') {
    try { return json_(facAsk_(e.parameter)); } catch (err) { log_('施設の問い合わせでエラー: ' + err); return json_({ ok: false }); }
  }
  if ((e.parameter || {}).kind === 'ext_ask') { // 提携していない会社・施設への問い合わせ（2026-12-02）
    try { return json_(extAsk_(e.parameter)); } catch (err) { log_('提携していない会社への問い合わせでエラー: ' + err); return json_({ ok: false }); }
  }
  if ((e.parameter || {}).kind === 'fac_audit') {
    try { return json_(facAuditDump_(e.parameter)); } catch (err) { return json_({ok:false,error:'unavailable'}); }
  }
  if ((e.parameter || {}).kind === 'reviews') {
    try { return json_(selectionReviews_(String(e.parameter.partner_id || ''), demoId_(e.parameter.demo))); } catch (err) { return json_({ok:false,error:'reviews_unavailable'}); }
  }
  try {
    if ((e.parameter || {}).kind === 'contact') return json_(contact_(e.parameter));
    return json_(receive_(e.parameter || {}));
  } catch (err) {
    log_('受付エラー: ' + err + ' / ' + JSON.stringify(e.parameter));
    notifyAdmin_('【要確認】受付でエラー', '受付の途中でエラーが出ました。\n' + err + '\n\n入力内容:\n' + JSON.stringify(e.parameter, null, 1));
    return json_({ ok: false });
  }
}

/* ───────── 施設（葬儀・しつけ・老犬ホーム・シッター・トリミング）への問い合わせ（2026-11-17 Nori「売上を作れ」） ─────────
   一覧のカードの「問い合わせ文」から、提携した施設（「施設の提携先」タブで受付中が○）にだけ送る。飼い主さまがお名前・メールを入れ、
   送ることに同意したときだけ（facility.js）。記録は「施設の問い合わせ」タブ。2026-11-29 からはタクシーと同じく、施設の返事も申込みもこのサイトを通す（下の facAsk_）。
   受付中が○でない・タブにない施設には送らない（許可のない事業者に転送しない）。お名前が「テスト」で始まる・運営のアドレスからの問い合わせは運営者あて。 */
var FAC_CATS = { sougi: '火葬・葬儀', trainer: 'しつけ・トレーニング', rojin: '老犬ホーム', sitter: 'ペットシッター', trim: 'トリミング', hotel: 'ペットホテル', detective: 'ペット探偵' };
var FAC_SITE_NAME = 'ペットのくらし窓口';
function facPartner_(cat, fid) {
  var sh = ensureSheet_(SpreadsheetApp.getActive(), '施設の提携先', ['分野', 'ID', '名前', 'メール', '受付中', 'メモ']);
  if (sh.getLastRow() < 2) return null;
  var v = sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues();
  for (var i = 0; i < v.length; i++) if (String(v[i][0]).trim() === cat && String(v[i][1]).trim() === fid)
    return String(v[i][4]).trim() === '○' && /@/.test(v[i][3]) ? { name: String(v[i][2]), email: String(v[i][3]).trim() } : null;
  return null;
}
/* 2026-11-29 Nori 決定カード「タクシーと同じ形」：施設もサイトを通す。
   ① 飼い主さまが条件を入れて問い合わせ（facility.js）→ 施設には条件だけを送る（お名前・メールは伏せる）
   ② 施設が返事のページ（a=freply）で「受けられるか・日時・料金」を入れる → 飼い主さまにメール
   ③ 飼い主さまが a=fchoose で「この内容で申し込む」を押した時点で確定 → 施設にお名前・メールを知らせる
   1つの施設への問い合わせ＝1行（「施設の問い合わせ」タブ）。お支払いは今までどおり当日に施設へ直接（当サイトはお金を受け取らない）。 */
var FREQ_COLS = ['受付日時', '受付番号', '分野', '施設ID', '施設', 'お名前', 'メール', '内容', 'ページ', 'テスト', '結果', '返事JSON', '確定日時'];
var FREQ_ST = { WAIT: '返事待ち', REPLIED: '返事あり', NO: '受けられない', DONE: '申込み確定' };
function facCatKey_(label) { for (var k in FAC_CATS) if (FAC_CATS[k] === label) return k; return ''; }
function freqSheet_() { return ensureSheet_(SpreadsheetApp.getActive(), '施設の問い合わせ', FREQ_COLS); }
function freqFind_(id) {
  var sh = freqSheet_(), n = sh.getLastRow();
  if (n < 2 || !id) return null;
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0], v = sh.getRange(2, 1, n - 1, head.length).getValues();
  for (var i = 0; i < v.length; i++) if (String(v[i][1]) === String(id)) {
    var d = {}; head.forEach(function (h, k) { d[h] = v[i][k]; });
    return { sh: sh, row: i + 2, head: head, data: d };
  }
  return null;
}
function freqSet_(f, col, val) { var k = f.head.indexOf(col); if (k >= 0) f.sh.getRange(f.row, k + 1).setValue(val); f.data[col] = val; }
function freqReply_(f) { try { return JSON.parse(f.data['返事JSON'] || 'null'); } catch (e) { return null; } }
function freplyUrl_(id) { return linkBase_() + '?a=freply&id=' + encodeURIComponent(id) + '&k=' + sign_(id + ':freply'); }
function fchooseUrl_(id) { return linkBase_() + '?a=fchoose&id=' + encodeURIComponent(id) + '&k=' + sign_(id + ':fchoose'); }
// 返事に電話番号・メール・URLを入れない（連絡はサイトを通す。Nori 2026-11-22「事業者同士にやらせたら介在価値なくなる」と同じ考え）
function freqContactIn_(t) { return /0\d{1,4}[-‐ー−\s]?\d{1,4}[-‐ー−\s]?\d{3,4}|@|https?:\/\/|www\.|LINE ?ID/i.test(String(t || '')); }
function freqStrip_(text) { return String(text || '').replace(/^.*御中\s*/m, '').replace(/（pet\.shiokonbu\.com で見て、問い合わせました）/, '').trim(); }

/* 施設あてのお問い合わせのメール（2026-11-29 Nori「わかりやすい依頼がしたいね」）。タクシーの requestHtml_ と同じ部品で、
   ①何をすればいいか（返事のページのボタン・目安の時刻）→ ②内容（アイコンの行）→ ③このあとの流れ、の順。
   rows：[アイコン, 見出し, facility.js の欄のキー（いくつか）]。ask：返事で書いてほしいこと。fee：返事のページの料金の例。 */
var FAC_MAIL = {
  sougi: { word: '火葬・葬儀', hours: 6, hurry: true, ask: 'お受けできる日時と料金（この体重での金額・お迎えの費用を含むか）',
    fee: '例：個別立ち会い火葬 28,000円（お迎え込み）', when: '例：12月1日（月）14時から',
    rows: [['🐾', 'ペット', ['animal', 'weight']], ['🕊', '希望の見送り方', ['plan', 'pick']], ['🕙', '希望の日', ['date']], ['📍', '場所', ['city']], ['📝', 'そのほか', ['memo']]] },
  sitter: { word: 'ペットシッター', hours: 24, ask: 'お受けできる日程・料金（1回あたりと合計の目安）・事前の打ち合わせの候補日',
    fee: '例：1回 3,300円×7日＝23,100円（交通費込み）', when: '例：12月28日〜1月3日、1日1回。打ち合わせは12月20日（土）午前',
    rows: [['🐾', 'ペット', ['animal']], ['🕙', 'お世話の日', ['days', 'times']], ['🍚', 'お世話の内容', ['care']], ['📍', '訪問先', ['city']], ['🤝', '打ち合わせの希望', ['meet']], ['📝', 'そのほか', ['memo']]] },
  trainer: { word: 'しつけ・トレーニング', hours: 24, ask: '初回の内容と日時・料金（入会金・出張費があれば別に）',
    fee: '例：初回カウンセリング 5,500円（出張費 1,100円）', when: '例：12月6日（土）10時から60分',
    rows: [['🐾', 'わんちゃん', ['dog']], ['💬', '困っていること', ['worry']], ['🏫', '希望の形', ['style']], ['🕙', '希望の曜日・時間', ['when']], ['📍', '場所', ['city']], ['📝', 'そのほか', ['memo']]] },
  rojin: { word: '老犬ホーム', hours: 48, ask: '受け入れられるか・見学できる日・料金（入居金と月額など）',
    fee: '例：入居金 50,000円、月額 88,000円（医療費は別）', when: '例：見学 12月7日（日）13時から。入居は1月から',
    rows: [['🐾', 'わんちゃん', ['dog']], ['🩺', 'いまの様子', ['state']], ['🏡', '希望の預け方', ['stay']], ['🕙', 'いつから', ['when']], ['📍', 'お住まい', ['city']], ['📝', 'そのほか', ['memo']]] },
  trim: { word: 'トリミング', hours: 24, ask: '空いている日時と料金',
    fee: '例：シャンプー＋カット 6,600円（税込）', when: '例：12月13日（土）10時から',
    rows: [['🐾', 'わんちゃん', ['dog']], ['✂', '希望のメニュー', ['menu']], ['🕙', '希望の日時', ['when']], ['📝', 'そのほか', ['memo']]] },
  hotel: { word: 'ペットホテル', hours: 24, ask: '空いているか・料金（1泊あたりと合計）・必要なもの（ワクチンの証明など）',
    fee: '例：1泊 4,400円×3泊＝13,200円', when: '例：12月29日 10時〜1月1日 17時',
    rows: [['🐾', 'ペット', ['animal', 'weight', 'n']], ['🕙', '預ける日〜迎える日', ['days']], ['💉', 'ワクチン・避妊去勢', ['vaccine']], ['🩺', '持病・薬・性格', ['health']], ['📝', 'そのほか', ['memo']]] },
  detective: { word: 'ペット探偵', hours: 6, hurry: true, ask: 'お受けできるか・いつから動けるか・料金（基本料金と日数）',
    fee: '例：基本プラン 3日間 99,000円（チラシ込み）', when: '例：12月1日（月）の朝から',
    rows: [['🐾', 'いなくなった子', ['animal', 'feature']], ['📍', 'いなくなった場所', ['city']], ['🕙', 'いついなくなったか', ['date']], ['🏠', 'そのときの様子', ['state']], ['📝', 'そのほか', ['memo']]] }
};
function facFields_(p) { try { var a = JSON.parse(String(p.fields || '[]').slice(0, 4000)); var o = {}; (a || []).forEach(function (x) { if (x && x[1]) o[clip_(x[0], 20)] = clip_(x[1], 200); }); return o; } catch (e) { return {}; } }
function facRows_(cat, fv) {
  return (FAC_MAIL[cat] || { rows: [] }).rows.map(function (x) { return [x[0], x[1], x[2].map(function (k) { return fv[k]; }).filter(Boolean).join('・')]; }).filter(function (x) { return x[2]; });
}
function facDue_(cat) { var h = (FAC_MAIL[cat] || {}).hours || 24; return Utilities.formatDate(new Date(Date.now() + h * 3600e3), 'Asia/Tokyo', 'M月d日 H時'); }
function facSubject_(cat, fv, id) {
  var m = FAC_MAIL[cat] || { word: FAC_CATS[cat] || '' }, sum = facRows_(cat, fv).slice(0, 2).map(function (x) { return x[2]; }).join('｜');
  return '【空き状況と料金のお問い合わせ】' + m.word + (sum ? '｜' + sum : '') + '（' + id + '）';
}
function facMailText_(cat, fac, id, fv, body) {
  var m = FAC_MAIL[cat] || { word: FAC_CATS[cat], ask: 'お受けできるか・日時・料金' }, rows = facRows_(cat, fv);
  return fac.name + ' ご担当者さま\n\n' + FAC_SITE_NAME + '（pet.shiokonbu.com）を見た飼い主さまから、' + m.word + 'のお問い合わせです。\n\n' +
    '■ お願いしたいこと\n下のページで「お受けできるか」を選び、' + m.ask + 'を入れて送るだけです。\n▼ お返事のページ\n' + freplyUrl_(id) + '\n' +
    '■ お返事の目安：' + facDue_(cat) + 'ごろまで' + (m.hurry ? '（お急ぎのことが多いため、なるべく早めにお願いします）' : '') + '\n　ご都合が合わない場合は、お返事は不要です。\n\n' +
    '■ お問い合わせの内容（受付番号 ' + id + '）\n' + (rows.length ? rows.map(function (x) { return '・' + x[1] + '：' + x[2]; }).join('\n') : body) + '\n\n' +
    '■ このあとの流れ\n1. 貴社がお返事する\n2. 飼い主さまがお返事を見て「この内容で申し込む」を押す\n3. 申込みが確定し、飼い主さまのお名前とメールアドレスをお知らせします\n\n' +
    '※飼い主さまのお名前・ご連絡先は、申込みが確定するまでお伝えしません。ご質問は、確定したあとに飼い主さまへ直接どうぞ。\n※お支払いは当日、飼い主さまから貴社へ直接です。\n\n――――――――――\n' + FAC_SITE_NAME + '　https://pet.shiokonbu.com/\nこのメールへの返信は、運営者に届きます。';
}
function facMailHtml_(cat, fac, id, fv, body) {
  var m = FAC_MAIL[cat] || { word: FAC_CATS[cat], ask: 'お受けできるか・日時・料金' }, rows = facRows_(cat, fv);
  return mailPage_(
    mailHead_('お名前・連絡先は、申込みが決まったらお知らせします', esc_(m.word) + 'の<br>空き状況と料金のお問い合わせです', MAIL_C.blue) +
    mailButton_('空き状況と料金を返事する', freplyUrl_(id), m.ask + 'を入れるだけ\nお返事の目安：' + facDue_(cat) + 'ごろまで' + (m.hurry ? '（お急ぎです）' : '')) +
    (rows.length ? mailCard_(rows) : mailDetail_('お問い合わせの内容', body)) +
    mailSteps_(['貴社が\nお返事する', '飼い主さまが\n申し込む', '確定・\n連絡先をお知らせ']) +
    mailFine_(['受付番号：' + id, 'お支払いは当日、飼い主さまから貴社へ直接です。', 'ペットの様子などのご質問は、確定したあとに飼い主さまへ直接どうぞ。ご都合が合わない場合は、お返事は不要です。']));
}

function facAsk_(p) {
  PAGE_BRAND = FAC_SITE_NAME;
  var cat = clip_(p.cat, 20), fid = clip_(p.fid, 40), name = clip_(p.name, 60).trim(), email = clip_(p.email, 120).trim(), text = clip_(p.text, 3000).trim();
  if (!FAC_CATS[cat] || !fid || !name || !text || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'missing' };
  var fac = facPartner_(cat, fid);
  if (!fac) return { ok: false, error: 'not_partner' };
  var test = /^\s*テスト/.test(name) || email.toLowerCase() === String(adminEmail_()).toLowerCase();
  var to = test ? adminEmail_() : fac.email, id = 'F' + Utilities.formatDate(new Date(), 'Asia/Tokyo', 'MMddHHmmss');
  var body = freqStrip_(text), fv = facFields_(p);
  freqSheet_().appendRow([new Date(), id, FAC_CATS[cat], fid, fac.name, name, email, text, clip_(p.page, 200), test ? '○' : '', FREQ_ST.WAIT, '', '']);
  // 施設へ：条件だけ（お名前・メールは申込みが決まるまでお伝えしない）。何をすればいいかを最初に
  MailApp.sendEmail({ to: to, name: FAC_SITE_NAME, subject: (test ? '[テスト] ' : '') + facSubject_(cat, fv, id),
    body: facMailText_(cat, fac, id, fv, body), htmlBody: facMailHtml_(cat, fac, id, fv, body) });
  MailApp.sendEmail({ to: email, name: FAC_SITE_NAME,
    subject: '【' + FAC_SITE_NAME + '】' + fac.name + ' に空き状況と料金をお問い合わせしました',
    body: name + ' 様\n\n' + FAC_SITE_NAME + 'をご利用いただき、ありがとうございます。\n次の内容を ' + fac.name + ' にお送りしました（お名前・メールアドレスは、まだお伝えしていません）。\n' +
      'お返事が届いたら、このメールアドレスにお知らせします。そのお返事を見て「この内容で申し込む」を押すまで、申込みは確定しません。\n\n■ 受付番号：' + id + '\n\n' + body +
      '\n\n――――――――――\nこのメールへのご返信は、' + FAC_SITE_NAME + 'の運営者に届きます。\n' + FAC_SITE_NAME + '　https://pet.shiokonbu.com/' });
  try { notifyAdmin_((test ? '[テスト] ' : '') + '[施設の問い合わせ] ' + fac.name, id + ' ' + FAC_CATS[cat] + ' / ' + name + ' 様\n\n' + text); } catch (err) {}
  return { ok: true, id: id };
}

// 施設の返事のページ（a=freply）
/* 施設の返事のフォーム（2026-11-29 Nori「ペット事業者用の定型フォームも作り直してるよね？」）。分野ごとに選ぶだけで1分で返せる形。
   型：sel＝1つ選ぶ／chk＝あてはまるものを全部／yen＝金額（数字だけ）／date・time＝日にち・時刻。req：お受けできるときは必ず。
   g：'when' は日時、'fee' は料金として飼い主さまへのメールの「日時」「料金」の行にまとめる。ほかは「そのほか」の行。 */
var FR_TIMES = (function () { var a = []; for (var h = 6; h <= 22; h++) { a.push(h + ':00'); if (h < 22) a.push(h + ':30'); } return a; })();
var FAC_FORM = {
  sougi: [
    ['plan', 'お受けできるプラン', 'sel', ['個別火葬（立ち会い）', '個別火葬（おまかせ）', '合同火葬', '訪問火葬（車で伺います）'], 1, 'fee'],
    ['price', 'この体重でのプランの料金（税込）', 'yen', '', 1, 'fee'],
    ['pick', 'お迎え', 'sel', ['料金に含みます', '別に料金がかかります', 'お迎えはしていません（お連れください）'], 1, 'fee'],
    ['pickyen', 'お迎えの料金（別のとき）', 'yen', '', 0, 'fee'],
    ['date', '日にち', 'date', '', 1, 'when'], ['time', '時刻', 'time', '', 1, 'when'],
    ['inc', '料金に含まれるもの', 'chk', ['骨つぼ', '骨つぼのカバー', 'お花', 'お骨上げ（拾骨）', '休日・夜間の追加なし'], 0, ''],
    ['bone', 'お骨', 'sel', ['お返しします', 'お返ししません（合同で供養）'], 1, '']],
  sitter: [
    ['once', '1回の料金（税込）', 'yen', '', 1, 'fee'], ['total', 'ご希望の日程での合計（税込）', 'yen', '', 1, 'fee'],
    ['trans', '交通費', 'sel', ['料金に含みます', '別にかかります', 'かかりません'], 1, 'fee'],
    ['mdate', '事前の打ち合わせ（日にち）', 'date', '', 1, 'when'], ['mtime', '打ち合わせの時刻', 'time', '', 1, 'when'],
    ['key', '鍵の受け渡し', 'sel', ['打ち合わせのときに手渡し', '相談して決めます'], 0, ''],
    ['inc', 'できるお世話', 'chk', ['ごはん', 'トイレ', 'お散歩', 'お薬', 'お部屋の掃除', '写真つきの報告'], 0, '']],
  trainer: [
    ['first', '初回の内容', 'sel', ['カウンセリング', '体験レッスン', '通常のレッスン'], 1, 'fee'],
    ['price', '初回の料金（税込）', 'yen', '', 1, 'fee'],
    ['trip', '出張費', 'sel', ['料金に含みます', '別にかかります', '教室なのでかかりません'], 1, 'fee'],
    ['join', '入会金', 'sel', ['かかりません', 'かかります'], 1, 'fee'], ['joinyen', '入会金（かかるとき）', 'yen', '', 0, 'fee'],
    ['date', '日にち', 'date', '', 1, 'when'], ['time', '時刻', 'time', '', 1, 'when'],
    ['len', '1回の時間', 'sel', ['30分', '45分', '60分', '90分', '120分'], 0, '']],
  rojin: [
    ['accept', '受け入れ', 'sel', ['受け入れできます', '見学のあとに決めます'], 1, ''],
    ['date', '見学できる日', 'date', '', 1, 'when'], ['time', '見学の時刻', 'time', '', 1, 'when'],
    ['entry', '入居金（税込）', 'yen', '', 0, 'fee'], ['month', '月額（税込）', 'yen', '', 1, 'fee'],
    ['med', '医療費（病院の費用）', 'sel', ['月額に含みます', '別にかかります'], 1, 'fee'],
    ['inc', 'できること', 'chk', ['寝たきりの子のお世話', '夜鳴き・認知症の子', 'お薬', '通院の付き添い', '看取りまで', '面会', '送迎'], 0, '']],
  trim: [
    ['price', 'ご希望のメニューの料金（税込）', 'yen', '', 1, 'fee'],
    ['date', '日にち', 'date', '', 1, 'when'], ['time', '時刻', 'time', '', 1, 'when'],
    ['len', 'かかる時間', 'sel', ['1時間ほど', '2時間ほど', '3時間ほど', '半日'], 0, ''],
    ['pick', '送迎', 'sel', ['あります（料金に含みます）', 'あります（別に料金）', 'ありません'], 0, ''],
    ['inc', '気をつけること', 'chk', ['シニアの子は休みながら', 'かむ子も相談できます', '持病のある子は事前に相談'], 0, '']],
  hotel: [
    ['night', '1泊の料金（税込）', 'yen', '', 1, 'fee'], ['total', 'ご希望の日程での合計（税込）', 'yen', '', 1, 'fee'],
    ['in', 'お預かりの時刻', 'time', '', 1, 'when'], ['out', 'お迎えの時刻', 'time', '', 1, 'when'],
    ['need', '当日ご用意いただくもの', 'chk', ['混合ワクチンの証明', '狂犬病予防注射の証明（犬）', 'ノミ・ダニ予防', 'いつものごはん'], 0, ''],
    ['inc', 'お預かりの内容', 'chk', ['お散歩', 'ケージから出して遊ぶ時間', 'カメラで見られる', '夜もスタッフがいる', 'お薬'], 0, ''],
    ['pick', '送迎', 'sel', ['あります（料金に含みます）', 'あります（別に料金）', 'ありません'], 0, '']],
  detective: [
    ['plan', 'プラン', 'sel', ['1日', '3日', '5日', '7日', '相談して決めます'], 1, 'fee'],
    ['price', 'プランの料金（税込）', 'yen', '', 1, 'fee'],
    ['date', '動ける日', 'date', '', 1, 'when'], ['time', '動ける時刻', 'time', '', 1, 'when'],
    ['inc', '料金に含まれるもの', 'chk', ['チラシ作り', 'チラシ配り', '捕獲器', '夜の捜索', '交通費'], 0, '']]
};
var FR_OK = [['yes', 'ご希望どおりお受けできます'], ['alt', '日時を変えればお受けできます'], ['no', '今回はお受けできません']];
function frLines_(rep) { return rep.lines && rep.lines.length ? rep.lines.map(function (x) { return '■ ' + x[0] + '：' + x[1]; }).join('\n') : '■ 日時：' + rep.when + '\n■ 料金：' + rep.fee; }
function frYen_(v) { var n = Number(String(v || '').replace(/[^\d]/g, '')); return n ? n.toLocaleString('ja-JP') + '円' : ''; }
function frDay_(v) { var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(v || '')); if (!m) return ''; var d = new Date(+m[1], +m[2] - 1, +m[3]); return (+m[2]) + '月' + (+m[3]) + '日（' + '日月火水木金土'.charAt(d.getDay()) + '）'; }
// 入った値から、飼い主さまに見せる行（[見出し, 値]）と日時・料金のまとめを作る
function frCollect_(cat, q) {
  var lines = [], when = [], fee = [], miss = [];
  (FAC_FORM[cat] || []).forEach(function (x) {
    var k = x[0], lab = x[1], t = x[2], v = '';
    if (t === 'chk') v = (x[3] || []).filter(function (o, i) { return q['f_' + k + '_' + i] === '1'; }).join('・');
    else if (t === 'yen') v = frYen_(q['f_' + k]);
    else if (t === 'date') v = frDay_(q['f_' + k]);
    else if (t === 'time') v = FR_TIMES.indexOf(String(q['f_' + k] || '')) >= 0 ? q['f_' + k] : '';
    else if (t === 'sel') v = (x[3] || []).indexOf(q['f_' + k]) >= 0 ? q['f_' + k] : '';
    if (!v) { if (x[4]) miss.push(lab); return; }
    lines.push([lab, v]);
    if (x[5] === 'when') when.push(t === 'time' && x[1].indexOf('時刻') < 0 ? lab + ' ' + v : v);
    else if (x[5] === 'fee') fee.push(t === 'yen' || t === 'sel' && /料金|費/.test(lab) ? lab.replace(/（.*?）/g, '') + '：' + v : v);
  });
  return { lines: lines, when: when.join(' '), fee: fee.join('、'), miss: miss };
}
function frField_(x, prev) {
  var k = x[0], lab = x[1] + (x[4] || /）$/.test(x[1]) ? '' : '（あれば）'), t = x[2], id = 'f_' + k, pv = (prev && prev[k]) || '';
  if (t === 'chk') return '<fieldset style="border:0;padding:0;margin:14px 0 0"><legend style="font-weight:700;margin-bottom:4px">' + esc_(x[1]) + '（あてはまるものを全部）</legend>' +
    (x[3] || []).map(function (o, i) { var n = id + '_' + i; return '<label for="' + n + '" style="display:flex;gap:8px;align-items:center;font-weight:400;margin:6px 0"><input type="checkbox" id="' + n + '" name="' + n + '" value="1" style="width:auto;margin:0"' + (pv.indexOf(o) >= 0 ? ' checked' : '') + '>' + esc_(o) + '</label>'; }).join('') + '</fieldset>';
  var ctl;
  if (t === 'sel' || t === 'time') ctl = '<select id="' + id + '" name="' + id + '"><option value="">えらんでください</option>' + (t === 'time' ? FR_TIMES : x[3]).map(function (o) { return '<option' + (o === pv ? ' selected' : '') + '>' + esc_(o) + '</option>'; }).join('') + '</select>';
  else if (t === 'yen') ctl = '<div style="display:flex;align-items:center;gap:6px"><input id="' + id + '" name="' + id + '" inputmode="numeric" pattern="[0-9,]*" maxlength="9" placeholder="数字だけ" value="' + esc_(String(pv).replace(/[^\d]/g, '')) + '" style="margin:0"><span>円</span></div>';
  else ctl = '<input type="date" id="' + id + '" name="' + id + '">';
  return '<label for="' + id + '">' + esc_(lab) + '</label>' + ctl;
}

// 施設の返事のページ（a=freply）
function facReplyPage_(q) {
  if (!q.id || q.k !== sign_(q.id + ':freply')) return page_('リンクが正しくありません', '<p>届いたメールのリンクから、もう一度開いてください。</p>');
  var f = freqFind_(q.id);
  if (!f) return page_('見つかりません', '<p>このお問い合わせは見つかりませんでした。</p>');
  var d = f.data, st = d['結果'], cat = facCatKey_(d['分野']);
  if (st === FREQ_ST.DONE) return page_('申込みは確定しています', '<p>確定のメールをご確認ください。</p>');
  var cond = '<div class="box">' + nl2br_(esc_('受付番号：' + d['受付番号'] + '\n\n' + freqStrip_(d['内容']))) + '</div>';
  var notice = '';
  if (q.go === '1') {
    var okv = FR_OK.map(function (x) { return x[0]; }).indexOf(q.ok) >= 0 ? q.ok : '', ok = okv === 'yes' || okv === 'alt', msg = clip_(q.msg, 200).trim();
    var got = frCollect_(cat, q);
    if (!okv) notice = 'お受けできるかを選んでください。';
    else if (ok && got.miss.length) notice = '次を入れてください：' + got.miss.join('・');
    else if (freqContactIn_(msg)) notice = 'ひとことに電話番号・メールアドレス・URLは書かずにお送りください（ご連絡はこのサイトを通してお届けします。申込みが確定したら、飼い主さまのご連絡先をお知らせします）。';
    else {
      var vals = {}; got.lines.forEach(function (x) { vals[x[0]] = x[1]; });
      var rep = { ok: ok, alt: okv === 'alt', when: got.when, fee: got.fee, lines: ok ? got.lines : [], msg: msg, at: new Date().toISOString(), v: vals };
      freqSet_(f, '返事JSON', JSON.stringify(rep)); freqSet_(f, '結果', ok ? FREQ_ST.REPLIED : FREQ_ST.NO);
      var test = d['テスト'] === '○', to = test ? adminEmail_() : d['メール'];
      var detail = rep.lines.map(function (x) { return '■ ' + x[0] + '：' + x[1]; }).join('\n');
      MailApp.sendEmail({ to: to, name: FAC_SITE_NAME,
        subject: (test ? '[テスト] ' : '') + '【' + FAC_SITE_NAME + '】' + d['施設'] + ' からお返事が届きました（' + d['受付番号'] + '）',
        body: d['お名前'] + ' 様\n\n' + d['施設'] + ' から、お問い合わせへのお返事が届きました。\n\n' +
          (ok ? (rep.alt ? '※ご希望の日時ではなく、次の日時ならお受けできるとのお返事です。\n' : '') + detail + (msg ? '\n■ ひとこと：' + msg : '') +
            '\n\nこの内容でよければ、下のページで「この内容で申し込む」を押してください。押した時点で申込みが確定し、' + d['施設'] + ' にお名前とメールアドレスをお知らせします。\n' + fchooseUrl_(d['受付番号']) +
            '\n\n※料金は施設のお返事のままです。当日の内容で変わることがあります。お支払いは当日、' + d['施設'] + ' に直接お願いします。'
            : '残念ながら、今回はお受けできないとのお返事でした。' + (msg ? '\n■ ひとこと：' + msg : '') + '\n\nほかの施設は、一覧からお探しいただけます。\nhttps://pet.shiokonbu.com/') +
          '\n\n――――――――――\nこのメールへのご返信は、' + FAC_SITE_NAME + 'の運営者に届きます。\n' + FAC_SITE_NAME });
      try { notifyAdmin_('[施設の返事] ' + d['施設'], d['受付番号'] + ' ' + (ok ? '受けられる\n' + detail : '受けられない') + (msg ? '\n' + msg : '')); } catch (err) {}
      return page_('お返事をお送りしました', '<p>飼い主さまにお届けしました。' + (ok ? '飼い主さまが申し込むと、確定のメールでお名前とメールアドレスをお知らせします。' : 'ご確認ありがとうございました。') + '</p>' + cond);
    }
  }
  var prev = freqReply_(f) || {}, pv = prev.v || {}, byKey = {};
  (FAC_FORM[cat] || []).forEach(function (x) { byKey[x[0]] = pv[x[1]] || ''; });
  var okSel = prev.ok === false ? 'no' : prev.alt ? 'alt' : prev.ok ? 'yes' : '';
  return page_('空き状況と料金のお返事', (notice ? '<p class="note"><b>' + esc_(notice) + '</b></p>' : '') + cond +
    '<form method="get" action="' + esc_(linkBase_()) + '" target="_top">' + hidden_('a', 'freply') + hidden_('id', q.id) + hidden_('k', q.k) + hidden_('go', '1') +
    '<label for="fr_ok">お受けできますか</label><select id="fr_ok" name="ok"><option value="">えらんでください</option>' + FR_OK.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === okSel ? ' selected' : '') + '>' + esc_(x[1]) + '</option>'; }).join('') + '</select>' +
    '<p class="note">今回はお受けできないときは、ここだけ選んで送ってください。</p>' +
    (FAC_FORM[cat] || []).map(function (x) { return frField_(x, byKey); }).join('') +
    '<label for="fr_msg">ひとこと（あれば）</label><textarea id="fr_msg" name="msg" maxlength="200" placeholder="例：当日は首輪を外してお待ちください">' + esc_(prev.msg || '') + '</textarea>' +
    '<p class="note">電話番号・メールアドレス・URLは書かないでください。申込みが確定したら、飼い主さまのご連絡先をお知らせします。</p>' +
    '<button type="submit">この内容で返事する</button></form>');
}

// 飼い主さまが申し込むページ（a=fchoose）
function facChoosePage_(q) {
  if (!q.id || q.k !== sign_(q.id + ':fchoose')) return page_('リンクが正しくありません', '<p>届いたメールのリンクから、もう一度開いてください。</p>');
  var f = freqFind_(q.id), rep = f && freqReply_(f);
  if (!f) return page_('見つかりません', '<p>このお問い合わせは見つかりませんでした。</p>');
  var d = f.data;
  if (d['結果'] === FREQ_ST.DONE) return page_('申込みは確定しています', '<p>' + esc_(d['施設']) + 'への申込みは確定しています。確定のメールをご確認ください。</p>');
  if (!rep || !rep.ok) return page_('まだ申し込めません', '<p>' + esc_(d['施設']) + 'からのお返事がまだないか、今回はお受けできないとのお返事です。</p>');
  var box = '<div class="box">■ 施設：' + esc_(d['施設']) + (rep.lines && rep.lines.length ? rep.lines.map(function (x) { return '<br>■ ' + esc_(x[0]) + '：' + esc_(x[1]); }).join('') : '<br>■ 日時：' + esc_(rep.when) + '<br>■ 料金：' + esc_(rep.fee)) + (rep.msg ? '<br>■ ひとこと：' + esc_(rep.msg) : '') + '<br>■ お支払い：当日、' + esc_(d['施設']) + 'に直接</div>';
  if (q.go === '1') {
    freqSet_(f, '結果', FREQ_ST.DONE); freqSet_(f, '確定日時', new Date());
    var test = d['テスト'] === '○', fac = facPartnerByName_(d['施設ID']);
    var facTo = test || !fac ? adminEmail_() : fac.email, ownTo = test ? adminEmail_() : d['メール'];
    MailApp.sendEmail({ to: facTo, name: FAC_SITE_NAME,
      subject: (test ? '[テスト] ' : '') + '【' + FAC_SITE_NAME + '】申込みが確定しました（' + d['受付番号'] + '）',
      body: d['施設'] + ' ご担当者さま\n\n飼い主さまが、お返事の内容で申し込みました。\n\n■ お名前：' + d['お名前'] + ' 様\n■ メール：' + d['メール'] +
        '\n' + frLines_(rep) + '\n\n' + freqStrip_(d['内容']) +
        '\n\nお名前・メールアドレスは、この申込みのご連絡のためだけにお使いください。\n――――――――――\n' + FAC_SITE_NAME });
    MailApp.sendEmail({ to: ownTo, name: FAC_SITE_NAME,
      subject: '【' + FAC_SITE_NAME + '】' + d['施設'] + ' への申込みが確定しました',
      body: d['お名前'] + ' 様\n\n次の内容で申込みが確定しました。' + d['施設'] + ' から、このメールアドレスにご連絡があります。\n\n■ 受付番号：' + d['受付番号'] +
        '\n' + frLines_(rep) + '\n■ お支払い：当日、' + d['施設'] + ' に直接\n\n日時の変更・取り消しは、' + d['施設'] + ' からのご連絡にご返信ください。\n――――――――――\n' + FAC_SITE_NAME + '　https://pet.shiokonbu.com/' });
    try { notifyAdmin_('[施設の申込み確定] ' + d['施設'], d['受付番号'] + ' ' + d['お名前'] + ' 様 / ' + rep.when + ' / ' + rep.fee); } catch (err) {}
    return page_('申込みが確定しました', '<p>確定のメールをお送りしました。' + esc_(d['施設']) + 'からご連絡があります。</p>' + box);
  }
  return page_('この内容で申し込みますか？', box +
    '<p>押すと申込みが確定し、' + esc_(d['施設']) + 'にお名前とメールアドレスをお知らせします。</p>' +
    '<form method="get" action="' + esc_(linkBase_()) + '" target="_top">' + hidden_('a', 'fchoose') + hidden_('id', q.id) + hidden_('k', q.k) + hidden_('go', '1') +
    '<button type="submit">この内容で申し込む</button></form>');
}
// 施設ID から提携先（受付中○）を引く（分野は問わない。確定の連絡先に使う）
function facPartnerByName_(fid) {
  var sh = ensureSheet_(SpreadsheetApp.getActive(), '施設の提携先', ['分野', 'ID', '名前', 'メール', '受付中', 'メモ']);
  if (sh.getLastRow() < 2) return null;
  var v = sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues();
  for (var i = 0; i < v.length; i++) if (String(v[i][1]).trim() === String(fid)) return /@/.test(v[i][3]) ? { name: String(v[i][2]), email: String(v[i][3]).trim() } : null;
  return null;
}

/* ───────── 提携していない会社・施設への問い合わせ（2026-12-02 Nori「そうしよう！」「しつけもシッターも霊園も探偵もトリミングも全部そうして。公式サイトへの動線はなくして、裏側では持っておいて」） ─────────
   提携していない会社（タクシー）・施設（しつけ・シッター・霊園・探偵・トリミングなど）にも、このサイトから当サイトのメールで問い合わせを届ける。
   ① 飼い主さまがカードの「このサイトから問い合わせる」で、お名前・メールを入れて同意する（kind=ext_ask）
   ② 会社には1通だけ：日時・場所（町名まで）・ペットなどの条件だけ（お名前・連絡先は伏せる）。返事は「お受けできる／お受けできない」のボタン、
      最後に「今後も受け取る／今後は受け取らない」。止めた会社には二度と送らない（「送り先（提携していない会社）」タブの「受け取り」が「止める」）。
   ③ 「お受けできる」→ 飼い主さまにメール。飼い主さまが a=xchoose で「この会社に申し込む」を押したときだけ、お名前と連絡先を会社に伝える（その画面に「この会社にお伝えします」）
   ④ 返事の期限（EXT_WAIT_H）までに返事がない・お受けできないときは、ほかの会社（ページで一緒に出ていた候補）を「この会社にも聞く」の1タップで案内する（勝手には送らない）
   ⑤ 送った・受けた・断った・返事なし・申込みを会社ごとに数える（「送客の数」タブ。extTally）。あとで会社に実績を見せる（Nori の「先に送客、あとから業者に来てもらう」の1歩目）
   送り先のメールは非公開のDB（pet-db の tools/ext_sendlist.py）から「送り先（提携していない会社）」タブに入れる。リポジトリ（公開）には書かない。
   送るのは飼い主さまが申し込んだときだけ・その会社に1通（一斉の案内はしない）。時間帯と1日の上限はなし（Nori 2026-12-02「時間や上限はなくていい」）。
   メールの送信枠（MailApp の1日の残り）が尽きたときだけ待たせ、翌日に送る。連絡しない相手（EXT_NEVER）には送らない・
   返事のない会社には EXT_NOREPLY_MAX 回まで（それより多くは送らない）。
   EXT_LIVE が false のあいだは、会社あてのメールは全部運営者に届く（本物の会社には送らない。Nori さんが全文を見て「送って」と言ったら true にする）。 */
var EXT_LIVE = true;  // Nori 2026-12-02 決定カード「送って（申し込み時）」
var EXT_DAILY = 0;           // 1日に会社へ送る数の上限（0＝上限なし。Nori 2026-12-02「時間や上限はなくていい」）
var EXT_NOREPLY_MAX = 2;     // 一度も返事のない会社に、続けて送るのはここまで（「今後も受け取る」を押した会社は除く）
var EXT_HOURS = null;        // 送る時間（null＝いつでもすぐ送る。前は [9, 18]）
var EXT_NEVER = ['T138', 'TC070', 'Bande', 'バンデ']; // 連絡しない相手（pet-db の data/contacts/do_not_contact.json と同じ。Nori 2026-11-22）
var EXT_CATS = { taxi: 'ペットタクシー', sougi: '火葬・霊園', trainer: 'しつけ・トレーニング', sitter: 'ペットシッター', trim: 'トリミング', detective: 'ペット探偵', rojin: '老犬ホーム', hotel: 'ペットホテル' };
// 返事を待つ時間（送ってから）。2時間では、メールを1日に1回見る小さなお店は間に合わない（2026-12-30 Nori「受理返答率が異様に低い」→ 決定カード「A〜D全部やる」）。
// タクシー・ホテルは利用の1時間前で打ち切る（extCreateLocked_）。夜と朝早くは extDayDue_ が翌朝10時まで延ばす。
var EXT_WAIT_H = { taxi: 24, sougi: 6, detective: 6, sitter: 48, trainer: 48, trim: 48, rojin: 72, hotel: 24 };
var EXT_ASK = { // 会社にお願いすること（お受けできるときに、わかれば書いてほしいこと）
  taxi: { word: 'ペットタクシー', fee: 'この内容での料金（税込）', when: 'お迎えにうかがえる時刻' },
  sougi: { word: '火葬・葬儀', fee: 'この体重での料金（税込）', when: 'お受けできる日時' },
  trainer: { word: 'しつけ・トレーニング', fee: '初回の料金（税込）', when: '初回の日時' },
  sitter: { word: 'ペットシッター', fee: 'ご希望の日程での合計（税込）', when: '事前の打ち合わせの候補日' },
  trim: { word: 'トリミング', fee: 'ご希望のメニューの料金（税込）', when: '空いている日時' },
  detective: { word: 'ペット探偵', fee: 'プランの料金（税込）', when: '動ける日時' },
  rojin: { word: '老犬ホーム', fee: '入居金と月額（税込）', when: '見学できる日' },
  hotel: { word: 'ペットホテル', fee: 'ご希望の日程での合計（税込）', when: 'お預かり・お迎えの時刻' }
};
// タクシーの条件の行（index.html の extFields と同じキー）。from・to は会社への最初のメールでは町名までにする
var EXT_TAXI_ROWS = [['🕙', '日時', ['when']], ['📍', 'お迎え', ['from']], ['🏁', '行き先', ['to']], ['🔁', '片道・往復', ['trip']], ['🐾', 'ペット', ['pets']], ['👤', '一緒に乗る方', ['riders']], ['🧳', 'ケージ・荷物', ['cage']], ['📝', 'そのほか', ['memo']]];
var XLIST_COLS = ['分野', 'ID', '名前', 'メール', '受け取り', '変えた日時', 'メモ', 'フォーム'];
// メールがなくフォームだけの会社（2026-12-03 Nori「僕の手がかからないならおくりたい」）：運営者に「フォームで送る」のメールが届き、Mac の AI が公式サイトのフォームに入れる。
// 画像の確認（CAPTCHA）が出たら送らずに xformng のリンクを開く → その会社は「フォーム不可」になり、飼い主さまにはほかの候補を案内する。
var EXT_FORM_LAG_H = 2; // フォームは手で入れるので、メールより届くのが遅れる分（時間）
var XREQ_COLS = ['受付日時', '受付番号', '分野', '会社ID', '会社', 'お名前', 'メール', '電話', '内容', '項目JSON', 'ページ', 'テスト', '結果', '送信日時', '返事の期限', '返事JSON', 'ほかの候補', '確定日時', 'もとの受付番号', '送信確認', '利用開始時刻', '連絡先送信確認'];
var XREQ_ST = { QUEUE: '送る時間待ち', MANUAL: '送り先の確認中', SENDING: '送信中', UNKNOWN: '送信未確認', WAIT: '返事待ち', YES: 'お受けできる', NO: 'お受けできない', NONE: '返事なし', DONE: '申込み', CHOICE_PENDING: '申込みの送信確認中', CHOICE_UNKNOWN: '申込みの送信未確認', SKIP: '送らなかった' };
var XTALLY_COLS = ['分野', 'ID', '会社', '送った', 'お受けできる', 'お受けできない', '返事なし', '申込み', '最後に送った日', '受け取り'];

function extBrand_(cat) { return cat === 'taxi' ? CONFIG.SERVICE_NAME : FAC_SITE_NAME; }
function xlistSheet_() { return ensureSheet_(SpreadsheetApp.getActive(), '送り先（提携していない会社）', XLIST_COLS); }
function xreqSheet_() {
  var sh = ensureSheet_(SpreadsheetApp.getActive(), '提携していない会社への問い合わせ', XREQ_COLS);
  var n = sh.getLastColumn(), headers = sh.getRange(1, 1, 1, n).getValues()[0];
  XREQ_COLS.slice(-3).forEach(function (h) {
    if (headers.indexOf(h) < 0) { if (n >= sh.getMaxColumns()) sh.insertColumnAfter(n); sh.getRange(1, ++n).setValue(h); }
  });
  return sh;
}
function extHasDispatch_(r) {
  return !!r['送信日時'] && /^(email|manual)$/.test(String(r['送信確認'] || ''));
}
function extProvenReply_(r) {
  return !!r['返事JSON'] && [XREQ_ST.YES, XREQ_ST.NO, XREQ_ST.DONE, XREQ_ST.CHOICE_PENDING, XREQ_ST.CHOICE_UNKNOWN].indexOf(r['結果']) >= 0;
}
function extWithLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try { return fn(); } finally { try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); } }
}
// 希望日の最初の日・時刻だけを読む。日付だけなら当日の終わりを上限とし、急ぎの案内に切り替える。
function extHotelTime_(fv, now) {
  var raw = String(fv.days || '').normalize('NFKC').trim(), j = new Date(now.getTime() + 9 * 3600e3);
  var m = raw.match(/^(?:(\d{4})[年/.-])?(\d{1,2})[月/.-](\d{1,2})日?(.*)$/);
  var relative = raw.match(/^(今日|本日|当日|明日|あす)(.*)$/);
  var start = new Date(Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate()));
  var day = start, extra = '';
  if (m) {
    var year = m[1] ? Number(m[1]) : j.getUTCFullYear(), month = Number(m[2]) - 1, date = Number(m[3]);
    day = new Date(Date.UTC(year, month, date));
    if (day.getUTCMonth() !== month || day.getUTCDate() !== date) return 0;
    if (!m[1] && j.getUTCMonth() === 11 && month === 0) day = new Date(Date.UTC(year + 1, month, date));
    extra = m[4];
  } else if (relative) {
    day = new Date(start.getTime() + (/^(明日|あす)$/.test(relative[1]) ? 864e5 : 0)); extra = relative[2];
  } else return 0;
  var time = extra.match(/^\s*(?:\([月火水木金土日](?:曜(?:日)?)?\)\s*)?(?:の\s*)?(午前|午後)?\s*(\d{1,2})(?:[:：](\d{2})|時\s*(?:(\d{1,2})分|(半))?)/);
  var h = time ? Number(time[2]) : 24, mm = time ? (time[5] ? 30 : Number(time[3] || time[4] || 0)) : 0;
  if (time && time[1]) h = h % 12 + (time[1] === '午後' ? 12 : 0);
  if (h > 24 || mm > 59 || (h === 24 && mm)) return 0;
  return day.getTime() + h * 3600e3 + mm * 60e3 - 9 * 3600e3;
}

function xrows_(sh) {
  var n = sh.getLastRow(); if (n < 2) return { head: sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0], rows: [] };
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0], v = sh.getRange(2, 1, n - 1, head.length).getValues();
  return { head: head, rows: v.map(function (r, i) { var d = { _row: i + 2 }; head.forEach(function (h, k) { d[h] = r[k]; }); return d; }) };
}
function xset_(sh, head, row, col, val) { var k = head.indexOf(col); if (k >= 0) sh.getRange(row, k + 1).setValue(val); }
var EXT_NEVER_HOSTS = ['bande.jellybean.jp']; // 連絡しない相手のドメイン（別の名前の店でも、宛先・フォームがここなら送らない。2026-12-04 goodone 船橋習志野店）
function extNeverHost_(addr) { var h = String(addr || '').toLowerCase().replace(/^.*@/, '').replace(/^https?:\/\//, '').replace(/[\/:?#].*$/, '').replace(/^www\./, ''); return !!h && EXT_NEVER_HOSTS.some(function (n) { return h === n || h.slice(-n.length - 1) === '.' + n; }); }
// 間違った店舗・サービスを参照していたホテルの古い掲載ID。別分野・公式サイトのドメインは止めない。
function extWrongHotel_(fid) { return ['phccea927', 'phce14fb8', 'phcfc42e2', 'phd1e7fdf7', 'phta952280', 'pht70cf5c2', 'pht0efd859', 'pht56123ee', 'pht8ae2b58', 'phc205', 'pht59996aa', 'pht5c5c0f2', 'ph-ht194', 'phdef64e94', 'ph-st0282', 'ph-st0918', 'phc040', 'phc100', 'phk9f7ffa', 'phtc7dce6a', 'phtf279a4f', 'pht8ec1c3b', 'ph-ht031', 'ph-ht276', 'phnk067', 'phke6d40d', 'phnk099', 'phk8160b0', 'phkbbf1db'].indexOf(String(fid).toLowerCase()) >= 0; }
function extNever_(cat, fid, name, mail, form) { return (cat === 'hotel' && extWrongHotel_(fid)) || extNeverHost_(mail) || extNeverHost_(form) || EXT_NEVER.some(function (x) { return x === fid || String(name || '').indexOf(x) >= 0; }); }
// 送り先：提携していない会社のメール（止めた会社・連絡しない相手は null）
// fname を渡したときは、送り先のタブにまだ行のない会社も「送り先をさがして送る」（find）で返す（Nori 2026-12-04「全部出して」）。
// その会社には Mac の AI が公式サイトからメールかフォームを見つけて送り、見つけた送り先をタブに足す。
function extTarget_(cat, fid, fname) {
  var x = xrows_(xlistSheet_()), hit = false;
  for (var i = 0; i < x.rows.length; i++) {
    var r = x.rows[i];
    if (String(r['分野']).trim() !== cat || String(r['ID']).trim() !== fid) continue;
    hit = true;
    var mail = String(r['メール']).trim(), form = String(r['フォーム'] || '').trim(), okMail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail), okForm = /^https?:\/\/\S+$/.test(form);
    if (/^(止める|フォーム不可|×)$/.test(String(r['受け取り']).trim()) || extNever_(cat, fid, r['名前'], mail, form)) return null;
    // 行はあるのに宛先が空の会社も、行き止まりにせず「送り先をさがして送る」に回す（Nori 2026-12-23「申し込みが受け付けられない状態を撲滅」）
    if (!okMail && !okForm) return { name: String(r['名前']).trim() || clip_(fname || '', 80).trim() || fid, email: '', form: '', find: true, keep: false, row: r._row, version: String(r['変えた日時'] || '') };
    return { name: String(r['名前']).trim(), email: okMail ? mail : '', form: okMail ? '' : form, keep: String(r['受け取り']).trim() === '受け取る', row: r._row, version: String(r['変えた日時'] || '') };
  }
  if (!hit && fname && !extNever_(cat, fid, fname)) return { name: clip_(fname, 80).trim() || fid, email: '', form: '', find: true, keep: false, row: 0 };
  return null;
}
function extIsPartner_(cat, fid) {
  if (cat === 'taxi') { for (var k in CONFIG.OPEN_PARTNERS) if (CONFIG.OPEN_PARTNERS[k] === fid) return true; return false; }
  return !!facPartner_(cat, fid);
}
function xUrl_(a, id, extra) { return linkBase_() + '?a=' + a + '&id=' + encodeURIComponent(id) + (extra || '') + '&k=' + sign_(id + ':' + a + (extra || '')); }
function xOptUrl_(cat, fid, v) { var s = cat + ':' + fid; return linkBase_() + '?a=xopt&c=' + encodeURIComponent(cat) + '&f=' + encodeURIComponent(fid) + '&v=' + v + '&k=' + sign_(s + ':xopt:' + v); }
function jstNow_() { return new Date(Date.now() + 9 * 3600e3); } // 日本時間の時・日付を見るため（getUTC* で読む）
function extInHours_(d) { if (!EXT_HOURS) return true; var h = new Date(d.getTime() + 9 * 3600e3).getUTCHours(); return h >= EXT_HOURS[0] && h < EXT_HOURS[1]; }
// 次に送れる時刻（いまが送る時間なら、いま）
function extNextSend_(d) {
  if (extInHours_(d)) return d;
  var j = new Date(d.getTime() + 9 * 3600e3), h = j.getUTCHours();
  var day = Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate()) + (h >= EXT_HOURS[1] ? 864e5 : 0);
  return new Date(day + EXT_HOURS[0] * 3600e3 - 9 * 3600e3);
}
// メールの送信枠が残っているか（運営者への連絡の分 CONFIG.MAIL_RESERVE はあけておく）
function extQuotaOk_() { try { return MailApp.getRemainingDailyQuota() > (CONFIG.MAIL_RESERVE || 5) + 2; } catch (e) { return true; } }
function extFmt_(d) { return Utilities.formatDate(d, 'Asia/Tokyo', 'M月d日 H:mm'); }
// 住所を町名までにする（番地・建物・郵便番号を外す）。最初のメールで会社に伝えるのはここまで
function townOf_(a) {
  var s = String(a || '').replace(/〒?\s*\d{3}[-‐ー−]?\d{4}\s*/, '').replace(/^日本、?/, '').trim();
  s = s.replace(/[0-9０-９].*$/, '').replace(/[一二三四五六七八九十〇]+(丁目|番地?|号).*$/, '').replace(/[\s　,、]+$/, '');
  return s || String(a || '').slice(0, 12);
}
function extRows_(cat, fv, full) {
  if (cat === 'taxi') return EXT_TAXI_ROWS.map(function (x) {
    var v = x[2].map(function (k) { return k === 'from' || k === 'to' ? (full ? fv[k] : townOf_(fv[k])) : fv[k]; }).filter(Boolean).join('・');
    return [x[0], x[1], v];
  }).filter(function (x) { return x[2]; });
  return facRows_(cat, fv).map(function (x) { return x[1] === '場所' || x[1] === '訪問先' || x[1] === 'お住まい' || x[1] === 'いなくなった場所' ? [x[0], x[1], full ? x[2] : townOf_(x[2])] : x; });
}
function extSubject_(cat, fv, id) {
  var rows = extRows_(cat, fv, false).slice(0, 2).map(function (x) { return x[2]; }).join('｜');
  return '【' + (EXT_ASK[cat] || {}).word + 'のご相談】' + (rows ? rows + ' ' : '') + '（受付 ' + id + '）';
}
var EXT_FEE_LINE = 'いまは費用はかかりません。今後費用をいただく形にする場合は、少なくとも30日前にご連絡いたします。続けてご利用いただくかどうかは、その時点でご判断いただけます。';

// 会社あての最初のメール（1通で完結。返事も「今後」もボタンだけ）
// はじめて当サイトを知る会社が、驚いたり怪しんだりしないように：だれが・なぜ届いたか・義務も費用もない・お金や暗証番号は聞かない・運営者のページ（Nori 2026-12-02）
function extAbout_(cat) {
  return [
    ['🔎', '当サイトは、各社が公開している情報をもとに事業者をご紹介しており、このメールも貴社が公開しているご連絡先にお送りしています。'],
    ['🙆', '掲載もお問い合わせの受け取りも無料です。お返事は任意で、会員登録やご契約も不要です。'],
    ['🔒', '当サイトから、パスワード・口座番号・お支払いをお願いすることはありません。ボタンの先は当サイトのページです。'],
    ['ℹ️', '運営者と掲載の基準\nhttps://pet.shiokonbu.com/about/']
  ];
}
// 会社あての最初のメール：文字だけ・短く・人のメールの形（2026-12-30 Nori「事業所に送ってるメールは、htmlじゃないほうがいいかもな」→ 決定カード「A〜D全部やる」）。
// 色つきのボタンは詐欺メールに見え、押されない。答えは「○／×」をこのメールに返信するだけ（extReadReplies_ が読み取る）。
function extMailText_(cat, t, id, fv, due) {
  var b = extBrand_(cat), m = EXT_ASK[cat], rows = extRows_(cat, fv, false);
  return t.name + ' ご担当者さま\n\n' +
    '突然のご連絡、失礼いたします。\n全国の' + m.word + 'の事業者をまとめて紹介しているサイト「' + b + '」の者です。\n貴社を見つけた飼い主さまから、次のご相談がありました。\n\n' +
    rows.map(function (x) { return '・' + x[1] + '：' + x[2]; }).join('\n') + '\n\n' +
    (t.form || t.find ? 'お受けいただけそうでしたら、ご返信ください。\n' : 'お受けいただけそうでしたら、このメールにそのままご返信ください。\n') +
    '「○ 4,500円」のように' + m.fee.replace(/（.*?）/g, '') + 'を添えるか、「×」の一言で大丈夫です。\n' +
    extFmt_(due) + 'ごろまでにいただけると、飼い主さまが助かります。\n' +
    '飼い主さまが貴社に決めたら、お名前' + (cat === 'taxi' ? '・くわしい住所' : '') + '・ご連絡先をお伝えします。\n\n' +
    'ご利用は無料で、お返事は任意です。お金や暗証番号をおうかがいすることはありません。\nお返事がなくても、こちらから重ねてご連絡することはありません。\n\n' +
    b + '\n運営者と掲載の基準\nhttps://pet.shiokonbu.com/about/\n受付番号 ' + id;
}

// kind=ext_ask：飼い主さまからの問い合わせを受ける
// 住所を町名までにする（郵便番号・番地・号・建物を外す。「（市）」の書き足しは残す）
function extTownS_(a) {
  var m = String(a || '').match(/^(.*?)(（[^（）]*）)?$/), x = m[1].replace(/〒?\s*\d{3}[-‐ー−]?\d{4}\s*/, '').replace(/[0-9０-９].*$/, '').replace(/[一二三四五六七八九十〇]+(丁目|番地?|号).*$/, '').replace(/付近$/, '').trim();
  return x + (m[2] || '');
}
// 似た事業者にもまとめて問い合わせる（Nori 2026-12-25「スーモみたいに、サブミットする前におすすめ類似事業者をサジェストして、一括で問い合わせ」）
// also＝[[会社ID, 名前], …]（最大 EXT_ALSO_MAX）。1社ずつ別の行・別のメール（会社には1通ずつ、ほかの会社の名前は出さない）。
// まとめた行は「もとの受付番号」に最初の行の番号を入れ、ほかの候補のご案内で同じ会社を二度出さない。飼い主さまへの受付のメールは1通にまとめる。
var EXT_ALSO_MAX = 4;
function validCalendarDate(raw) {
  // 月を省いた日付も確認する。泊数や「日間」の表記は対象外。
  if (/(?:^|[^\d泊])(?:00?|3[2-9]|[4-9]\d)日(?!間|ほど|程度|[くぐ]らい)/.test(raw)) return false;
  for (var match of raw.matchAll(/(?:(\d{4})[年/.-])?(\d{1,2})[月/.-](\d{1,2})/g)) {
    var month = Number(match[2]), day = Number(match[3]);
    // 年が未指定なら、うるう年の2月29日も候補に残す。
    var last = new Date(Date.UTC(Number(match[1] || 2000), month, 0)).getUTCDate();
    if (month < 1 || month > 12 || day < 1 || day > last) return false;
  }
  return true;
}
var EXT_DATE_RE = /(?:\d{1,2}[月/.-]\d{1,2}|(?:^|[^\d泊])\d{1,2}日(?!間|ほど|程度|[くぐ]らい)|[月火水木金土日]曜|今日|本日|明日|あす|明後日|今週|来週)/;
function extAsk_(p) {
  var also = [];
  try { also = JSON.parse(String(p.also || '[]')); } catch (e) { also = []; }
  if (!Array.isArray(also)) also = [];
  var seen = {}; seen[clip_(p.fid, 40)] = 1;
  also = also.map(function (a) { return Array.isArray(a) ? [clip_(a[0], 40).trim(), clip_(a[1], 80).trim()] : null; })
    .filter(function (a) { if (!a || !a[0] || seen[a[0]]) return false; seen[a[0]] = 1; return true; }).slice(0, EXT_ALSO_MAX);
  if (!also.length) return extAsk1_(p, null);
  var group = { root: '', done: [] }, first = extAsk1_(p, group), out = [{ fid: clip_(p.fid, 40), ok: !!first.ok, status: first.status || '', error: first.error || '' }];
  if (first.error === 'missing' || first.error === 'busy') return first;
  also.forEach(function (a) {
    var q = {}; Object.keys(p).forEach(function (k) { q[k] = p[k]; });
    q.fid = a[0]; q.fname = a[1]; q.text = String(p.text || '').split(String(p.fname || '\u0000')).join(a[1]);
    var r = extAsk1_(q, group);
    out.push({ fid: a[0], ok: !!r.ok, status: r.status || '', error: r.error || '' });
  });
  extReceiptGroup_(group);
  var oks = out.filter(function (x) { return x.ok; });
  if (!oks.length) return { ok: false, error: first.error || 'no_route', results: out };
  return { ok: true, id: group.root || first.id || '', status: first.ok ? first.status : oks[0].status, sent: oks.filter(function (x) { return x.status === 'sent'; }).length, count: oks.length, results: out };
}
function extAsk1_(p, group) {
  var cat = clip_(p.cat, 20), fid = clip_(p.fid, 40), name = clip_(p.name, 60).trim(), email = clip_(p.email, 120).trim(), tel = clip_(p.tel, 20).replace(/[^\d-]/g, '');
  PAGE_BRAND = extBrand_(cat);
  if (!EXT_CATS[cat] || !fid || !name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'missing' };
  if (cat === 'hotel' && extWrongHotel_(fid)) return { ok: false, error: 'no_route' };
  if (cat !== 'taxi' && extIsPartner_(cat, fid)) return facAsk_(p); // 提携している施設は今までの流れ
  if (cat === 'taxi' && extIsPartner_(cat, fid)) return { ok: false, error: 'partner' }; // 提携しているタクシーは、ふつうの問い合わせ（フォームの送信）で
  var fv = facFields_(p), t = extTarget_(cat, fid, cat === 'taxi' ? '' : p.fname);
  // 日にちが「未定」「年末年始」のままでは会社が答えられないので送らない（2026-12-30 決定カード「A〜D全部やる」。画面の facility-form.js でも止める）
  if ((cat === 'hotel' || cat === 'sitter') && (!EXT_DATE_RE.test(String(fv.days || '').normalize('NFKC')) || !validCalendarDate(String(fv.days || '').normalize('NFKC')))) return { ok: false, error: 'missing' };
  if (cat === 'taxi') ['from', 'to'].forEach(function (k) { if (fv[k]) fv[k] = extTownS_(fv[k]); }); // 会社には町名まで（番地は送らない）
  if (!t) return { ok: false, error: 'no_route' };
  t.fid = fid;
  var alts = String(p.alts || '').split(',').map(function (x) { return clip_(x, 40).trim(); }).filter(function (x) { return x && x !== fid; }).slice(0, 6);
  return extCreate_(cat, fid, t, { name: name, email: email, tel: tel, text: clip_(p.text, 3000), page: clip_(p.page, 200), fv: fv, alts: alts, from: group ? group.root : '', pickupAt: Number(p.pickup_at) || 0, group: group });
}
// まとめて問い合わせたときの、飼い主さまへの受付のメール（1通）
function extReceiptGroup_(group) {
  var rows = group.done;
  if (!rows.length) return;
  if (rows.length === 1) { extReceipt_(rows[0].r, rows[0].fv, rows[0].status, rows[0].due, rows[0].t); return; }
  var r0 = rows[0].r, cat = r0['分野'], b = extBrand_(cat), test = r0['テスト'] === '○', w = cat === 'taxi' ? '会社' : '施設';
  var list = rows.map(function (x) { return '・' + x.r['会社'] + '（受付番号 ' + x.r['受付番号'] + '）' + (x.status === 'sent' ? '：お送りしました' : '：受け付けました（送信できたらお知らせします）'); }).join('\n');
  try {
    MailApp.sendEmail({ to: test ? adminEmail_() : r0['メール'], name: b,
      subject: (test ? '[テスト] ' : '') + '【' + b + '】' + rows.length + 'つの' + w + 'にお問い合わせしました（' + r0['受付番号'] + '）',
      body: r0['お名前'] + ' 様\n\n同じ内容で、' + rows.length + 'つの' + w + 'にお問い合わせしました。\n' + list + '\n\nこれは予約確定ではありません。お申し込みを選ぶまで、お名前とご連絡先はお相手にお伝えしません。\n\n' +
        extRows_(cat, rows[0].fv, false).map(function (x) { return '■ ' + x[1] + '：' + x[2]; }).join('\n') +
        '\n\n■ このあと\n・「お受けできる」とお返事があった' + w + 'から、このメールアドレスにお知らせします。\n・お返事を見くらべて、申し込む' + w + 'を1つ選んでください。\n' +
        '\n――――――――――\nこのメールへのご返信は、' + b + 'の運営者に届きます。\n' + b + '　https://pet.shiokonbu.com/' });
  } catch (e) { try { notifyAdmin_('[受付メールの送信未確認]', r0['受付番号']); } catch (_) {} }
}
// 返事の期限が日本時間の21時〜10時に入るときは、翌朝10時（その日の朝なら当日10時）まで延ばす
function extDayDue_(d) {
  var h = Number(Utilities.formatDate(d, 'Asia/Tokyo', 'H'));
  if (h >= 10 && h < 21) return d;
  var day = new Date(d.getTime() + (h >= 21 ? 24 * 3600e3 : 0));
  var ten = new Date(Utilities.formatDate(day, 'Asia/Tokyo', "yyyy-MM-dd'T'10:00:00+09:00"));
  return ten > d ? ten : d;
}
// 2回続けて返事のない提携していない会社（extCreate_ がもう送らない会社）。候補カードでは後ろに回す（2026-12-21 策）
function extMutedIds_(cat) {
  var ck = 'xmute2_' + cat, c = CacheService.getScriptCache(), hit = c.get(ck);
  if (hit) return JSON.parse(hit);
  var by = {};
  xrows_(xreqSheet_()).rows.forEach(function (r) {
    if (r['分野'] !== cat || r['テスト'] === '○') return;
    var id = String(r['会社ID']), b = by[id] || (by[id] = { none: 0, replied: false });
    if (r['結果'] === XREQ_ST.NONE && extHasDispatch_(r)) b.none++;
    if ([XREQ_ST.YES, XREQ_ST.NO, XREQ_ST.DONE].indexOf(r['結果']) >= 0) b.replied = true;
  });
  var ids = Object.keys(by).filter(function (id) { return !by[id].replied && by[id].none >= EXT_NOREPLY_MAX; });
  c.put(ck, JSON.stringify(ids), 600);
  return ids;
}
function extCreate_(cat, fid, t, o) {
  return extWithLock_(function () { return extCreateLocked_(cat, fid, t, o); });
}
function extCreateLocked_(cat, fid, t, o) {
  var test = /^\s*テスト/.test(o.name) || o.email.toLowerCase() === String(adminEmail_()).toLowerCase();
  var sh = xreqSheet_(), x = xrows_(sh), now = new Date(), today = Utilities.formatDate(now, 'Asia/Tokyo', 'yyyyMMdd');
  if (o.from && x.rows.some(function (r) { return r['分野'] === cat && String(r['会社ID']) === fid && (r['もとの受付番号'] === o.from || r['受付番号'] === o.from); })) return { ok: false, error: 'already_received' };
  var mine = x.rows.filter(function (r) { return r['分野'] === cat && String(r['会社ID']) === fid && r['テスト'] !== '○'; });
  var replied = mine.some(extProvenReply_);
  if (!t.keep && !replied && mine.filter(function (r) { return r['結果'] === XREQ_ST.NONE && extHasDispatch_(r); }).length >= EXT_NOREPLY_MAX) return { ok: false, error: 'no_reply_company' };
  var sendAt = extNextSend_(now), lag = t.form || t.find ? EXT_FORM_LAG_H * 3600e3 : 0;
  var useAt = cat === 'taxi' ? o.pickupAt : cat === 'hotel' ? extHotelTime_(o.fv, now) : 0;
  if (cat === 'hotel' && o.useAt) useAt = o.useAt;
  var wait = (EXT_WAIT_H[cat] || 24) * 3600e3;
  if (cat === 'taxi' && useAt && useAt - sendAt.getTime() > 26 * 3600e3) wait = 24 * 3600e3;
  if (cat === 'hotel') {
    // 本日・24時間以内の急ぎのホテル依頼は一晩待ちにしない。
    if (useAt && useAt <= now.getTime() + 24 * 3600e3) wait = Math.min(wait, 2 * 3600e3);
  }
  var due = extDayDue_(new Date(sendAt.getTime() + lag + wait));
  if (cat === 'hotel' && wait === 2 * 3600e3) due = new Date(now.getTime() + wait);
  // 日付が未定（「未定」「年末年始」など）のホテル依頼は、翌日の10時まで返事を待つ（2時間では休みの日に返事が間に合わない。2026-12-27 長野の4施設）
  if (cat === 'hotel' && !useAt) due = new Date(Utilities.formatDate(new Date(now.getTime() + 24 * 3600e3), 'Asia/Tokyo', "yyyy-MM-dd'T'10:00:00+09:00"));
  if (useAt) due = new Date(Math.min(due.getTime(), useAt - 3600e3));
  if (due.getTime() < sendAt.getTime() + 30 * 60e3 + (cat === 'taxi' ? lag : 0)) return { ok: false, error: 'too_late' };
  var sentToday = x.rows.filter(function (r) { return extHasDispatch_(r) && Utilities.formatDate(new Date(r['送信日時']), 'Asia/Tokyo', 'yyyyMMdd') === today && r['テスト'] !== '○'; }).length;
  var prefix = 'X' + Utilities.formatDate(now, 'Asia/Tokyo', 'MMddHHmmss'), initial = Math.floor(Math.random() * 10), id = '';
  // 手作業の送信確認・台帳で読める既存の受付番号の形を保つ。枠が埋まったら記録・送信を始めない。
  for (var i = 0; i < 10; i++) {
    var candidate = prefix + ((initial + i) % 10);
    if (!x.rows.some(function (r) { return r['受付番号'] === candidate; })) { id = candidate; break; }
  }
  if (!id) return { ok: false, error: 'busy' };
  var queue = !extInHours_(now) || (!test && EXT_DAILY && sentToday >= EXT_DAILY) || !extQuotaOk_();
  var data = [now, id, cat, fid, t.name, o.name, o.email, o.tel, o.text, JSON.stringify(o.fv), o.page, test ? '○' : '', XREQ_ST.QUEUE,
    '', due, '', o.alts.join(','), '', o.from || '', '', useAt ? new Date(useAt) : '', ''];
  sh.appendRow(x.head.map(function (h) { var i = XREQ_COLS.indexOf(h); return i < 0 ? '' : data[i]; }));
  var r = { _row: sh.getLastRow() };
  XREQ_COLS.forEach(function (h, i) { r[h] = data[i]; });
  var status = queue ? 'queued' : extDispatch_(sh, x.head, r, t, o.fv, due);
  var alts = 0;
  if (o.group) { if (!o.group.root) o.group.root = id; o.group.done.push({ r: r, fv: o.fv, status: status, due: due, t: t }); }
  else alts = extReceipt_(r, o.fv, status, due, t);
  try { notifyAdmin_((test ? '[テスト] ' : '') + '[提携していない会社への問い合わせ] ' + t.name, id + ' ' + EXT_CATS[cat] + ' / ' + o.name + ' 様' + '\n\n' + o.text); } catch (err) {}
  return { ok: true, id: id, status: status, slow: !!t.find && status !== 'sent', alts: alts || 0, queued: status !== 'sent', send_at: status === 'sent' ? extFmt_(now) : null, due: status === 'sent' ? extFmt_(due) : null };
}
function extDispatch_(sh, head, r, t, fv, due) {
  // MailApp成功と記録の間で中断しても、未確認行を再送しない。
  xset_(sh, head, r._row, '結果', XREQ_ST.SENDING); SpreadsheetApp.flush();
  var status;
  try { status = extSendCompany_(r['分野'], t, r['受付番号'], fv, due, r['テスト'] === '○'); }
  catch (e) { status = 'unknown'; try { notifyAdmin_('[送信の確認が必要]', r['受付番号'] + ' の施設宛て送信の記録を確認してください。自動再送はしません。'); } catch (_) {} }
  if (status === 'sent') extRecordSent_(sh, head, r, 'email');
  else xset_(sh, head, r._row, '結果', status === 'manual' ? XREQ_ST.MANUAL : status === 'preview' ? XREQ_ST.SKIP : XREQ_ST.UNKNOWN);
  return status;
}
function extRecordSent_(sh, head, r, source) {
  xset_(sh, head, r._row, '送信日時', new Date());
  xset_(sh, head, r._row, '送信確認', source);
  xset_(sh, head, r._row, '結果', XREQ_ST.WAIT);
}
function extReceipt_(r, fv, status, due, t) {
  var cat = r['分野'], b = extBrand_(cat), test = r['テスト'] === '○', sent = status === 'sent', w = cat === 'taxi' ? '会社' : '施設', alts = 0;
  var intro = sent ? r['会社'] + ' にお問い合わせをお送りしました。' : 'お問い合わせを受け付けました。' +
    (status === 'unknown' || status === 'preview' ? '施設・会社に送信できたことは確認できていません。' : '施設・会社への送信が確認できたら、メールでお知らせします。');
  var next = sent ? '■ このあと\n・' + extFmt_(due) + 'ごろまでにお返事がないときは、ほかの候補をご案内します。\n・「お受けできる」とお返事があったら、このメールアドレスにお知らせします。\n'
    : t && t.find ? (function () { // 送り先をまだ確認中の会社：受付の時点で、ほかの候補を出す（2026-12-21 当日の依頼が、送れないと分かるまで9時間かかった）
        var alt = extAltText_(r, false); alts = (alt.match(/a=xmore/g) || []).length;
        return '\n■ ' + r['会社'] + ' について\n送り先を確認しているため、届くまで時間がかかることや、お送りできないことがあります。お急ぎのときは、ほかの' + w + 'にもあわせて聞いてみてください。\n' + alt + '\n';
      })()
    : (cat === 'hotel' ? '\nお急ぎの場合は、このメールの後の連絡を待たず、ほかの施設もお探しください。\n' + extAltText_(r, true) + '\n' : '');
  try {
    MailApp.sendEmail({ to: test ? adminEmail_() : r['メール'], name: b,
      subject: (test ? '[テスト] ' : '') + '【' + b + '】' + (sent ? r['会社'] + ' にお問い合わせをお送りしました' : 'お問い合わせを受け付けました') + '（' + r['受付番号'] + '）',
      body: r['お名前'] + ' 様\n\n' + intro + '\nこれは予約確定ではありません。お申し込みを選ぶまで、お名前とご連絡先はお相手にお伝えしません。\n\n' +
        extRows_(cat, fv, false).map(function (x) { return '■ ' + x[1] + '：' + x[2]; }).join('\n') + '\n\n' + next +
        '\n■ 受付番号：' + r['受付番号'] + '\n\n――――――――――\nこのメールへのご返信は、' + b + 'の運営者に届きます。\n' + b + '　https://pet.shiokonbu.com/' });
  } catch (e) { alts = 0; try { notifyAdmin_('[受付メールの送信未確認]', r['受付番号']); } catch (_) {} }
  return alts;
}
function extSendCompany_(cat, t, id, fv, due, test) {
  var live = EXT_LIVE && !test, b = extBrand_(cat);
  if (live && (t.form || t.find)) { extFormMail_(cat, t, id, extSubject_(cat, fv, id), extMailText_(cat, t, id, fv, due), 1, due); return 'manual'; }
  if (live && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(t.email || '')) || String(t.email).toLowerCase() === String(adminEmail_()).toLowerCase() ||
      String(t.email).toLowerCase() === String(CONFIG.FROM_EMAIL || '').toLowerCase())) return 'unknown';
  MailApp.sendEmail({ to: live ? t.email : adminEmail_(), name: b, replyTo: CONFIG.REPLY_TO || CONFIG.FROM_EMAIL,
    subject: (live ? '' : '[まだ送っていません：' + t.name + ' あて] ') + extSubject_(cat, fv, id),
    body: extMailText_(cat, t, id, fv, due) });
  return live ? 'sent' : 'preview';
}

// フォームだけの会社：運営者に「フォームで送る」を届ける（Mac の AI が入れる。門 tools/mon.py を通す）
function extRouteProof_(cat, fid, t) {
  return sign_(JSON.stringify([cat, fid, t.name, t.email || '', t.form || '', !!t.find, t.version || '']));
}
function extFormMail_(cat, t, id, subj, body, step, due) {
  var action = step === 2 ? 'xformdone' : 'xformsent';
  var extra = '&r=' + encodeURIComponent(extRouteProof_(cat, String(t.fid), t));
  MailApp.sendEmail({ to: adminEmail_(), name: extBrand_(cat),
    subject: '[送信先の確認] ' + t.name + '（' + id + '）',
    body: '送信先や受付状態は変わるため、このメールから直接送らないでください。送信の直前に下のページで現在の送り先を確かめ、門 mon.py を通してください。\n' +
      xUrl_(action, id, extra) + (due ? '\n送信期限：' + extFmt_(due) : '') + '\n\n件名：' + subj + '\n\n' + body +
      (step === 2 ? '\n\n送信できなかった場合：\n' + xUrl_('xformfail', id) : '\n\n送信できなかった場合：\n' + xUrl_('xformng', id, extra)) });
}
function extFormSentPage_(q) { return extFormProofPage_(q, false); }
function extFormDonePage_(q) { return extFormProofPage_(q, true); }
function extFormProofPage_(q, choice) {
  var action = choice ? 'xformdone' : 'xformsent';
  if (!q.id || !q.r || q.k !== sign_(q.id + ':' + action + '&r=' + encodeURIComponent(q.r)))
    return page_('リンクが正しくありません', '<p>現在の運営用メールから開いてください。</p>');
  return extWithLock_(function () {
    var sh = xreqSheet_(), x = xrows_(sh), r = x.rows.filter(function (y) { return y['受付番号'] === q.id; })[0];
    var fid = r && String(r['会社ID']);
    var t = r && !extIsPartner_(r['分野'], fid) && extTarget_(r['分野'], fid, r['会社']);
    var due = r && new Date(r['返事の期限']).getTime();
    if (!r || !EXT_LIVE || r['テスト'] === '○' || r['結果'] !== (choice ? XREQ_ST.CHOICE_PENDING : XREQ_ST.MANUAL) ||
        !t || !(t.form || t.find) || q.r !== extRouteProof_(r['分野'], fid, t) ||
        (!choice && !(due > Date.now())) || (choice && extUseTimePassed_(r, Date.now() - 3600e3)))
      return page_('変更していません', '<p>受付状態・送り先・期限が変わった可能性があります。このリンクからは送らないでください。</p>');
    if (q.go !== '1') {
      var route = t.form
        ? '<p>現在のフォーム： <a href="' + esc_(t.form) + '" rel="noopener noreferrer" target="_blank">施設・会社のフォーム</a></p>'
        : '<p>送り先は未登録です。施設ID ' + esc_(fid) + ' と所在地を公式情報で照合し、門を通せる送り先が見つかった場合だけ送信してください。送り先の登録変更は送信確認のあとに行ってください。</p>';
      return page_(choice ? 'お申し込み情報の送信を記録' : '施設・会社への送信を記録', route +
        '<p>送信の直前にこのページを開き直してください。門の台帳に記録し、施設・会社への送信成功を確かめた場合だけ下のボタンを押してください。</p>' +
        '<form method="get" action="' + esc_(linkBase_()) + '" target="_top">' + hidden_('a', action) + hidden_('id', q.id) + hidden_('r', q.r) + hidden_('k', q.k) + hidden_('go', '1') + '<button type="submit">送信を確認しました</button></form>');
    }
    if (choice) extChoiceDone_(sh, x.head, r, 'manual');
    else {
      extRecordSent_(sh, x.head, r, 'manual');
      extReceipt_(r, extRequestFields_(r), 'sent', new Date(due));
    }
    return page_('送信を記録しました', '<p>施設・会社に送信したことを記録しました。</p>');
  });
}
function extFormFailPage_(q) {
  if (!q.id || q.k !== sign_(q.id + ':xformfail')) return page_('リンクが正しくありません', '<p>運営用メールから開いてください。</p>');
  if (q.go !== '1') return page_('お申し込み情報の送信未確認を記録', '<p>お申し込み情報を施設・会社に届けられなかった場合だけ押してください。最初のお問い合わせの結果と、施設・会社の送り先は変更しません。</p>' +
    '<form method="get" action="' + esc_(linkBase_()) + '" target="_top">' + hidden_('a', 'xformfail') + hidden_('id', q.id) + hidden_('k', q.k) + hidden_('go', '1') + '<button type="submit">送信できませんでした</button></form>');
  return extWithLock_(function () {
    var sh = xreqSheet_(), x = xrows_(sh), r = x.rows.filter(function (y) { return y['受付番号'] === q.id; })[0];
    if (!r || r['テスト'] === '○' || r['結果'] !== XREQ_ST.CHOICE_PENDING)
      return page_('変更していません', '<p>受付番号と現在の状態をご確認ください。</p>');
    extChoiceUnknown_(sh, x.head, r);
    return page_('送信未確認を記録しました', '<p>施設・会社の送り先は変更していません。</p>');
  });
}
function extRequestFields_(r) { try { return JSON.parse(r['項目JSON'] || '{}'); } catch (e) { return {}; } }
// a=xformng：フォームで送れなかった（運営者が押す）→ その会社は「フォーム不可」、飼い主さまにはほかの候補
function extFormNgPage_(q) {
  if (!q.id || !q.r || q.k !== sign_(q.id + ':xformng&r=' + encodeURIComponent(q.r))) return page_('リンクが正しくありません', '<p>届いたメールのリンクから開いてください。</p>');
  var sh = xreqSheet_(), x = xrows_(sh), r = x.rows.filter(function (y) { return y['受付番号'] === q.id; })[0];
  if (!r) return page_('見つかりません', '<p>この受付番号は見つかりませんでした。</p>');
  if (q.r) {
    var fid = String(r['会社ID']);
    var t = !extIsPartner_(r['分野'], fid) && extTarget_(r['分野'], fid, r['会社']);
    if (!EXT_LIVE || r['テスト'] === '○' || r['結果'] !== XREQ_ST.MANUAL ||
        !(new Date(r['返事の期限']).getTime() > Date.now()) ||
        !t || !(t.form || t.find) || q.r !== extRouteProof_(r['分野'], fid, t))
      return page_('変更していません', '<p>現在の送り先には変更を加えていません。</p>');
  }
  if (q.go !== '1') return page_('フォームで送れなかったことにします', '<p>' + esc_(r['会社']) + '（' + esc_(r['受付番号']) + '）を送り先から外し、飼い主さまにほかの候補をご案内します。</p>' +
    '<form method="get" action="' + esc_(linkBase_()) + '" target="_top">' + hidden_('a', 'xformng') + hidden_('id', q.id) + (q.r ? hidden_('r', q.r) : '') + hidden_('k', q.k) + hidden_('go', '1') + '<button type="submit">送れなかった</button></form>');
  if ([XREQ_ST.CHOICE_PENDING, XREQ_ST.CHOICE_UNKNOWN, XREQ_ST.DONE, XREQ_ST.YES, XREQ_ST.NO].indexOf(r['結果']) >= 0 || extHasDispatch_(r))
    return page_('変更していません', '<p>最初のお問い合わせの状態は変更できません。お申し込み情報の場合は、その運営用メールから開いてください。</p>');
  var l = xlistSheet_(), lx = xrows_(l);
  var had = false;
  lx.rows.forEach(function (y) { if (String(y['分野']) === r['分野'] && String(y['ID']) === String(r['会社ID'])) { had = true; xset_(l, lx.head, y._row, '受け取り', 'フォーム不可'); xset_(l, lx.head, y._row, '変えた日時', new Date()); } });
  if (!had) l.appendRow([r['分野'], r['会社ID'], r['会社'], '', 'フォーム不可', new Date(), '送り先が見つからない・送れない', '']); // 送り先をさがしても見つからなかった施設
  var pending = r['テスト'] !== '○' && !extHasDispatch_(r) && [XREQ_ST.WAIT, XREQ_ST.QUEUE, XREQ_ST.MANUAL].indexOf(r['結果']) >= 0;
  if (pending) { xset_(sh, x.head, r._row, '結果', XREQ_ST.SKIP); extTellOwner_(r, null, 'not_sent'); }
  return page_('外しました', '<p>' + esc_(r['会社']) + ' を送り先から外しました。</p>');
}

// 会社のお返事（a=xans）。メールのボタン → このページの「送る」ボタン（メールの安全確認の自動クリックで返事が決まらないように）
function extAnsPage_(q) {
  var v = q.v === 'yes' ? 'yes' : q.v === 'no' ? 'no' : '';
  if (!q.id || !v || q.k !== sign_(q.id + ':xans&v=' + v)) return page_('リンクが正しくありません', '<p>届いたメールのボタンから、もう一度開いてください。</p>');
  var sh = xreqSheet_(), x = xrows_(sh), r = x.rows.filter(function (r) { return r['受付番号'] === q.id; })[0];
  if (!r) return page_('見つかりません', '<p>このお問い合わせは見つかりませんでした。</p>');
  var cat = r['分野']; PAGE_BRAND = extBrand_(cat);
  var m = EXT_ASK[cat] || {}, fv = {}; try { fv = JSON.parse(r['項目JSON'] || '{}'); } catch (e) {}
  var box = '<div class="box">' + extRows_(cat, fv, false).map(function (x) { return '■ ' + esc_(x[1]) + '：' + esc_(x[2]); }).join('<br>') + '</div>';
  if (r['結果'] === XREQ_ST.CHOICE_PENDING) return page_('飼い主さまのお申し込みを確認中です', '<p>ご連絡先の送信を確認しています。</p>' + box);
  if (r['結果'] === XREQ_ST.DONE) return page_('飼い主さまが申し込みました', '<p>' + (extHasChoiceDispatch_(r) ? 'お名前とご連絡先をお送りしています。' : '連絡先の送信はこの画面では確認できません。') + '</p>' + box);
  if (r['結果'] === XREQ_ST.CHOICE_UNKNOWN) return page_('飼い主さまのお申し込みは受け付け済みです', '<p>ご連絡先の送信は確認できていません。</p>' + box);
  if ([XREQ_ST.YES, XREQ_ST.NO].indexOf(r['結果']) >= 0 && q.go !== '1') return page_('お返事は届いています', '<p>「' + esc_(r['結果']) + '」のお返事をいただいています。ありがとうございました。</p>' + box);
  if (q.go === '1') {
    var msg = clip_(q.msg, 200).trim(), fee = frYen_(q.fee), when = clip_(q.when, 60).trim();
    if (freqContactIn_(msg + ' ' + when)) return page_('もう一度お願いします', '<p class="note"><b>ひとことに電話番号・メールアドレス・URLは書かずにお送りください。飼い主さまが貴社を選んだら、ご連絡先をお伝えします。</b></p>' + box);
    var rep = { ok: v === 'yes', fee: fee, when: when, msg: msg, at: new Date().toISOString() };
    extRecordReply_(sh, x.head, r, rep);
    return page_('お返事をお送りしました', '<p>' + (rep.ok ? '飼い主さまにお知らせしました。飼い主さまが貴社を選ぶと、お名前とご連絡先をメールでお送りします。' : 'ご確認ありがとうございました。飼い主さまにお知らせしました。') + '</p>' + box);
  }
  var lead = '<p class="note">' + esc_(extBrand_(cat)) + '（pet.shiokonbu.com）のお返事のページです。下の「送る」を押すまで、お返事は届きません。ここでパスワードやお支払いをお願いすることはありません。</p>';
  return page_(v === 'yes' ? 'お受けできるとお返事します' : '今回はお受けできないとお返事します', lead + box +
    '<form method="get" action="' + esc_(linkBase_()) + '" target="_top">' + hidden_('a', 'xans') + hidden_('id', q.id) + hidden_('v', v) + hidden_('k', q.k) + hidden_('go', '1') +
    (v === 'yes' ? '<label for="x_when">' + esc_(m.when || '日時') + '（わかれば）</label><input id="x_when" name="when" maxlength="60" placeholder="例：10:00にうかがえます">' +
      '<label for="x_fee">' + esc_(m.fee || '料金') + '（わかれば）</label><div style="display:flex;align-items:center;gap:6px"><input id="x_fee" name="fee" inputmode="numeric" maxlength="9" placeholder="数字だけ" style="margin:0"><span>円</span></div>' +
      '<label for="x_msg">ひとこと（あれば）</label><textarea id="x_msg" name="msg" maxlength="200" placeholder="例：ケージはこちらで用意できます"></textarea>' +
      '<p class="note">入れなくても送れます。電話番号・メールアドレス・URLは書かないでください。</p>' : '') +
    '<button type="submit">' + (v === 'yes' ? 'お受けできると送る' : 'お受けできないと送る') + '</button></form>');
}
// 飼い主さまへ：お受けできる → 申し込むボタン／お受けできない・返事なし → ほかの候補
function extRecordReply_(sh, head, r, rep) {
  xset_(sh, head, r._row, '返事JSON', JSON.stringify(rep)); xset_(sh, head, r._row, '結果', rep.ok ? XREQ_ST.YES : XREQ_ST.NO);
  extTellOwner_(r, rep);
  try { notifyAdmin_('[提携していない会社の返事] ' + r['会社'], r['受付番号'] + ' ' + (rep.ok ? 'お受けできる' : 'お受けできない') + (rep.fee ? ' ' + rep.fee : '') + (rep.when ? ' ' + rep.when : '') + (rep.msg ? '\n' + rep.msg : '') + (rep.by === 'mail' ? '\n（メールの返信から読み取りました）' : '')); } catch (err) {}
}

/* 会社がメールに返信した答えを読み取る（5分ごと、checkPending から。2026-12-30 決定カード「A〜D全部やる」）。
   件名か本文の受付番号（X＋11桁）で行を見つけ、引用の前の文だけを見る。「○」「お受けできます」などは お受けできる、「×」「難しい」などは お受けできない。
   どちらとも読めない・両方ある返信は、運営者に「お受けできる／できない」のリンクつきで知らせ、決めてもらう（勝手に決めない）。
   電話番号・メール・URLの行は飼い主さまへのひとことに入れない（お名前と連絡先は、飼い主さまが選ぶまでお互いに伏せる）。
   読んだ返信は、スレッドごとに最後に読んだメールのIDを覚えて二度読まない（自動返信のあとに本当の返事が同じスレッドに来ても読めるように、ラベルは使わない）。 */
var EXT_YES_RE = /^\s*[○〇◯⭕]|お受けでき(ます|る)|対応(でき|可能)|受けられます|大丈夫です|可能です|空いて(い)?ます|^\s*(ok|ＯＫ|OK)\b/im;
var EXT_NO_RE = /^\s*[×✕✖❌Ｘ]|お受けでき(ません|ない|かね)|対応(でき|いたし)(ません|かね)|難しい|むずかしい|不可|お断り|埋まって|満(室|車|員)|休業|休み|できかね|致しかね|いたしかね|見合わせ/im;
function extReplyText_(body) {
  var out = [];
  String(body || '').replace(/\r/g, '').split('\n').some(function (ln) {
    if (/^\s*>/.test(ln) || /^-{2,}\s*(Original|元のメッセージ)/i.test(ln) || /((wrote|書きました|のメッセージ)[:：]|>[:：])\s*$/.test(ln) || /^\s*(From|差出人)[:：]/.test(ln) || /ご担当者さま\s*$/.test(ln)) return true;
    out.push(ln); return false;
  });
  return out.join('\n').trim();
}
function extReplyParse_(text) {
  var yes = EXT_YES_RE.test(text), no = EXT_NO_RE.test(text);
  // 確認中や条件付きの回答は、飼い主に受諾と伝える前に運営者が確認する。
  var pending = /[?？]|対応(?:でき(?:ない|そうに(?:ない|ありません))|可能(?:では|じゃ)(?:ない|ありません))|確認中|確認(して|いたし|します)|検討中|折り返|返事待ち|(?:できる|可能|対応できる)か|(?:できます|可能です|大丈夫です)(?:か|でしょうか|が|けれど)|(?:なら|でしたら|であれば|場合は|次第|条件付き)/.test(text);
  var ok = pending ? null : yes && !no ? true : no && !yes ? false : null;
  // 単一の明示額だけを料金欄へ。内訳・幅・税別などは元の回答文で伝える。
  var lines = text.split('\n').filter(function (l) { return l.trim() && !freqContactIn_(l); });
  var normalized = lines.join('\n').normalize('NFKC');
  var m = normalized.match(/^\s*[○〇◯⭕]\s*(\d{1,9}|\d{1,3}(?:,\d{3}){1,2})\s*円(?:です)?(?:[。.]|$)/);
  var fee = m && !/\d|[+＋]|税別|別途|追加|から|以上|未満|前後|程度/.test(normalized.slice(m[0].length)) ? frYen_(m[1]) : '';
  var msg = clip_(lines.join(' ').replace(/\s+/g, ' '), 200).trim();
  return { ok: ok, fee: fee, msg: msg };
}
function extReadReplies_() {
  var th = GmailApp.search('in:inbox newer_than:14d -subject:運営 受付', 0, 50);
  if (!th.length) return 0;
  var props = PropertiesService.getScriptProperties();
  var me = [CONFIG.FROM_EMAIL, adminEmail_()].map(function (v) { return String(v || '').toLowerCase(); });
  var sh = xreqSheet_(), x = xrows_(sh), n = 0;
  th.forEach(function (t) {
    var msgs = t.getMessages(), idm = null;
    for (var i = 0; i < msgs.length && !idm; i++) idm = (msgs[i].getSubject() + '\n' + msgs[i].getPlainBody()).match(/X\d{11}/);
    if (!idm) return;
    var r = x.rows.filter(function (y) { return y['受付番号'] === idm[0]; })[0];
    if (!r) return;
    // 飼い主さまが受付のメールに返信したものは会社の答えにしない（会社のメールが分かれば、その差出人だけを見る）
    var owner = String(r['メール'] || '').toLowerCase(), tgt = extTarget_(r['分野'], String(r['会社ID']), r['会社']), co = tgt && tgt.email ? String(tgt.email).toLowerCase() : '';
    if (!co) return;
    var theirs = msgs.filter(function (mm) {
      var from = String(mm.getFrom() || '').trim().toLowerCase();
      var match = from.match(/<([^<>]+)>$/);
      var email = match ? match[1].trim() : from;
      return email === co && email !== owner && me.indexOf(email) < 0;
    });
    if (!theirs.length) return;
    var last = theirs[theirs.length - 1], key = 'xrep:' + t.getId(), mid = last.getId ? last.getId() : String(theirs.length);
    if (props.getProperty(key) === mid) return;
    props.setProperty(key, mid);
    // 複数の依頼が混在するスレッドは、返信に番号がない場合も運営確認へ回す。
    var mixedRequests = msgs.some(function (message) {
      var ids = (message.getSubject() + '\n' + message.getPlainBody()).match(/X\d{11}/g) || [];
      return ids.some(function (id) { return id !== r['受付番号']; });
    });
    var replyId = (last.getSubject() + '\n' + last.getPlainBody()).match(/X\d{11}/);
    if (mixedRequests || !replyId) {
      try { notifyAdmin_('返信の受付番号を確認してください', r['受付番号']); } catch (e) {}
      return;
    }
    var sub = String(last.getSubject() || ''), from = String(last.getFrom() || ''), body = String(last.getPlainBody() || '');
    if (/mailer-daemon|postmaster/i.test(from) || /Undeliver|Delivery Status|配信不能|送信できませんでした/i.test(sub)) { try { notifyAdmin_('[事業所へのメールが届きませんでした] ' + r['会社'], r['受付番号']); } catch (e) {} return; }
    if (/自動(返信|応答|送信)|auto.?reply|out of office|受付(完了|いたしました)|お問い合わせありがとうございま/i.test(sub + '\n' + body.slice(0, 300))) return;
    if ([XREQ_ST.WAIT, XREQ_ST.NONE].indexOf(r['結果']) < 0) return;
    // 期限後は受付状態を上書きせず、飼い主へ受諾を案内しない。
    var now = Date.now(), due = new Date(r['返事の期限']).getTime();
    if (!(due > now) || extUseTimePassed_(r, now) || r['結果'] === XREQ_ST.NONE) {
      try { notifyAdmin_('[期限後の事業所返信を確認してください] ' + r['会社'], r['受付番号']); } catch (e) {}
      return;
    }
    var text = extReplyText_(body), p = extReplyParse_(text);
    if (p.ok === null) {
      try { notifyAdmin_('[事業所の返事を確かめてください] ' + r['会社'], r['受付番号'] + '\n' + clip_(text, 600) +
        '\n\nお受けできる：' + xUrl_('xans', r['受付番号'], '&v=yes') + '\nお受けできない：' + xUrl_('xans', r['受付番号'], '&v=no')); } catch (e) {}
      return;
    }
    extRecordReply_(sh, x.head, r, { ok: p.ok, fee: p.ok ? p.fee : '', when: '', msg: p.msg, at: new Date().toISOString(), by: 'mail' });
    n++;
  });
  return n;
}

function extTellOwner_(r, rep, reason) {
  if (!rep && !reason && !extHasDispatch_(r)) return;
  if (!rep && r['テスト'] === '○') return;
  var cat = r['分野'], b = extBrand_(cat), w = cat === 'taxi' ? '会社' : '施設', test = r['テスト'] === '○', to = test ? adminEmail_() : r['メール'];
  var head = r['お名前'] + ' 様\n\n';
  var body;
  if (rep && rep.ok) {
    body = head + r['会社'] + ' から「お受けできる」とお返事がありました。\n' +
      (rep.when ? '■ ' + ((EXT_ASK[cat] || {}).when || '日時') + '：' + rep.when + '\n' : '') + (rep.fee ? '■ ' + ((EXT_ASK[cat] || {}).fee || '料金') + '：' + rep.fee + '\n' : '') + (rep.msg ? '■ ひとこと：' + rep.msg + '\n' : '') +
      '\nこの' + w + 'に申し込むときは、下のページで「この' + w + 'に申し込む」を押してください。押したときだけ、お名前とご連絡先を ' + r['会社'] + ' にお伝えします。\n' + xUrl_('xchoose', r['受付番号']) + '\n\n' +
      '※料金・時刻は、' + r['会社'] + ' からのご連絡で決まります。お支払いは ' + r['会社'] + ' に直接です。';
  } else {
    body = head + r['会社'] + (rep ? ' から、今回はお受けできないとのお返事でした。' : reason ? ' にお問い合わせをお届けできたことを確認できませんでした。' : ' から、お返事がありませんでした。') + '\n' + extAltText_(r);
  }
  MailApp.sendEmail({ to: to, name: b, subject: (test ? '[テスト] ' : '') + '【' + b + '】' + r['会社'] + (rep && rep.ok ? ' から「お受けできる」とお返事がありました' : rep ? ' からお返事がありました' : reason ? ' へのお問い合わせの送信を確認できませんでした' : ' からお返事がありません') + '（' + r['受付番号'] + '）',
    body: body + '\n\n――――――――――\nこのメールへのご返信は、' + b + 'の運営者に届きます。\n' + b + '　https://pet.shiokonbu.com/' });
}
// ほかの候補（同じページで一緒に出ていた会社）。1タップで同じ内容を聞ける
function extAltText_(r, onlyBrowse) {
  var cat = r['分野'], w = cat === 'taxi' ? '会社' : '施設', asked = xrows_(xreqSheet_()).rows.filter(function (y) { return y['受付番号'] === r['受付番号'] || y['もとの受付番号'] === (r['もとの受付番号'] || r['受付番号']); }).map(function (y) { return String(y['会社ID']); });
  var list = String(r['ほかの候補'] || '').split(',').filter(Boolean).filter(function (f) { return asked.indexOf(f) < 0; }).map(function (f) { var t = extTarget_(cat, f); return t && !t.find ? [f, t.name] : null; }).filter(Boolean).slice(0, 3); // 送り先の分からない候補はすすめない（届かないため）
  var back = extBackUrl_(cat), root = r['もとの受付番号'] || r['受付番号'];
  // まとめて聞いたほかの施設がもう「お受けできる」と返事していれば、さらに別の施設はすすめない
  if (xrows_(xreqSheet_()).rows.some(function (y) { return y['受付番号'] !== r['受付番号'] && (y['受付番号'] === root || y['もとの受付番号'] === root) && [XREQ_ST.YES, XREQ_ST.CHOICE_PENDING, XREQ_ST.DONE].indexOf(y['結果']) >= 0; })) onlyBrowse = true;
  if (onlyBrowse || extUseTimePassed_(r, Date.now()) || (cat === 'taxi' && !extStoredUseTime_(r, Date.now()))) list = [];
  if (!list.length) return '\nほかの' + w + 'は、こちらからお探しいただけます。\n' + back;
  return '\n同じ内容で、ほかの' + w + 'にも聞けます（押すと確認の画面が開き、そこで「問い合わせる」を押したときだけお送りします。お名前とご連絡先は、申し込むまでお伝えしません）。\n' +
    list.map(function (x) { return '▼ ' + x[1] + ' にも聞く\n' + xUrl_('xmore', r['受付番号'], '&f=' + encodeURIComponent(x[0])); }).join('\n') + '\n\nほかの' + w + 'も、こちらからお探しいただけます。\n' + back;
}
function extBackUrl_(cat) {
  return 'https://pet.shiokonbu.com' + ({ hotel: '/pet-hotel/', rojin: '/rojin-home/', trainer: '/dog-trainer/', sitter: '/pet-sitter/', trim: '/trimming/', detective: '/pet-detective/', sougi: '/sougi/' }[cat] || '/');
}
function extUseTimePassed_(r, now) {
  var use = extStoredUseTime_(r, now);
  return !!use && use - 3600e3 <= now;
}
function extStoredUseTime_(r, now) {
  var use = r['利用開始時刻'] ? new Date(r['利用開始時刻']).getTime() : 0;
  if (use > 0) return use;
  var fv = extRequestFields_(r), accepted = new Date(r['受付日時'] || now);
  if (r['分野'] === 'hotel') return extHotelTime_(fv, accepted);
  if (r['分野'] === 'taxi' && /\d:\d{2}/.test(String(fv.when || ''))) return extHotelTime_({ days: fv.when }, accepted);
  return 0;
}
// a=xmore：ほかの候補にも同じ内容で聞く（飼い主さまの1タップ）
function extMorePage_(q) {
  var f = clip_(q.f, 40);
  if (!q.id || !f || q.k !== sign_(q.id + ':xmore&f=' + encodeURIComponent(f))) return page_('リンクが正しくありません', '<p>届いたメールのリンクから、もう一度開いてください。</p>');
  var x = xrows_(xreqSheet_()), r = x.rows.filter(function (y) { return y['受付番号'] === q.id; })[0];
  if (!r) return page_('見つかりません', '<p>このお問い合わせは見つかりませんでした。</p>');
  var cat = r['分野']; PAGE_BRAND = extBrand_(cat);
  if (extUseTimePassed_(r, Date.now()) || (cat === 'taxi' && !extStoredUseTime_(r, Date.now()))) return page_('この日程ではお問い合わせできません', '<p><a href="' + esc_(extBackUrl_(cat)) + '">ほかの候補を見る</a></p>');
  var root = r['もとの受付番号'] || r['受付番号'];
  var dup = x.rows.filter(function (y) { return String(y['会社ID']) === f && (y['もとの受付番号'] === root || y['受付番号'] === root); })[0];
  if (dup) return page_('受け付け済みです', '<p>' + esc_(dup['会社']) + ' へのお問い合わせは受け付け済みです（受付番号 ' + esc_(dup['受付番号']) + '）。</p>');
  var t = extTarget_(cat, f);
  if (!t) return page_('お問い合わせできません', '<p>この' + (cat === 'taxi' ? '会社' : '施設') + 'には、いまこのサイトからお問い合わせできません。</p>');
  // 開いただけでは送らない（メールのリンクの自動チェックでも送られないように）。押したときだけ送る
  if (q.go !== '1') return page_(t.name + ' にも聞く', '<p>' + esc_(t.name) + ' に、同じ内容でお問い合わせします。お名前とご連絡先は、申し込むまでお伝えしません。</p>' +
    '<form method="get" action="' + esc_(linkBase_()) + '" target="_top">' + hidden_('a', 'xmore') + hidden_('id', q.id) + hidden_('f', f) + hidden_('k', q.k) + hidden_('go', '1') + '<button type="submit">問い合わせる</button></form>');
  t.fid = f;
  var fv = {}; try { fv = JSON.parse(r['項目JSON'] || '{}'); } catch (e) {}
  var res = extCreateLocked_(cat, f, t, { name: r['お名前'], email: r['メール'], tel: r['電話'], text: r['内容'], page: r['ページ'], fv: fv, alts: String(r['ほかの候補'] || '').split(',').filter(Boolean), from: root, pickupAt: cat === 'taxi' ? extStoredUseTime_(r, Date.now()) : 0,
    useAt: cat === 'hotel' ? extStoredUseTime_(r, Date.now()) : 0 });
  if (!res.ok) return page_('お問い合わせできませんでした', '<p>' + (res.error === 'no_reply_company' ? 'この' + (cat === 'taxi' ? '会社' : '施設') + 'は、しばらくお返事がないため、いまはお問い合わせしていません。' : 'もう一度お試しください。') + '</p>');
  return page_('お問い合わせを受け付けました', '<p>' + (res.status === 'sent' ? 'お送りしました。' : 'この画面は受付のご案内で、施設・会社への送信や予約の確定をお知らせするものではありません。') + 'お名前とご連絡先は、申し込むまでお伝えしません。</p>');
}
// a=xchoose：飼い主さまが申し込む → このときだけ、お名前と連絡先を会社に伝える
function extChoosePage_(q) {
  if (!q.id || q.k !== sign_(q.id + ':xchoose')) return page_('リンクが正しくありません', '<p>届いたメールのリンクから、もう一度開いてください。</p>');
  var sh = xreqSheet_(), x = xrows_(sh), r = x.rows.filter(function (y) { return y['受付番号'] === q.id; })[0];
  if (!r) return page_('見つかりません', '<p>このお問い合わせは見つかりませんでした。</p>');
  var cat = r['分野'], w = cat === 'taxi' ? '会社' : '施設', b = extBrand_(cat); PAGE_BRAND = b;
  var rep = {}; try { rep = JSON.parse(r['返事JSON'] || '{}'); } catch (e) {}
  if (r['結果'] === XREQ_ST.CHOICE_PENDING) return page_('お申し込みを受け付け済みです', '<p>施設・会社への送信を確認中です。予約はまだ確定していません。</p>');
  if (r['結果'] === XREQ_ST.DONE) return page_('お申し込みは受け付け済みです', '<p>' + (extHasChoiceDispatch_(r) ? esc_(r['会社']) + ' にお名前とご連絡先をお伝えしています。予約の確定は別です。' : '施設・会社に連絡先をお届けできたか、この画面では確認できません。') + '</p>');
  if (r['結果'] === XREQ_ST.CHOICE_UNKNOWN) return page_('連絡先の送信を確認できませんでした', '<p>予約は確定していません。<a href="' + esc_(extBackUrl_(cat)) + '">ほかの候補を見る</a></p>');
  if (!rep.ok) return page_('まだ申し込めません', '<p>' + esc_(r['会社']) + ' から「お受けできる」のお返事がまだありません。</p>');
  var fv = {}; try { fv = JSON.parse(r['項目JSON'] || '{}'); } catch (e) {}
  var tell = ['お名前：' + r['お名前'] + ' 様', 'メール：' + r['メール']].concat(r['電話'] ? ['電話：' + r['電話']] : []).concat(cat === 'taxi' ? ['くわしい住所（お迎え・行き先）'] : []);
  if (q.go === '1') {
    if (extUseTimePassed_(r, Date.now() - 3600e3)) return page_('この日程では申し込めません', '<p><a href="' + esc_(extBackUrl_(cat)) + '">ほかの候補を見る</a></p>');
    var t = extTarget_(cat, String(r['会社ID']), r['会社']), test = r['テスト'] === '○';
    if (!t || (!EXT_LIVE && !test)) return page_('まだお届けできません', '<p>施設・会社に連絡先は送っていません。</p>');
    t.fid = String(r['会社ID']);
    var live = EXT_LIVE && !test;
    if (live && t.email && [adminEmail_(), CONFIG.FROM_EMAIL].some(function (v) { return String(v || '').toLowerCase() === String(t.email).toLowerCase(); }))
      return page_('まだお届けできません', '<p>施設・会社に連絡先は送っていません。</p>');
    xset_(sh, x.head, r._row, '結果', XREQ_ST.CHOICE_PENDING); SpreadsheetApp.flush();
    var full = extRows_(cat, fv, true).map(function (y) { return '・' + y[1] + '：' + y[2]; }).join('\n');
    var subj2 = '【' + b + '】飼い主さまが貴社を選びました（' + r['受付番号'] + '）', body2 = r['会社'] + ' ご担当者さま\n\n先ほどは「お受けできる」とお返事いただき、ありがとうございました。飼い主さまが貴社を選びましたので、お名前とご連絡先をお伝えします。\n\n' +
        '■ お名前：' + r['お名前'] + ' 様\n■ メール：' + r['メール'] + (r['電話'] ? '\n■ 電話：' + r['電話'] : '') + '\n\n■ お問い合わせの内容（受付番号 ' + r['受付番号'] + '）\n' + full +
        '\n\nこのあとの' + (cat === 'taxi' ? '料金とお迎えの時刻のご案内' : 'ご案内') + 'は、飼い主さまへ直接お願いいたします。お名前とご連絡先は、このお問い合わせのためだけにお使いください。\n\n――――――――――\n' + b + '\nhttps://pet.shiokonbu.com/';
    try {
      if (live && (t.form || t.find)) {
        extFormMail_(cat, t, r['受付番号'], subj2, body2, 2);
        return page_('お申し込みを受け付けました', '<p>施設・会社への送信が確認できたら、このメールアドレスにお知らせします。予約はまだ確定していません。</p>');
      }
      MailApp.sendEmail({ to: live ? t.email : adminEmail_(), replyTo: r['メール'], name: b, subject: (live ? '' : '[まだ送っていません：' + t.name + ' あて] ') + subj2, body: body2 });
    } catch (e) {
      extChoiceUnknown_(sh, x.head, r);
      try { notifyAdmin_('[申込みの送信確認が必要]', r['受付番号'] + '：自動で再送はしません。'); } catch (_) {}
      return page_('お申し込みを受け付けました', '<p>施設・会社への送信は確認できていません。予約はまだ確定していません。</p>');
    }
    if (!live) return page_('テストを受け付けました', '<p>施設・会社には送っていません。</p>');
    extChoiceDone_(sh, x.head, r, 'email');
    return page_('お申し込みをお伝えしました', '<p>施設・会社にお名前とご連絡先をお伝えしました。予約の確定は別です。</p>');
  }
  return page_(r['会社'] + ' に申し込みますか？', '<div class="box">■ ' + esc_(w) + '：' + esc_(r['会社']) + (rep.when ? '<br>■ ' + esc_((EXT_ASK[cat] || {}).when || '日時') + '：' + esc_(rep.when) : '') + (rep.fee ? '<br>■ ' + esc_((EXT_ASK[cat] || {}).fee || '料金') + '：' + esc_(rep.fee) : '') + (rep.msg ? '<br>■ ひとこと：' + esc_(rep.msg) : '') + '</div>' +
    '<p><b>この' + w + 'にお伝えします：</b><br>' + tell.map(esc_).join('<br>') + '</p>' +
    '<p class="note">押すと、' + esc_(r['会社']) + ' からご連絡があります。料金・時刻はそのご連絡で決まり、お支払いは ' + esc_(r['会社']) + ' に直接です。</p>' +
    '<form method="get" action="' + esc_(linkBase_()) + '" target="_top">' + hidden_('a', 'xchoose') + hidden_('id', q.id) + hidden_('k', q.k) + hidden_('go', '1') +
    '<button type="submit">この' + w + 'に申し込む</button></form>');
}
function extHasChoiceDispatch_(r) { return /^(email|manual)$/.test(String(r['連絡先送信確認'] || '')); }
function extChoiceUnknown_(sh, head, r) {
  xset_(sh, head, r._row, '結果', XREQ_ST.CHOICE_UNKNOWN);
  if (r['テスト'] === '○') return;
  var b = extBrand_(r['分野']);
  try {
    MailApp.sendEmail({ to: r['メール'], name: b, subject: '【' + b + '】お申し込み後の連絡先の送信を確認できませんでした',
      body: r['お名前'] + ' 様\n\n最初のお問い合わせへのお返事は受け取っていますが、お申し込み後にお名前とご連絡先を施設・会社へ届けられたかは確認できませんでした。予約は確定していません。\n\nほかの候補はこちらからお探しいただけます。\n' +
        extBackUrl_(r['分野']) + '\n\n受付番号：' + r['受付番号'] });
  } catch (e) { try { notifyAdmin_('[申込み結果のメール送信未確認]', r['受付番号']); } catch (_) {} }
}
function extChoiceDone_(sh, head, r, proof) {
  xset_(sh, head, r._row, '連絡先送信確認', proof);
  xset_(sh, head, r._row, '結果', XREQ_ST.DONE);
  xset_(sh, head, r._row, '確定日時', new Date());
  var b = extBrand_(r['分野']);
  try {
    MailApp.sendEmail({ to: r['メール'], name: b, subject: '【' + b + '】' + r['会社'] + ' にお名前とご連絡先をお伝えしました',
      body: r['お名前'] + ' 様\n\n' + r['会社'] + ' にお名前とご連絡先をお伝えしました。予約の確定はまだです。施設・会社からのご連絡で、日時や料金をお確かめください。\n\n受付番号：' + r['受付番号'] });
  } catch (e) { try { notifyAdmin_('[申込み控えの送信未確認]', r['受付番号']); } catch (_) {} }
  try { notifyAdmin_('[提携していない会社の申込み]', r['受付番号'] + '：' + r['会社']); } catch (_) {}
}
// a=xopt：会社が「今後も受け取る／今後は受け取らない」を選ぶ（止めた会社には二度と送らない）
function extOptPage_(q) {
  var cat = clip_(q.c, 20), fid = clip_(q.f, 40), v = q.v === 'stop' ? 'stop' : q.v === 'keep' ? 'keep' : '';
  PAGE_BRAND = extBrand_(cat);
  if (!cat || !fid || !v || q.k !== sign_(cat + ':' + fid + ':xopt:' + v)) return page_('リンクが正しくありません', '<p>届いたメールのボタンから、もう一度開いてください。</p>');
  if (q.go !== '1') return page_(v === 'stop' ? '今後は受け取らない' : '今後も受け取る', '<p>' + (v === 'stop' ? '押すと、このあと当サイトからはお問い合わせをお送りしません。' : '押すと、今後も当サイトからお問い合わせをお送りします。いつでも止められます。') + '</p>' +
    '<form method="get" action="' + esc_(linkBase_()) + '" target="_top">' + hidden_('a', 'xopt') + hidden_('c', cat) + hidden_('f', fid) + hidden_('v', v) + hidden_('k', q.k) + hidden_('go', '1') +
    '<button type="submit"' + (v === 'stop' ? ' class="gray"' : '') + '>' + (v === 'stop' ? '今後は受け取らない' : '今後も受け取る') + '</button></form>');
  var sh = xlistSheet_(), x = xrows_(sh), r = x.rows.filter(function (y) { return String(y['分野']) === cat && String(y['ID']) === fid; })[0];
  if (r) { xset_(sh, x.head, r._row, '受け取り', v === 'stop' ? '止める' : '受け取る'); xset_(sh, x.head, r._row, '変えた日時', new Date()); }
  else sh.appendRow([cat, fid, '', '', v === 'stop' ? '止める' : '受け取る', new Date(), 'メールのボタンから']);
  if (v === 'stop') { // まだ送っていない分も止める
    var rq = xreqSheet_(), xr = xrows_(rq);
    xr.rows.forEach(function (y) { if (y['分野'] === cat && String(y['会社ID']) === fid && y['結果'] === XREQ_ST.QUEUE) xset_(rq, xr.head, y._row, '結果', XREQ_ST.SKIP); });
  }
  try { notifyAdmin_('[提携していない会社] ' + (r ? r['名前'] : fid) + (v === 'stop' ? ' が受け取りを止めました' : ' が今後も受け取ると選びました'), cat + ' ' + fid); } catch (err) {}
  return page_(v === 'stop' ? '承りました' : 'ありがとうございます', '<p>' + (v === 'stop' ? 'このあと、当サイトからはお問い合わせをお送りしません。これまでありがとうございました。' : '今後も、飼い主さまからのお問い合わせをお送りします。') + '</p>');
}
// 15分ごと：送る時間待ちを送る・返事の期限を過ぎたら飼い主さまにほかの候補を案内する
function extTick() {
  return extWithLock_(function () {
    var sh = xreqSheet_(), x = xrows_(sh), now = new Date();
    if (!x.rows.length) return;
    var today = Utilities.formatDate(now, 'Asia/Tokyo', 'yyyyMMdd');
    var sent = x.rows.filter(function (r) { return extHasDispatch_(r) && Utilities.formatDate(new Date(r['送信日時']), 'Asia/Tokyo', 'yyyyMMdd') === today && r['テスト'] !== '○'; }).length;
    x.rows.forEach(function (r) {
      var cat = r['分野'], state = r['結果'], due = new Date(r['返事の期限']), fv = extRequestFields_(r);
      if (state === XREQ_ST.QUEUE || state === XREQ_ST.MANUAL) {
        var cannotWait = !Number.isFinite(due.getTime()) || extUseTimePassed_(r, now.getTime()) ||
          (cat === 'hotel' && !r['利用開始時刻'] && now - new Date(r['受付日時']) > 2 * 3600e3) ||
          (state === XREQ_ST.QUEUE ? due.getTime() < now.getTime() + 30 * 60e3 : due <= now);
        if (cannotWait) { xset_(sh, x.head, r._row, '結果', XREQ_ST.SKIP); extTellOwner_(r, null, 'not_sent'); return; }
      }
      if (state === XREQ_ST.QUEUE && extInHours_(now) && (!EXT_DAILY || sent < EXT_DAILY || r['テスト'] === '○') && extQuotaOk_()) {
        var t = extTarget_(cat, String(r['会社ID']), r['会社']);
        if (!t) { xset_(sh, x.head, r._row, '結果', XREQ_ST.SKIP); extTellOwner_(r, null, 'not_sent'); return; }
        t.fid = String(r['会社ID']);
        var result = extDispatch_(sh, x.head, r, t, fv, due);
        if (result === 'sent') { sent++; extReceipt_(r, fv, result, due); }
        if (result === 'unknown') extTellOwner_(r, null, 'not_sent');
      } else if (state === XREQ_ST.WAIT && due < now) {
        // 旧版の日時だけでは、施設・会社への送信は確認できない。再送・未返信案内・実績加算をしない。
        var confirmed = extHasDispatch_(r);
        xset_(sh, x.head, r._row, '結果', confirmed ? XREQ_ST.NONE : XREQ_ST.UNKNOWN);
        if (confirmed) extTellOwner_(r, null);
      } else if (state === XREQ_ST.SENDING) {
        xset_(sh, x.head, r._row, '結果', XREQ_ST.UNKNOWN); // 中断後の自動再送はしない
      }
    });
  });
}
// 会社ごとの数（送った・お受けできる・お受けできない・返事なし・申込み）。「送客の数」タブに書く。あとで会社に実績を見せる
function extTally() {
  var x = xrows_(xreqSheet_()), out = {}, opt = {};
  xrows_(xlistSheet_()).rows.forEach(function (r) { opt[r['分野'] + ':' + r['ID']] = String(r['受け取り'] || ''); });
  x.rows.forEach(function (r) {
    if (r['テスト'] === '○' || (!extHasDispatch_(r) && !extProvenReply_(r))) return;
    var k = r['分野'] + ':' + r['会社ID'], o = out[k] || (out[k] = [r['分野'], String(r['会社ID']), r['会社'], 0, 0, 0, 0, 0, '', opt[k] || '']);
    o[3]++;
    if ([XREQ_ST.YES, XREQ_ST.CHOICE_PENDING, XREQ_ST.CHOICE_UNKNOWN].indexOf(r['結果']) >= 0) o[4]++;
    if (r['結果'] === XREQ_ST.NO) o[5]++;
    if (r['結果'] === XREQ_ST.NONE) o[6]++;
    if (r['結果'] === XREQ_ST.DONE) { o[4]++; if (extHasChoiceDispatch_(r)) o[7]++; }
    if (extHasDispatch_(r)) { var d = Utilities.formatDate(new Date(r['送信日時']), 'Asia/Tokyo', 'yyyy-MM-dd'); if (d > o[8]) o[8] = d; }
  });
  var sh = ensureSheet_(SpreadsheetApp.getActive(), '送客の数', XTALLY_COLS), rows = Object.keys(out).map(function (k) { return out[k]; });
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, XTALLY_COLS.length).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, XTALLY_COLS.length).setValues(rows);
  return rows.length;
}
// 一度だけ動かす：15分ごとの extTick と、毎日の extTally
function extSetup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (['extTick', 'extTally'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('extTick').timeBased().everyMinutes(15).create();
  ScriptApp.newTrigger('extTally').timeBased().everyDays(1).atHour(8).create();
  xlistSheet_(); xreqSheet_();
}

/* ───────── お問い合わせ（LPの /contact/） ───────── */

var CONTACT_TOPICS = ['ご予約について', 'キャンセル・変更について', '料金について', 'ペットタクシー会社の方（提携のご相談）', 'その他'];

function contact_(p) {
  if (p.website) return { ok: true }; // 迷惑投稿よけ
  var topic = clip_(p.topic, 80).trim() || 'その他'; // 提携の申し込み（/partner/）は「提携のお申し込み（会社名）」で来る
  // 提携の申し込みは料金の項目が多いので長めに受ける（Nori 2026-11-08「あとから聞かなくていいように」）
  var name = clip_(p.name, 100), email = clip_(p.email, 200).trim(), msg = clip_(p.message, /^提携/.test(topic) ? 8000 : 2000);
  if (!name || !msg || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'missing' };
  var reqId = clip_(p.req_id, 20);
  var sh = ensureSheet_(SpreadsheetApp.getActive(), '問い合わせ', ['受付日時', '種類', 'お名前', 'メール', '受付番号', '内容', '対応']);
  sh.appendRow([new Date(), topic, name, email, reqId ? "'" + reqId : '', msg, '']);
  // 提携の申し込みは、答えを項目ごとに提携先シートへ写す（受付中は×のまま。2026-11-10 Nori「あらゆる組み合わせにマッチングさせられる情報を」）
  var applied = '';
  if (/^提携のお申し込み/.test(topic) && p.apply) {
    try { applied = applyPartner_(JSON.parse(String(p.apply).slice(0, 20000)), name, email); }
    catch (err) { log_('提携の申し込みの写しでエラー: ' + err); }
  }
  try {
    MailApp.sendEmail({ to: adminEmail_(), replyTo: email, name: CONFIG.SERVICE_NAME,
      subject: '[お問い合わせ] ' + topic + '：' + name + ' 様',
      body: '■ 種類：' + topic + '\n■ お名前：' + name + ' 様\n■ メール：' + email + (reqId ? '\n■ 受付番号：' + reqId : '') +
        '\n\n' + msg + (applied ? '\n\n■ 提携先シートに ' + applied + ' として入れました（受付中は×。提携を始めるときに○にします）' : '') + '\n\n――――――――――\nこのメールに返信すると、お客さま（' + email + '）に届きます。\n予約シート「問い合わせ」タブにも残しています：' + SpreadsheetApp.getActive().getUrl() });
  } catch (err) { log_('問い合わせメールの送信エラー: ' + err); }
  return { ok: true };
}

// 提携の申し込みの答え（/partner/ のフォームの項目名 → 値）を、提携先シートの1行にする。受付中は×（だれにも送らない）。新しいIDを返す
function applyPartner_(a, name, email) {
  if (!a || typeof a !== 'object') return '';
  var g = function (k) { return String(a[k] == null ? '' : a[k]).trim(); };
  var n = function (t) { var m = toHalf_(t).match(/\d+/); return m ? Number(m[0]) : ''; };
  var yn = function (t, yes, no) { return yes.test(t) ? '○' : no.test(t) ? '×' : ''; };
  var co = g('会社名・屋号');
  if (!co) return '';
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = ensureSheet_(SpreadsheetApp.getActive(), SHEET_PARTNER, PARTNER_HEADERS);
    var head = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(String);
    var add = PARTNER_HEADERS.filter(function (h) { return head.indexOf(h) < 0; });
    if (add.length) { sh.getRange(1, head.length + 1, 1, add.length).setValues([add]).setFontWeight('bold').setBackground('#fff1e6'); head = head.concat(add); }
    var ids = sh.getLastRow() > 1 ? sh.getRange(2, head.indexOf('ID') + 1, sh.getLastRow() - 1, 1).getValues().map(function (r) { return Number(String(r[0]).replace(/\D/g, '')) || 0; }) : [];
    var id = 'P' + ('00' + (Math.max.apply(null, [0].concat(ids)) + 1)).slice(-3);
    var same = sh.getLastRow() > 1 && sh.getRange(2, head.indexOf('メール') + 1, sh.getLastRow() - 1, 1).getValues().some(function (r) { return String(r[0]).trim().toLowerCase() === String(email).toLowerCase(); });
    var ride = g('飼い主さんの同乗'), pets = g('乗せられる頭数'), big = g('大型犬（30kg以上）の数') || g('大きい子（20kg以上）の数'), kg = g('乗せられる体重'), cage = g('ケージ'), same0 = g('当日の依頼');
    var lead = n(g('当日の締め切り'));
    if (lead === '') lead = /前日まで/.test(same0) ? 24 : /2日前/.test(same0) ? 48 : /3日前/.test(same0) ? 72 : '';
    var row = {
      'ID': id, '事業者名': co, '担当者名': String(name || '').replace(/（[^）]*）$/, ''), '対応エリア': g('都道府県の一覧') || g('都道府県'), 'メール': email, '受付中': '×',
      '大型犬OK': /乗せられない/.test(big) ? '×' : big ? '○' : '', '介助OK': yn(g('介護が必要な子'), /^受けられる/, /受けられない/),
      'メモ': '提携の申し込み ' + Utilities.formatDate(new Date(), TZ, 'yyyy/MM/dd HH:mm') + '（受付中は×。提携を始めるときに○）' + (same ? '／同じメールの行がほかにもあります' : ''),
      '車のタイプ': g('車'), '同乗できる人数': /できない/.test(ride) ? 0 : /以上/.test(ride) ? 9 : n(ride), '乗せられるペット数': /以上/.test(pets) ? 5 : n(pets),
      '荷物多めOK': /^載せられる/.test(g('大きな荷物')) ? '○' : /載せられない/.test(g('大きな荷物')) ? '×' : '',
      'ケージ必須': /なくても/.test(cage) ? '×' : /必要/.test(cage) ? '○' : '', 'ケージ貸し出し': /貸し出しあり/.test(cage) ? '○' : /貸し出しなし/.test(cage) ? '×' : '',
      '支払い方法': g('お支払い方法'), '支払いのタイミング': g('お支払いのタイミング'), '営業時間': g('受けられる時間帯'), '何時間前まで': lead,
      'お店の住所': g('お店の住所') || g('車が出発する場所'), 'お店の緯度経度': g('お店の位置'),
      'お迎えの範囲km': /遠く/.test(g('お迎えに行ける範囲')) ? '' : n(g('お迎えに行ける範囲')),
      '貸し出しケージの最大kg': /もっと大きい/.test(g('貸し出せるケージ')) ? 999 : n(g('貸し出せるケージ')),
      '送迎できる時間': /受けない/.test(g('時間外の依頼')) ? g('受けられる時間帯') : '',
      '大型犬の最大kg': /超え/.test(kg) ? 999 : n(kg), '大型犬の最大頭数': /乗せられない/.test(big) ? 0 : /以上/.test(big) ? 9 : n(big),
      'ペットだけOK': yn(g('ペットだけの送迎'), /^できる/, /できない/), 'ワクチン必須': /接種していなくても/.test(g('ワクチン')) ? '×' : '',
      '乗せられる動物': g('乗せられる動物'),
      'キャンセル規定': /かからない/.test(g('キャンセル料')) ? 'キャンセル料なし' : /当日はかかる/.test(g('キャンセル料')) ? '前日まで無料、当日は' + (g('当日のキャンセル料') || 'かかる') : g('キャンセル料'),
      '行き先の範囲': g('行き先までの距離'), '行き先の上限km': n(g('行き先までの上限')), 
      '大型犬1頭のときの大人': g('大きい子1頭のときの大人'), '大型犬2頭のときの大人': g('大きい子2頭のときの大人'), '大型犬3頭のときの大人': g('大きい子3頭のときの大人'),
      '大型犬4頭以上のときの大人': g('大きい子4頭のときの大人'), '小型だけで最大頭数のときの大人': g('小さい子だけで頭数がいちばん多いときの大人'), '大型犬と大きな荷物': g('大きい子と大きな荷物'),
      '介護でできること': g('介護でできること'), '介護で伺える人数': g('介護で伺える人数'),
      '介護で運べる体重': g('介護で運べる体重'), '介護の道具': g('介護の道具'), '介護の大型犬': g('介護が必要な大型犬'), '途中で寄る': g('途中で寄る'), 'ワクチンの証明': g('ワクチン'),
      '行けない地域': g('行けない地域'), '受けない依頼': g('受けない依頼'), '当日の締め切り時刻': g('当日の締め切り時刻'),
      '申し込みの内容': JSON.stringify(a).slice(0, 45000)
    };
    sh.appendRow(head.map(function (h) { return row[h] === undefined ? '' : row[h]; }));
    log_('提携の申し込みを提携先シートに入れました: ' + id + ' ' + co);
    return id;
  } finally { lock.releaseLock(); }
}

function receive_(p) {
  if (p.website) return { ok: true }; // 迷惑投稿よけ（人には見えない欄）
  var need = ['pref', 'pickup', 'dropoff', 'datetime', 'trip', 'species', 'weight', 'cage', 'care', 'riders', 'name', 'tel', 'email', 'contact'];
  for (var i = 0; i < need.length; i++) {
    if (!String(p[need[i]] || '').trim()) return { ok: false, error: 'missing ' + need[i] };
  }
  var pref = shortPref_(p.pref);
  var outsideCore = PREFS.indexOf(pref) < 0;
  var kyoto = outsideCore && kyotoIntakeBinding_();
  if (outsideCore && (!kyoto || !kyoto.enabled || PREF47.indexOf(pref) < 0)) return { ok: false, error: 'area' };
  // 日付だけ（YYYY-MM-DD）のときは、その日の終わりを期限にする
  var when = /^\d{4}-\d{1,2}-\d{1,2}$/.test(String(p.date || '')) ? parseJst_(p.date + 'T23:59') : parseJst_(p.datetime);
  if (!when) return { ok: false, error: 'datetime' };
  if (!p.date && when.getTime() - Date.now() < (CONFIG.MIN_LEAD_HOURS * 60 - 15) * 60000) return { ok: false, error: 'datetime' };

  // 往復を行きと帰りで別の会社に頼むとき（split=1）は、片道の依頼を2件つくる。それぞれ選んだ会社にだけ送る
  var split = p.split === '1' && p.trip === '往復';
  var legs = split ? [
    { p: legParams_(p, 'go'), label: '行き（往復の1/2）' },
    { p: withPick_(legParams_(p, 'back'), p.back_partner_id, p.back_quote_token, p.back_quote_expires), label: '帰り（往復の2/2）' }
  ] : [{ p: p, label: '' }];
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  var rows = [];
  // 二重送信よけ：LPは入力が同じなら同じ req_key を送る。6時間以内の同じ key には同じ受付番号を返す
  var key = String(p.req_key || '').slice(0, 200), cache = key ? CacheService.getScriptCache() : null;
  try {
    if (cache) {
      var dup = cache.get('req_' + key);
      if (dup) { var ids = dup.split(','); return ids.length > 1 ? { ok: true, id: ids[0], back_id: ids[1] } : { ok: true, id: dup }; }
    }
    var mode = '問い合わせ'; // 予約と見積もりを分けない（Nori 2026-11-01）。前の LP が送る mode は使わない
    var picks = split ? [] : picksOf_(p);
    if (!split && !picks.length) return { ok: false, error: 'selection_unavailable' };
    // 1社ずつ、表示した見積もりの署名を確かめる（複数社でも同じ）
    var sels = split ? legs.map(function (l) { return validateSelection_(l.p); }) : [(function () {
      var got = picks.map(function (x) { var q = {}; Object.keys(p).forEach(function (k) { q[k] = p[k]; }); return validateSelection_(withPick_(q, x.id, x.token, x.expires)); });
      var bad = got.filter(function (g) { return !g.ok; })[0];
      if (bad) return bad;
      if (got.length === 1) return got[0];
      var low = Math.min.apply(null, got.map(function (g) { return g.price.amount || Infinity; }));
      return { ok: true, partner: { id: got.map(function (g) { return g.partner.id; }).join(','), name: got.map(function (g) { return g.partner.name; }).join('、') },
        price: { amount: isFinite(low) ? low : '', text: got.map(function (g) { return g.partner.name + ' ' + g.price.text; }).join('／') } };
    })()];
    for (var k = 0; k < sels.length; k++) {
      if (!sels[k].ok) return split ? { ok: false, error: sels[k].error, leg: k ? 'back' : 'go' } : sels[k];
    }
    // 新しい地域を全社に解放しない。署名を検証できた京都の単独依頼だけが例外。
    if (outsideCore && sels.some(function(sel) { return sel.partner.id !== kyoto.id; })) return { ok:false,error:'area' };
    var sh = sheet_(SHEET_REQ);
    var head = ensureReqHeaders_(sh);
    var ids = legs.map(function () { return newId_(sh); });
    for (var t = 0; ids[1] && ids[1] === ids[0] && t < 20; t++) ids[1] = newId_(sh); // 2件が同じ番号にならないように
    legs.forEach(function (l, n) {
      var q = l.p, selection = sels[n], at = n ? parseJst_(q.datetime) : when;
      var r = {
        '受付番号': ids[n], 'ペアの受付番号': split ? ids[1 - n] : '', '受付日時': new Date(), '状態': ST.OPEN, '都府県': pref,
        'お迎えの場所': clip_(q.pickup), '行き先': clip_(q.dropoff), '希望日時': at, '片道・往復': clip_(q.trip),
        '種類': clip_(p.species), '犬種・猫種': clip_(p.breed), '体重kg': Number(p.weight) || '', '年齢': clip_(p.age),
        '性別': clip_(p.sex), 'キャリー': clip_(p.cage), '介助': clip_(p.care), '同乗人数': clip_(p.riders),
        'お名前': clip_(p.name), '電話番号': "'" + clip_(p.tel), 'メール': clip_(p.email).trim(), '連絡方法': clip_(p.contact),
        'メモ': clip_(p.notes, 1000), '通知段階': 0, '通知した提携先': '',
        'ペット数': Number(p.pet_count) || 1, 'ペット詳細': clip_(p.pets, 1000), '日付のみ': p.date && !split ? '○' : '',
        '経由地': clip_(q.via), 'ペットJSON': clip_(p.pets_json, 5000),
        '概算km': split ? '' : Number(p.est_km) || '', '概算料金': selection.price.amount || '', '荷物': clip_(p.luggage),
        '帰りの日時': parseJst_(q.return_datetime) || '', '帰りのお迎え': clip_(q.return_pickup), '帰りの行き先': clip_(q.return_dropoff),
        '待ち時間（分）': clip_(p.wait_time, 20),
        '概算料金の表示': selection.price.text, '指定した提携先ID': selection.partner.id, '指定した提携先': selection.partner.name,
        '区間': l.label, '依頼の種類': mode
      };
      sh.appendRow(head.map(function (h) { return r[h] === undefined ? '' : r[h]; }));
      // 数字の列が「日付」の書式になっていると、読み出したときに日付になってしまうので、書式を数字に固定する
      var last = sh.getLastRow();
      [['体重kg', '0.#'], ['ペット数', '0'], ['概算km', '0.0'], ['概算料金', '#,##0'], ['待ち時間（分）', '@'], ['概算料金の表示', '@']].forEach(function (f) {
        var c = head.indexOf(f[0]);
        if (c >= 0) sh.getRange(last, c + 1).setNumberFormat(f[1]);
      });
      SpreadsheetApp.flush();
      rows.push(r);
    });
    if (cache) cache.put('req_' + key, rows.map(function (r) { return r['受付番号']; }).join(','), 21600);
  } finally {
    lock.releaseLock();
  }
  rows.forEach(function (r) {
    r['電話番号'] = String(r['電話番号']).replace(/^'/, '');
    sendReceipt_(r);
    var sent = sendWave_(r['受付番号'], 1);
    notifyAdmin_((isTest_(r) ? '【テスト】' : '') + '新しいご依頼 ' + r['受付番号'] + (r['区間'] ? '・' + r['区間'] : '') + '（' + pref + '・' + whenText_(r) + '）',
      rideText_(r) + '\n\nお名前：' + r['お名前'] + '\n電話：' + r['電話番号'] + '\nメール：' + r['メール'] + '\n連絡方法：' + r['連絡方法'] +
      '\n\nお知らせした提携先：' + (sent || 'なし（このエリアの提携先がいません）') + '\n\n▼ 手配ページ（LINEで送る・決定の入力）\n' + adminUrl_(r['受付番号']));
  });
  return split ? { ok: true, id: rows[0]['受付番号'], back_id: rows[1]['受付番号'] } : { ok: true, id: rows[0]['受付番号'] };
}

// 往復を2社に分けた依頼の件名につける印（「・行き」「・帰り」）
function legTag_(r) { return r && r['区間'] ? '・' + String(r['区間']).replace(/（.*$/, '') : ''; }

// 帰りの選択（back_*）を、片道の依頼として確かめる形（partner_id など）に入れ替える
function withPick_(q, id, token, expires) {
  q.partner_id = id; q.quote_token = token; q.quote_expires = expires;
  return q;
}

/* ───────── 提携先へのお知らせ ───────── */

// stage 1: そのエリアの提携先 / stage 2: 近くのエリア＋全国対応
// 戻り値：お知らせした提携先名（カンマ区切り）
function sendWave_(id, stage) {
  var row = findReq_(id);
  if (!row || row.data['状態'] !== ST.OPEN) return '';
  var r = row.data;
  var already = String(r['通知した提携先'] || '').split(',').filter(String);
  var selected = pickedIds_(r);
  if (selected.length && stage !== 1) return '';
  var pool = selected.length ? selectionCandidates_(r).filter(function(pt) { return selected.indexOf(pt.id) >= 0; }) : pickPartners_(r, stage);
  var kyoto = kyotoIntakeBinding_();
  var targets = pool.filter(function (pt) {
    return already.indexOf(pt.id) < 0 &&
      (!kyotoIntakeRow_(kyoto, pt) || selected.indexOf(pt.id) >= 0 && isAsk_(r) && kyotoIntakeFits_(kyoto, pt, r)) &&
      (pt.id !== KASUKABE_INTAKE_ID ||
      selected.indexOf(pt.id) >= 0 && isAsk_(r) && kasukabeIntakeFits_(pt, r));
  });
  // 第1段で誰もいなければ、すぐ第2段の相手にも送る
  if (!selected.length && stage === 1 && targets.length === 0) {
    stage = 2;
    targets = pickPartners_(r, 2).filter(function (pt) { return already.indexOf(pt.id) < 0; });
  }
  var manual = [];
  targets = targets.filter(function (pt) {
    var target = pt;
    // 公式LINEの掲載情報は残すが、検証済みメール以外に申込内容を流さない。
    if (pt.id === KASUKABE_INTAKE_ID) {
      var mailbox = kasukabeIntakeMailbox_();
      if (!mailbox || !kasukabeIntakeFits_(pt, r) || String(pt.email || '').trim().toLowerCase() !== mailbox) return false;
      target = Object.assign({}, pt, {email:mailbox, lineId:'', oaId:'', lineUrl:''});
    }
    var how = deliver_(target, (isAsk_(r) ? '【空き状況と料金のお問い合わせ】' : isQuoteReq_(r) ? '【お見積もりのご依頼】' : '【新しいご依頼】') + r['都府県'] + '・' + whenText_(r), requestText_(r, pt), r, requestHtml_(r, pt));
    if (how === 'manual') manual.push(pt.name);
    return !!how;
  });
  already = already.concat(targets.map(function (pt) { return pt.id; }));
  setReq_(row.rowIndex, { '通知段階': stage, '通知した提携先': already.join(',') });
  log_(id + ' 第' + stage + '段 お知らせ: ' + (targets.map(function (pt) { return pt.id; }).join(',') || 'なし'));
  if (manual.length) {
    notifyAdmin_('LINEで送ってください ' + id + '（' + manual.length + '社）', 'LINE公式アカウントだけで受け付けている会社があります。\n下の手配ページで、会社ごとの「LINEで依頼を送る」を押してください。文面は入力済みなので、LINEが開いたら送信を押すだけです。\n\n' +
      manual.join('、') + '\n\n▼ 手配ページ\n' + adminUrl_(id));
  }
  return targets.map(function (pt) { return pt.name; }).join('、');
}

/* ───────── 提携先への文面 ───────── */

function requestText_(r, pt) {
  return pt.name + ' ' + (pt.person ? pt.person + '様' : 'ご担当者さま') + '\n\n' +
    'ペットタクシーの検索サイト「' + CONFIG.SERVICE_NAME + '」です。飼い主さんから、送迎のお問い合わせが届きました。\n' +
    (isAsk_(r) ? '★飼い主さんのお名前・ご連絡先は、飼い主さんが予約を確定した時点でお知らせします。\n★お返事の内容（お迎え時刻・確定料金）は、お返事から' + CONFIG.QUOTE_VALID_HOURS + '時間（お迎えの' + cutoffText_() + '前まで）有効です。そのあいだに飼い主さんが予約を確定したときは、お引き受けください。お返事のあとにほかのご予約が入ったときは、お返事のリンクを開いて「このお返事を取り下げる」を押してください。\n\n' : '★お客さまのお名前・ご連絡先は、引き受けが決まった時点でお知らせします（リンクから引き受けた場合はその場で表示されます）。\n\n') +
    rideText_(r) + retAsk_(r) + waitRuleForPartner_(r) + estText_(r) + '\n■ お支払い：' + payForPartner_(pt) + askText_(pt, r) + '\n\n' +
    (isAsk_(r) ? '空き状況と料金のお問い合わせです' + (pickedIds_(r).length > 1 ? '（お客さまが選んだ' + pickedIds_(r).length + '社にお声がけしています）' : '') + '。お受けいただける場合は、下のリンクから' + inputWord_(r) + '（税込）をご入力ください（数字を入れるだけです）。お客さまが内容を見て「予約する」を押した時点で決まり、お名前・ご連絡先をお知らせします。\n'
      : isQuoteReq_(r) ? 'お見積もりのご依頼です。お客さまは、ほかの会社のお見積もりとくらべて1社を選びます。\nお受けいただける場合は、下のリンクから' + inputWord_(r) + '（税込）をご入力ください（数字を入れるだけです）。お客さまが貴社を選んだら、お名前・ご連絡先をお知らせします。\n'
      : needsChoice_(r) ? 'お客さまが選んだ' + pickedIds_(r).length + '社にお声がけしています。お受けいただける場合は、下のリンクから' + inputWord_(r) + '（税込）をご入力ください（数字を入れるだけです）。お客さまが引き受けた会社の中から1社を選んだ時点で決まり、お名前・ご連絡先をお知らせします。\n'
      : 'お受けいただける場合は、下のリンクから' + inputWord_(r) + '（税込）をご入力ください（数字を入れるだけです。先着1社）。\n') + acceptUrl_(r['受付番号'], pt.id) +
    '\n\nご返信でお答えいただく場合は、次のどちらかでお願いします。\n' +
    '・受けられる：' + (r['日付のみ'] ? 'お迎え時刻〇時〇分・' : '') + '一般道〇円・高速を使う場合〇円（高速代込み。使わないなら「なし」）' + (isRound_(r) ? '・帰りは「待つ」か「あとで迎え」か' : '') + '\n' +
    '・難しい\n\n' +
    '※ご質問（ペットの様子・建物の入り方など）は、決まったあとにお客さまへ直接お聞きください。\n' +
    '※ご都合が合わない場合、お返事は不要です。';
}

// 引き受ける前に確かめてほしいこと（会社の答えがまだ分からない条件）
function askText_(pt, r) {
  var a = checks_(pt, r).ask;
  return a.length ? '\n\n■ 引き受ける前にご確認ください（できない場合はお受けにならないでください）\n' + a.map(function (x) { return '・' + x; }).join('\n') : '';
}

// お客さまに表示した料金の目安（LPの概算）。無いときは何も足さない
function estText_(r) {
  var fare = num_(r['概算料金']), km = num_(r['概算km']);
  if (!fare) return '';
  return '\n■ お客さまに表示した料金の目安：' + estShown_(r) + (km && !/km/.test(estShown_(r)) ? '（約' + (Math.round(km * 10) / 10) + 'km）' : '') + '\n　※実際の料金は貴社の料金でご提示ください';
}

// LPのフォームに出したとおりの表示（例「11,300〜13,900円」）。無ければ数字から
function estShown_(r) { return roundYenText_(String(r['概算料金の表示'] || '').trim() || yen_(num_(r['概算料金'])) + '〜'); }
// 料金の目安（概算）は100円単位にまるめて伝える（Nori 2026-11-01「1円単位まで出さない方がいい」）。確定料金はまるめない
function roundYenText_(s) { return String(s).replace(/(\d{1,3}(?:,\d{3})+|\d+)円/g, function (m, d) { var v = Number(d.replace(/,/g, '')); return v >= 100 ? yen_(Math.round(v / 100) * 100) : m; }); }

function isRound_(r) { return /往復/.test(String(r['片道・往復'] || '')); }
var RET_WAYS = ['待つ（病院などで終わるまで待機）', 'あとで迎え（一度戻って、帰りの時刻に迎えに行く）'];
// 往復のときだけ：待つか一度戻るかは、お客さまの料金が安くなるほうを会社に選んでもらう
function retAsk_(r) {
  return isRound_(r) && !r['帰りのやり方'] ? '\n■ 帰りのやり方：病院などで待つか、一度戻ってあとで迎えに行くかは、お客さまの料金が安くなるほうを貴社で選んでください（確定料金は選んだやり方の往復の合計で）' : '';
}
// 往復の待ち時間は、当日の実際の待ち時間で精算してもらう（Nori 2026-11-09「事業者側にもそこは実際の時間で精算してもらうように」）
// 当日の道路事情（渋滞・通行止め・道順の変更）で料金表どおりに変わる分も、実際の時間・道のりで精算してもらう（Nori 2026-11-09「当日の道路事情などで料金は変わる可能性もある」）
function waitRuleForPartner_(r) {
  return (isRound_(r) ? '\n■ 待ち時間の料金：病院などで待つときは、当日の実際の待ち時間で精算してください。待つやり方の確定料金は、お問い合わせの帰りの時刻まで待った場合の金額でお返事ください' : '') +
    '\n■ 当日の精算：当日の道路事情（渋滞・通行止め・道順の変更など）' + (isRound_(r) ? 'や待ち時間' : '') + 'で貴社の料金表どおりに料金が変わる分は、実際の時間・道のりで精算してください（お客さまにも、当日の事情で最終的なお支払いが変わることがあるとお伝えしています）';
}
// お客さまへの当日の精算の注意。当てはまらない会社には出さない（Nori 2026-11-09「当てはまらない会社は対象外」）：
// 待機料金なし（料金表の wait.yen が0）の会社は待ち時間、「渋滞でも追加料金なし」の会社は交通事情を書かない
function feeFlags_(pt) {
  var d = pt && openDisplay_(pt.id), w = d && d.fare && d.fare.wait;
  return { noWait: !!(w && w.yen === 0), noJam: !!(d && (d.points || []).indexOf('渋滞でも追加料金なし') >= 0) };
}
function changeNote_(pt) {
  var f = feeFlags_(pt);
  return [f.noJam ? '' : '当日の交通事情', f.noWait ? '' : '待ち時間', '道順・行き先の変更'].filter(String).join('・') + 'などで、実際の料金が変わることがあります。';
}
function waitRuleForCustomer_(r, pt) {
  return isRound_(r) && !feeFlags_(pt).noWait ? '　※病院などで待っていてもらうときの待ち時間の料金は、当日の実際の待ち時間で精算します。用事が長引いたときなど、最終的なお支払いは上の料金から変わることがあります。\n' : '';
}
function retWayOf_(v) { return RET_WAYS.filter(function (w) { return w === v; })[0] || ''; }
function retSelect_() {
  return '<label>帰りのやり方（お客さまの料金が安くなるほう）<select name="ret_way" required><option value="">選んでください</option>' +
    RET_WAYS.map(function (w) { return '<option>' + esc_(w) + '</option>'; }).join('') + '</select></label>';
}

function decidedText_(r, pt) {
  return pt.name + ' ' + (pt.person ? pt.person + '様' : 'ご担当者さま') + '\n\nありがとうございます。こちらのご依頼をお願いすることになりました。\nお客さまへ直接ご連絡をお願いします。\n\n' + customerForPartner_(r) +
    '\n\n▼ やむを得ずお受けできなくなったとき（押すとお客さまにお知らせし、このご予約は取り消しになります）\n' + partnerCancelUrl_(r['受付番号'], pt.id) +
    '\n\n当サイトへのご連絡（お客さまとの間で困ったこと、条件の変更など）は、このメールに返信してください。';
}

function closedText_(r, pt) {
  return pt.name + ' ' + (pt.person ? pt.person + '様' : 'ご担当者さま') + '\n\n' + CONFIG.SERVICE_NAME + 'です。先日ご相談した ' + whenText_(r) + ' のご依頼（受付番号 ' + r['受付番号'] + '）は、締め切りとなりました。\nご確認いただき、ありがとうございました。またよろしくお願いします。';
}

function cancelText_(r, pt) {
  return pt.name + ' ' + (pt.person ? pt.person + '様' : 'ご担当者さま') + '\n\nお客さまがご依頼を取り消されました。お迎えは不要です。\n\n受付番号：' + r['受付番号'] + '\nお迎え予定：' + fmt_(r['お迎え予定']) + '\nお客さま：' + r['お名前'] + ' 様\n\nキャンセル料がかかる場合は、貴社のキャンセル規定にしたがって、お客さまへ直接ご案内ください（お客さまにも、規定によりキャンセル料がかかることがあるとお伝えしています）。\n\nご対応いただきありがとうございました。';
}

// お客さまに見せる会社の連絡先だけを差しかえた写し（会社あての送信は元の pt を使う）
function custPt_(pt, tel, mail) {
  if (!pt) return pt;
  var o = {};
  Object.keys(pt).forEach(function (k) { o[k] = pt[k]; });
  if (tel || mail) { o.tel = String(tel || '').trim(); o.email = String(mail || '').trim(); }
  return o;
}
// 決まった会社の、お客さま向けの連絡先（返事で会社が入れたもの。なければ提携先シート）
function decidedPt_(r) {
  return custPt_(partnerById_(r['決定した提携先ID']), r['会社の連絡先（電話）'], r['会社の連絡先（メール）']);
}
// 返事の画面で会社が入れた連絡先を確かめる。電話かメールの少なくとも一つ
function replyContact_(q, pt) {
  if (q.ctel === undefined && q.cmail === undefined) return { tel: '', mail: '' }; // 欄のない古い画面からの返事は提携先シートの連絡先のまま
  var tel = String(q.ctel || '').replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/[ー－―]/g, '-').trim();
  var mail = String(q.cmail || '').trim();
  var digits = tel.replace(/[^\d]/g, '');
  if (tel && (!/^[\d\-+() ]+$/.test(tel) || digits.length < 10 || digits.length > 11)) return { err: '電話番号の形が正しくありません（10〜11けたの数字）。' };
  if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return { err: 'メールアドレスの形が正しくありません。' };
  if (!tel && !mail) return { err: 'お客さまからの連絡を受ける電話番号かメールアドレスを、少なくとも一つ入れてください。' };
  return { tel: tel, mail: mail };
}

// 予約が確定したあと、お客さまが会社に直接連絡するための連絡先（Nori 2026-11-09「おすすめ通りでOK」：
// 会社が遅れた・来ないときにお客さまが困らないように。電話番号はサイトには出さず、確定したお客さまへのメールにだけ書く）
function partnerContactText_(pt) {
  var c = [pt.tel ? '電話 ' + pt.tel : '', pt.email ? 'メール ' + pt.email : ''].filter(String).join('／');
  return c ? '■ ' + pt.name + 'の連絡先：' + c + '\n' : '';
}

// 確定後の取り消し・キャンセル料の案内（同）
function cancelAfterText_(pt) {
  var rule = String(pt.cancelRule || '').trim();
  return '確定後の取り消しには「' + pt.name + '」のキャンセル規定' + (rule ? '（' + rule + '）' : '') + 'が適用され、キャンセル料がかかることがあります。キャンセル料のお支払いは、ペットタクシーへ直接です（当サイトのキャンセル料はありません）。';
}

/*ROJIN_REVIEWS*/var ROJIN_REVIEW_PLACES = {"R105": {"place": "ChIJ81wI9zmHImARhtAOqSSG7xo", "name": "ペットケアサロンえがお", "addr": "千葉県佐倉市井野1327-2", "tel": "080-1351-9457"}, "R048": {"place": "ChIJHXNDl1lhGGAROzTX8FtPFKk", "name": "まるねこ", "addr": "東京都大田区羽田3-16-10", "tel": ""}};/*/ROJIN_REVIEWS*/
/*PUBLIC_PAUSE*/var PUBLIC_PAUSE = ["D5598693", "P066"];/*/PUBLIC_PAUSE*/
/*NO_ASK*/var NO_ASK = ["D0437ae3", "D06b72ea", "D0d1c8b4", "D1834601", "D18363bd", "D1c2a5e3", "D1e44e13", "D1f53c72", "D2a4caa6", "D3413153", "D3c85024", "D3f74ac5", "D40a4aa0", "D436a86d", "D45d6d56", "D4adf70b", "D5f32b1e", "D6125f28", "D678e01f", "D68f9d95", "D692c9a6", "D6c3b09b", "D713b363", "D72024d3", "D72ab934", "D7847612", "D7922e74", "D7b1113f", "D7c41c5f", "D7d26cb4", "D7d574bf", "D83f23cc", "D853ae97", "D874b316", "D8da1ced", "D91cc62f", "D98b1024", "Da9518d0", "Daed391e", "Daf1e25b", "Db28bc5b", "Db405639", "Db508c4d", "Db9067d3", "Dbcd4199", "Dbf4a40c", "Dc2d8672", "Dd6859ef", "Ddc3e31e", "De3f35f2", "De65cb2d", "Dedcfcd2", "Df31960d", "Df997a81", "Dfad4b87", "Dfc6c94f", "Dfcb8480"];/*/NO_ASK*/
function publicPaused_(id) { return PUBLIC_PAUSE.indexOf(id) >= 0; }

function pickPartners_(r, stage) {
  var kyoto = kyotoIntakeBinding_();
  var pref = r['都府県'];
  var areas = stage === 1 ? [pref] : (NEIGHBORS[pref] || []).concat(['全国']);
  var care = r['介助'] === '必要';
  return partners_().filter(function (pt) {
    if (!pt.active || publicPaused_(pt.id) || pt.id === KASUKABE_INTAKE_ID || kyotoIntakeRow_(kyoto, pt)) return false; // 春日部は利用者が明示的に選んだ依頼だけ
    if ((CONFIG.SHOW_ALL_CANDIDATES && !isOpen_(pt.id)) || isDisplayOnly_(pt.id)) return false; // 全社準備中のあいだ（受け付けを始めた会社を除く）・表示だけの会社には送らない
    if (!fitsCar_(pt, r)) return false;
    if (!fitsCage_(pt, r)) return false;
    if (!inTime_(pt, r)) return false;
    if (care && !pt.careOk) return false;
    if (checks_(pt, r).ng.length) return false;
    if (!reachable_(pt)) return false; // 自動で届けられない提携先は対象外
    if (stage === 2 && pt.areas.indexOf(pref) >= 0) return false; // 第1段の相手
    return pt.areas.some(function (a) { return areas.indexOf(a) >= 0; });
  });
}

function partners_() {
  var sh = sheet_(SHEET_PARTNER);
  var vals = sh.getDataRange().getValues();
  var h = vals[0];
  var col = function (name) { return h.indexOf(name); };
  var no = function (v) { return /^(×|x|✕|いいえ|no|false|0|停止|休み)$/i.test(String(v).trim()); };
  // ○ = true / × = false / 空欄 = null（わからない）
  var cell = function (name) { var x = col(name) < 0 ? '' : v[col(name)]; return x == null ? '' : String(x).trim(); };
  var tri = function (name) {
    var t = cell(name);
    return t === '' ? null : !no(t);
  };
  // 数字だけ取り出す。空欄は null
  var num = function (name) {
    var m = cell(name).match(/\d+/);
    return m ? Number(m[0]) : null;
  };
  var out = [];
  for (var i = 1; i < vals.length; i++) {
    var v = vals[i];
    var id = String(v[col('ID')]).trim();
    if (!id) continue;
    out.push({
      row: i + 1, id: id, name: String(v[col('事業者名')]).trim(), person: String(v[col('担当者名')]).trim(),
      areas: String(v[col('対応エリア')]).split(/[,、，\s・\/]+/).map(shortPref_).filter(String),
      email: String(v[col('メール')]).trim(), tel: String(v[col('電話番号')]).trim(),
      oaId: normOaId_(col('LINE公式ID（先方）') >= 0 ? v[col('LINE公式ID（先方）')] : ''),
      lineUrl: lineUrlOf_(col('LINE公式ID（先方）') >= 0 ? v[col('LINE公式ID（先方）')] : ''),
      active: !no(v[col('受付中')]), careOk: !no(v[col('介助OK')]),
      lineCode: String(v[col('LINE登録コード')]).trim(), lineId: String(v[col('LINE userId')]).trim(),
      animals: animalsOf_(cell('乗せられる動物')), big: tri('大型犬OK'), luggage: tri('荷物多めOK'), riders: num('同乗できる人数'), pets: num('乗せられるペット数'),
      car: cell('車のタイプ'), cancelRule: cell('キャンセル規定'),
      cageMust: cell('ケージ必須'), cageLend: tri('ケージ貸し出し'),
      payMethod: cell('支払い方法'), payWhen: cell('支払いのタイミング'),
      hours: cell('営業時間'), lead: num('何時間前まで'),
      careTri: tri('介助OK'), rideHours: cell('送迎できる時間'), maxKg: num('大型犬の最大kg'), maxBig: num('大型犬の最大頭数'),
      lendKg: num('貸し出しケージの最大kg'), petOnly: tri('ペットだけOK'), vacMust: tri('ワクチン必須'),
      destScope: cell('行き先の範囲'), destKm: num('行き先の上限km'), combo: [comboOf_(cell('小型だけで最大頭数のときの大人')), comboOf_(cell('大型犬1頭のときの大人')), comboOf_(cell('大型犬2頭のときの大人')),
        comboOf_(cell('大型犬3頭のときの大人')), comboOf_(cell('大型犬4頭以上のときの大人'))], comboLug: tri3_(cell('大型犬と大きな荷物')),
      shopLL: (function (t) { var m = toHalf_(t).match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/); return m ? { lat: Number(m[1]), lng: Number(m[2]) } : null; })(cell('お店の緯度経度')),
      radiusKm: num('お迎えの範囲km'),
      careBig: tri3_(cell('介護の大型犬')), careBigSet: !!cell('介護の大型犬'), careCan: cell('介護でできること'), careStaff: num('介護で伺える人数'), careStaffMore: /増や/.test(cell('介護で伺える人数')),
      careKg: /超え/.test(cell('介護で運べる体重')) ? Infinity : num('介護で運べる体重'), careTools: cell('介護の道具'), via: tri3_(cell('途中で寄る')),
      vacProof: cell('ワクチンの証明'),
      ngPrefs: cell('行けない地域').split(/[・、,，\s]+/).map(shortPref_).filter(function(x) { return PREF47.indexOf(x) >= 0; }), ngIsland: /離島/.test(cell('行けない地域')),
      rideGePick: /乗る距離が/.test(cell('受けない依頼'))
    });
  }
  return out;
}

// 申し込みの答え（受けられる／相談して決める／受けられない、できる／できない、○／×）→ true / false / null（相談・空欄＝分からない）
function tri3_(v) {
  v = String(v || '').trim();
  if (!v || /相談/.test(v)) return null;
  if (/^(×|✕|x|いいえ|no)$/i.test(v) || /受けられない|乗せられない|できない/.test(v)) return false;
  return true;
}
// 組み合わせの答え → 一緒に乗れる大人の人数。-1＝その頭数は乗せられない、null＝分からない
function comboOf_(v) {
  v = String(v || '').trim();
  if (!v) return null;
  if (/乗せられない|^×$/.test(v)) return -1;
  if (/乗れない|ペットだけ/.test(v)) return 0;
  if (/以上/.test(v)) return 9;
  var m = toHalf_(v).match(/\d+/);
  return m ? Number(m[0]) : null;
}
// 47都道府県（行き先の住所から都道府県を読む）
var PREF47 = ['北海道','青森','岩手','宮城','秋田','山形','福島','茨城','栃木','群馬','埼玉','千葉','東京','神奈川','新潟','富山','石川','福井','山梨','長野','岐阜','静岡','愛知','三重','滋賀','京都','大阪','兵庫','奈良','和歌山','鳥取','島根','岡山','広島','山口','徳島','香川','愛媛','高知','福岡','佐賀','長崎','熊本','大分','宮崎','鹿児島','沖縄'];
function prefIn_(t) {
  t = String(t || '');
  var hit = PREF47.filter(function (x) { return t.indexOf(x === '北海道' ? x : x + (x === '東京' ? '都' : /^(大阪|京都)$/.test(x) ? '府' : '県')) >= 0; });
  return hit.length === 1 ? hit[0] : '';
}

// 届けられる窓口があるか（電話だけの会社は対象外）
function reachable_(pt) {
  return !!(pt.email || (pt.lineId && CONFIG.LINE_CHANNEL_ACCESS_TOKEN) || pt.oaId || pt.lineUrl);
}

// 依頼の中身（人数・ペット数・大型犬・荷物）
function needs_(r) {
  var m = String(r['同乗人数'] || '').match(/\d+/);
  return {
    riders: m ? Number(m[0]) : 1,
    pets: Number(r['ペット数']) || 1,
    big: Number(r['体重kg']) >= CONFIG.LARGE_DOG_KG,
    luggage: /多/.test(String(r['荷物'] || ''))
  };
}

// ケージの希望に合うか（お客さまの「キャリー」欄：持ち込む／なし／借りたい、「・」区切りで複数あり）
// ・借りたい → 「ケージ貸し出し」が×の会社は対象外（空欄は外さず、checks_ で会社が確かめる）
// ・なし     → 「ケージ必須」が○の会社は対象外。「ペットだけ」の会社は、飼い主さんが乗らないときだけ対象外
// ・どれでも → 会社のやり方に合わせられるので、しぼりこまない
function fitsCage_(pt, r) {
  var c = String(r['キャリー'] || '');
  var rent = /借り|持っていない/.test(c), none = /なし/.test(c);
  if (rent && pt.cageLend === false) return false;
  if (none) {
    var must = pt.cageMust;
    if (must !== '' && !/^(×|✕|x|X|いいえ|不要|NG)$/.test(must)) {
      if (!/ペットだけ/.test(must)) return false;
      if (needs_(r).riders === 0) return false;
    }
  }
  return true;
}

// 間に合うか：メールを読めるのは営業時間だけ。読める時刻からお迎えまで「何時間前まで」以上あること
function inTime_(pt, r, now) {
  var lead = pt.lead === null || pt.lead === undefined ? CONFIG.DEFAULT_LEAD_HOURS : pt.lead;
  var at = parseJst_(defaultAt_(r));
  if (!at) return true;
  var seen = nextOpen_(now ? new Date(now) : new Date(), pt.hours || CONFIG.DEFAULT_PARTNER_HOURS);
  return at.getTime() - seen.getTime() >= lead * 3600000;
}

// 「8-18」「8:00〜18:00」→ [8, 18]。日をまたぐ「20-5」「20時〜翌5時」→ [20, 5]
function hoursOf_(v) {
  var m = toHalf_(v).match(/(\d{1,2})(?::\d{2})?\s*時?\s*[-~〜～]\s*翌?\s*(\d{1,2})/);
  return m ? [Number(m[1]), Number(m[2])] : [0, 24];
}
// hr（0〜24の時刻）が時間帯 h に入っているか（日をまたぐ時間帯も）
function inHours_(hr, h) {
  return h[0] <= h[1] ? hr >= h[0] && hr < h[1] : hr >= h[0] || hr < h[1];
}

// その時刻が営業時間ならそのまま、外なら次に開く時刻（日本時間）
function nextOpen_(d, hours) {
  var h = hoursOf_(hours), j = new Date(d.getTime() + 9 * 3600000), hr = j.getUTCHours() + j.getUTCMinutes() / 60;
  if (inHours_(hr, h)) return d;
  var day = Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate()) + (h[0] <= h[1] && hr >= h[1] ? 86400000 : 0);
  return new Date(day + (h[0] - 9) * 3600000);
}

// from〜to のうち、営業時間に入っている分数
function openMinutes_(from, to, hours) {
  var t = new Date(from).getTime(), end = new Date(to).getTime(), min = 0;
  for (var guard = 0; t < end && guard < 30; guard++) {
    var o = nextOpen_(new Date(t), hours).getTime();
    if (o >= end) break;
    var j = new Date(o + 9 * 3600000), close = Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate()) + (hoursOf_(hours)[1] - 9) * 3600000;
    var stop = Math.min(close, end);
    min += Math.max(0, stop - o) / 60000;
    t = stop + 1;
  }
  return min;
}

// 車に乗るか。分かっている値だけで外す（空欄は外さず、checks_ の「確かめること」で会社が引き受けるときに確かめる。
// 前は空欄を軽バンとみなして黙って外していたので、3匹以上・荷物多めで受けられる会社も出なかった。2026-10-31）
function fitsCar_(pt, r) {
  var n = needs_(r);
  if (pt.riders !== null && n.riders > pt.riders) return false;
  if (pt.pets !== null && n.pets > pt.pets) return false;
  if (n.big && pt.big === false) return false;
  if (n.luggage && pt.luggage === false) return false;
  return true;
}

// 依頼の条件を会社ごとに1つずつ確かめる。ng＝受けられないと分かっている（候補に出さない）、
// ask＝会社の答えがまだ分からない、または組み合わせ次第の条件（候補には出し、引き受けるときに会社がチェックして確かめる。Nori 2026-10-31）
function petsOf_(r) {
  var a;
  try { a = JSON.parse(r['ペットJSON'] || '[]'); } catch (e) { a = []; }
  if (!Array.isArray(a) || !a.length) a = [{ weight: r['体重kg'], care: r['介助'] }];
  if (a.length === 1 && !a[0].species) a[0].species = r['種類'];
  return a.map(function (p) { return { kg: Number(p.weight) || 0, care: p.care || '', vac: p.vaccine === '済', sp: String(p.species || ''), breed: String(p.breed || ''), need: (p.care_need || []).concat(p.care_note ? [p.care_note] : []), needList: p.care_need || [],
    rabies: p.rabies === '済' }; });
}
// 犬・猫のほかの子の種類（small＝うさぎ・フェレット・ハムスターなどの小動物、bird＝鳥、reptile＝爬虫類・両生類、fish＝魚、other＝そのほか）。犬・猫なら ''
// フォームの「その他」で選んだ種類（種類の欄に入る）と、くわしい種類の欄から読む（Nori 2026-10-31「犬、猫以外の動物の利用もできる事業者さん」）
function animalKind_(p) {
  var sp = String(p.sp || ''), t = sp + ' ' + String(p.breed || '');
  if (!sp || /^(犬|猫)$/.test(sp)) return '';
  if (/鳥|インコ|オウム|文鳥|カナリア/.test(t)) return 'bird';
  if (/爬虫|両生|カメ|亀|トカゲ|ヘビ|蛇|カエル|イモリ/.test(t)) return 'reptile';
  if (/魚|金魚|メダカ|鯉/.test(t)) return 'fish';
  if (/うさぎ|ウサギ|フェレット|ハムスター|モルモット|チンチラ|リス|りす|ハリネズミ|デグー|小動物/.test(t)) return 'small';
  return 'other';
}
// 提携先シートの「乗せられる動物」を読む。例「犬・猫」「犬・猫・うさぎ・鳥」「犬のみ」「すべて」。空欄は null（分からない）
function animalsOf_(t) {
  t = String(t || '').trim();
  if (!t) return null;
  if (/すべて|全て|なんでも|何でも|制限なし/.test(t)) return { all: true };
  var a = { all: false };
  if (/犬/.test(t)) a.dog = true;
  if (/猫/.test(t)) a.cat = true;
  if (/小動物|うさぎ|ウサギ|フェレット|ハムスター|モルモット|チンチラ|ハリネズミ/.test(t)) a.small = true;
  if (/鳥|インコ|オウム|文鳥/.test(t)) a.bird = true;
  if (/爬虫|両生|カメ|亀|トカゲ|ヘビ|蛇/.test(t)) a.reptile = true;
  if (/魚|金魚|メダカ/.test(t)) a.fish = true;
  return a;
}
// true＝乗せられる、false＝乗せない、null＝分からない（確かめてもらう）
function partnerAnimalOk_(pt, kind) {
  var a = pt && pt.animals;
  if (!a) return null;
  if (a.all) return true;
  return !!a[kind];
}
var ANIMAL_LABEL = {small:'小動物', bird:'鳥', reptile:'爬虫類', fish:'魚', other:'犬・猫のほかの子'};
// 表示だけの会社が、犬・猫のほかの子を乗せられるか。true＝サイトに書いてある、false＝断る・犬猫のみと書いてある、null＝分からない
function displayAnimalOk_(c, kind) {
  var a = c.animals || {};
  if ((a.no || []).indexOf(kind) >= 0 || a.only) return false;
  if (a.all || (a.ok || []).indexOf(kind) >= 0) return true;
  return null;
}

// 軽バン（スズキ エブリイ・ホンダ N-VAN・ダイハツ ハイゼット/アトレー など）か。予約シート「車のタイプ」から読む
function isVan_(pt) { return /軽バン|エブリ|N-?VAN|ハイゼット|アトレー|クリッパー/i.test(String(pt.car || '')); }
function checks_(pt, r) {
  var ng = [], ask = [], n = needs_(r), pets = petsOf_(r);
  var bigs = pets.filter(function (p) { return p.kg >= CONFIG.LARGE_DOG_KG; }), maxKg = Math.max.apply(null, pets.map(function (p) { return p.kg; }));
  // 時間：お迎え（往復なら帰りも）が送迎できる時間に入っているか
  [r['希望日時'], r['帰りの日時']].forEach(function (t, i) {
    var at = t ? new Date(t) : null;
    if (!at || !isFinite(at.getTime()) || (i === 0 && r['日付のみ'])) return;
    var j = new Date(at.getTime() + 9 * 3600000), hr = j.getUTCHours() + j.getUTCMinutes() / 60;
    var label = (i ? '帰りの' : '') + 'お迎え ' + j.getUTCHours() + ':' + ('0' + j.getUTCMinutes()).slice(-2);
    if (pt.rideHours) { if (!inHours_(hr, hoursOf_(pt.rideHours))) ng.push(label + '（送迎できる時間の外）'); }
    else if (!inHours_(hr, hoursOf_(pt.hours || CONFIG.DEFAULT_PARTNER_HOURS))) ask.push(label + 'に送迎できる');
  });
  // 人数・頭数・荷物
  if (pt.riders !== null && n.riders > pt.riders) ng.push('大人' + n.riders + '人');
  else if (pt.riders === null && n.riders >= 2) ask.push('大人' + n.riders + '人が一緒に乗れる'); // 定員が分からない会社は2人から確かめる
  if (pt.pets !== null && n.pets > pt.pets) ng.push(n.pets + '匹');
  else if (pt.pets === null && n.pets >= 2) ask.push(n.pets + '匹が一緒に乗れる');
  if (n.luggage && pt.luggage === false) ng.push('荷物が多い');
  else if (n.luggage && pt.luggage === null) ask.push('多めの荷物（スーツケース・大きなケージなど）が載る');
  // 種類：提携先シートの「乗せられる動物」に書いてあれば、それ以外は送らない（Nori 2026-11-01「条件に合う依頼だけ届く」）。空欄の会社は確かめてもらう
  pets.forEach(function (p) {
    var k = /^犬$/.test(String(p.sp || '')) ? 'dog' : /^猫$/.test(String(p.sp || '')) ? 'cat' : animalKind_(p);
    if (!k) return;
    var ok = partnerAnimalOk_(pt, k);
    if (ok === false) ng.push((p.breed || p.sp) + '（乗せられる動物の外）');
    else if (ok === null && k !== 'dog' && k !== 'cat') ask.push('犬・猫のほかの子（' + (p.breed || p.sp) + '）を乗せられる');
  });
  // 大きさ
  if (bigs.length) {
    if (pt.big === false) ng.push('大型犬');
    else if (pt.maxKg !== null && maxKg > pt.maxKg) ng.push(maxKg + 'kgの子（' + pt.maxKg + 'kgまで）');
    else if (pt.maxKg === null && maxKg >= CONFIG.ASK_KG) ask.push(maxKg + 'kgの子が乗れる'); // 20〜29kgは軽バンでも乗れるので聞かない
    var maxBig = pt.maxBig !== null ? pt.maxBig : isVan_(pt) ? CONFIG.VAN_BIG_DOGS : null;
    if (maxBig !== null && bigs.length > maxBig) ng.push('大型犬' + bigs.length + '頭' + (pt.maxBig === null ? '（軽バンは' + maxBig + '頭まで）' : ''));
    else if (maxBig === null && bigs.length >= 2) ask.push('大型犬' + bigs.length + '頭が一緒に乗れる');
    // 組み合わせ：申し込みで大きい子の頭数ごとの大人の人数が分かっていれば、それで決める
    var cap = (pt.combo || [])[Math.min(bigs.length, 4)];
    if (cap === -1) ng.push('大型犬' + bigs.length + '頭');
    else if (cap !== null && cap !== undefined) {
      ask = ask.filter(function (x) { return x !== '大人' + n.riders + '人が一緒に乗れる'; }); // 人数は組み合わせの答えで分かる
      if (n.riders > cap) ng.push('大型犬' + bigs.length + '頭と大人' + n.riders + '人（' + (cap ? '大人' + cap + '人まで' : '大人は乗れない') + '）'); }
    else if (n.riders + bigs.length >= 3) ask.push('大型犬' + bigs.length + '頭と大人' + n.riders + '人が一緒に乗れる');
    if (n.luggage) { if (pt.comboLug === false) ng.push('大型犬と大きな荷物'); else if (pt.comboLug == null && pt.luggage === true) ask.push('大型犬と多めの荷物を一緒に載せられる'); }
  } else if (n.pets >= 2 && pt.combo && pt.combo[0] !== null && pt.combo[0] !== undefined && n.riders > pt.combo[0]) {
    // 小さい子だけ：いちばん多い頭数のときの大人の人数を超えるときは、その頭数なら外し、少ない頭数なら確かめる
    if (pt.pets !== null && n.pets >= pt.pets) ng.push(n.pets + '匹と大人' + n.riders + '人');
    else ask.push(n.pets + '匹と大人' + n.riders + '人が一緒に乗れる');
  }
  // ケージ
  if (!fitsCage_(pt, r)) ng.push('ケージの条件');
  else {
    var c = String(r['キャリー'] || '');
    if (/借り|持っていない/.test(c)) {
      if (pt.cageLend === null) ask.push('ケージを貸し出せる' + (maxKg ? '（' + maxKg + 'kgの子が入るもの）' : '')); // 貸し出しがあるか分からない会社
      else if (pt.lendKg !== null && maxKg > pt.lendKg) ng.push(maxKg + 'kgの子が入るケージの貸し出し');
      else if (pt.lendKg === null && maxKg >= 10) ask.push(maxKg + 'kgの子が入るケージを貸し出せる'); // 小さい子のケージはどこでも用意できる
    }
    if (/なし/.test(c) && pt.cageMust === '') ask.push('ケージなしで乗れる');
    // 「どちらでもいい」でも、会社がケージを使うなら大型犬が入る大きさを持っているか確かめる（Nori 2026-10-31）
    if (/どれでも/.test(c) && maxKg >= 20 && pt.cageLend !== false && pt.lendKg === null) ask.push('ケージを使う場合、' + maxKg + 'kgの子が入る大きさのケージを用意できる');
  }
  // 介護
  var careNeed = r['介助'] === '必要' || pets.some(function (p) { return p.care === '必要'; });
  if (careNeed) careChecks_(pt, pets, ng, ask);
  // ペットだけ
  if (n.riders === 0) {
    if (pt.petOnly === false) ng.push('ペットだけの送迎');
    else if (pt.petOnly === null) ask.push('飼い主さんが乗らない、ペットだけの送迎ができる');
  }
  // 夜間・早朝の割増の境目の近く（1時間以内）に乗るときは、またいだ分の料金の決まりが会社ごとに違うので確かめてもらう
  var fk = typeof SELECTION_FARES !== 'undefined' && SELECTION_FARES ? Object.keys(SELECTION_FARES).filter(function (k) { return SELECTION_FARES[k].partner_id === pt.id; })[0] : null;
  var nh = fk && SELECTION_FARES[fk].night > 1 && SELECTION_FARES[fk].night_hours;
  if (nh && [r['希望日時'], r['帰りの日時']].some(function (t) {
    var at = t ? new Date(t) : null; if (!at || !isFinite(at.getTime())) return false;
    var j = new Date(at.getTime() + 9 * 3600000), hr = j.getUTCHours() + j.getUTCMinutes() / 60;
    return nh.some(function (b) { var dlt = b - hr; return dlt > 0 && dlt <= 1; });
  })) ask.push('割増の時間（' + nh[0] + '時〜' + nh[1] + '時）をまたぐ分も、確定料金に入れる');
  // ワクチン：申し込みの「ワクチンの証明」があればそれで（狂犬病だけ／狂犬病と混合）、なければ前の列「ワクチン必須」（混合）
  var dogs = pets.filter(function (p) { return /^犬$/.test(p.sp) || (!p.sp && !animalKind_(p)); });
  if (/狂犬病/.test(pt.vacProof)) {
    if (dogs.some(function (p) { return !p.rabies; })) ask.push('狂犬病の予防注射が記入されていない犬がいるが、乗れる（証明が必要な会社）');
    if (/混合/.test(pt.vacProof) && pets.some(function (p) { return !p.vac; })) ask.push('混合ワクチンの接種が記入されていない子がいるが、乗れる（証明が必要な会社）');
  } else if (/接種していれば/.test(pt.vacProof)) {
    if (pets.some(function (p) { return !p.vac; })) ask.push('混合ワクチンの接種が記入されていない子がいるが、乗れる');
  } else if (!pt.vacProof && pt.vacMust === true && pets.some(function (p) { return !p.vac; })) ask.push('混合ワクチンの接種が記入されていない子がいるが、乗れる');
  moreChecks_(pt, r, pets, n, ng, ask);
  return { ng: ng, ask: ask };
}

// 2026-11-10 追加の条件（提携の申し込みの答えで判定。分からない会社は確かめてもらう）
function moreChecks_(pt, r, pets, n, ng, ask) {
  var tri = function (v, what, ngText, askText) { if (v === false) ng.push(ngText); else if (v == null || v === undefined) ask.push(askText); };
  // お迎えの範囲：お店からお迎えの場所まで（直線）が範囲を超えたら外す。道のりより短く測るので、範囲ぎりぎりの依頼は外さない
  var from = (r._route || {}).from;
  if (pt.radiusKm && pt.shopLL && from && isFinite(from.lat) && isFinite(from.lng)) {
    var dk = kmBetween_(pt.shopLL, from);
    if (dk > pt.radiusKm) ng.push('お迎えの場所がお店から' + Math.round(dk) + 'km（' + pt.radiusKm + 'kmまで）');
  }
  // 行けない地域（お迎え・行き先とも）と、乗る距離がお迎えに向かう距離より短い依頼（2026-11-14 事業者フォームの設計し直し）
  var toPref = prefIn_(r['行き先']);
  if ((pt.ngPrefs || []).indexOf(r['都府県']) >= 0) ng.push('お迎えが' + r['都府県'] + '（行けない地域）');
  if (toPref && (pt.ngPrefs || []).indexOf(toPref) >= 0) ng.push('行き先が' + toPref + '（行けない地域）');
  var rideKm = Number(r['概算km']) || Number(((r._route || {}).km)) || 0;
  if (pt.rideGePick && pt.shopLL && from && isFinite(from.lat) && rideKm > 0 && rideKm < kmBetween_(pt.shopLL, from)) ng.push('乗る距離 ' + Math.round(rideKm) + 'km がお迎えの距離より短い');
  // 行き先までの距離
  var km = Number(r['概算km']) || Number(((r._route || {}).km)) || 0;
  if (pt.destKm && km > pt.destKm) ng.push('乗る距離 ' + Math.round(km) + 'km（' + pt.destKm + 'kmまで）');
  if (/都道府県の中だけ/.test(pt.destScope || '')) {
    var to = prefIn_(r['行き先']);
    if (to && to !== r['都府県']) ng.push('行き先が' + to + '（お迎えの都道府県の中だけ）');
    else if (!to && km > 40) ask.push('行き先（' + Math.round(km) + 'km先）まで行ける');
  }
  // 途中で寄る
  if (String(r['経由地'] || '').trim()) tri(pt.via, '', '途中で寄る', '途中で寄れる（' + clip_(r['経由地'], 40) + '）');
}

// 介護：お客さまが選んだ「どんな手助けが必要ですか？」と、会社の「介護でできること」「運べる体重」「人数」「道具」をくらべる
// 受けられない会社は外す。できることがそろっている会社は確かめない（2026-11-10。前は介護の依頼はいつも確かめていた）
function careChecks_(pt, pets, ng, ask) {
  if (pt.careTri === false) { ng.push('介護が必要な子'); return; }
  var cared = pets.filter(function (p) { return p.care === '必要'; });
  if (!cared.length) cared = pets;
  // 申込みの大型犬可否は入口の条件。担架・階段などの具体的な介助まで可能とみなさない。
  if (pt.careBigSet) {
    var bigCare = cared.filter(function (p) { return p.kg >= CONFIG.LARGE_DOG_KG; });
    if (bigCare.length && pt.careBig === false) { ng.push('介護が必要な大型犬（' + CONFIG.LARGE_DOG_KG + 'kg以上）'); return; }
    // 必要な子と介助を組み合わせて表示する。複数頭でも別の子の体重で確認しない。
    var caseNeeds = cared.map(function (p) {
      var list = (p.needList || []).filter(function (x) { return /歩けない|寝たきり|階段|酸素|点滴|カート|バギー/.test(x); });
      return list.length ? (p.kg ? p.kg + 'kg：' : '') + list.join('／') : '';
    }).filter(Boolean);
    if (caseNeeds.length) ask.push('介助の個別条件（' + caseNeeds.join('；') + '）に、当日用意できる人数と道具で対応できる');
    else if (bigCare.length && pt.careBig === null) ask.push('介護が必要な大型犬（' + Math.max.apply(null, bigCare.map(function (p) { return p.kg; })) + 'kg）を運べる');
    else if (pt.careTri === null) ask.push('介護が必要な子の送迎ができる');
    return;
  }
  var needs = [].concat.apply([], cared.map(function (p) { return p.needList || []; })).filter(function (x, i, a) { return a.indexOf(x) === i; });
  var notes = [].concat.apply([], cared.map(function (p) { return (p.need || []).filter(function (x) { return (p.needList || []).indexOf(x) < 0; }); }));
  var maxKg = Math.max.apply(null, cared.map(function (p) { return p.kg; }));
  var lift = needs.some(function (x) { return /歩けない|寝たきり|階段/.test(x); });
  if (!pt.careCan) { // 申し込みの答えがない会社（前からの会社）は、いままでどおり確かめる
    ask.push('介護が必要な子の送迎' + (needs.concat(notes).length ? '（' + needs.concat(notes).join('／') + '）' : '') + 'ができる');
    return;
  }
  var miss = needs.filter(function (x) { return pt.careCan.indexOf(x) < 0; });
  if (miss.length) ask.push('介護が必要な子の送迎（' + miss.join('／') + '）ができる');
  if (lift && pt.careKg !== null && pt.careKg !== undefined && maxKg > pt.careKg) ng.push(maxKg + 'kgの子を抱えて・担架で運ぶ（' + pt.careKg + 'kgまで）');
  else if (lift && maxKg >= CONFIG.LARGE_DOG_KG && pt.careStaff === 1 && !pt.careStaffMore) ask.push(maxKg + 'kgの子を1人で抱えて・担架で運べる');
  var tools = pt.careTools || '';
  if (tools) {
    if (needs.some(function (x) { return /寝たきり/.test(x); }) && !/ストレッチャー|マット/.test(tools)) ask.push('寝たきりの子を運ぶ担架やマットを用意できる');
    if (needs.some(function (x) { return /酸素|点滴/.test(x); }) && !/酸素/.test(tools)) ask.push('酸素ボンベや点滴を車に置ける・固定できる');
    if (needs.some(function (x) { return /カート|バギー/.test(x); }) && !/スロープ|カート/.test(tools)) ask.push('カートやバギーごと乗れる');
  }
  if (notes.length) ask.push('介護のくわしいこと（' + notes.join('／') + '）に合わせられる');
}

// 「@ID」ではなく line.me のURL（個人アカウントなど）が書かれている場合。文面の入力済みでは開けないので、コピーして貼る
function lineUrlOf_(v) {
  var s = String(v || '').trim();
  return /^https:\/\/(line\.me|lin\.ee)\//.test(s) && !/\/@[\w.\-]+/.test(s) ? s : '';
}

// 先方LINE公式のID（@abc123）。@がなければ付ける。lin.ee のURLなどIDでないものは使えない
function normOaId_(v) {
  var s = toHalf_(v).replace(/\s/g, '');
  var m = s.match(/\/(@[\w.\-]+)/); // https://line.me/R/ti/p/@abc123 の形でもOK
  if (m) return m[1];
  if (!s || /[\/:]/.test(s)) return '';
  return s.charAt(0) === '@' ? s : '@' + s;
}

// 運営者のLINEで、先方の公式アカウントあての文面を入力済みで開くリンク
function oaLink_(pt, text) {
  return 'https://line.me/R/oaMessage/' + pt.oaId + '/?' + encodeURIComponent(text);
}

function partnerById_(id) {
  return partners_().filter(function (pt) { return pt.id === id; })[0] || null;
}

/* ───────── 引き受け・取り消しページ ───────── */

var JSON_PAGE = false; // LPの /go/ ページから fmt=json で呼ばれたとき true（ページをJSONで返す）

function doGet(e) {
  var q = (e && e.parameter) || {};
  JSON_PAGE = q.fmt === 'json';
  try {
    if (q.kind === 'fac_audit') return json_(facAuditDump_(q)); // 全件の照合の件数（Mac から curl で見られるように）
    if (q.a === 'accept') return acceptPage_(q);
    if (q.a === 'cancel') return cancelPage_(q);
    if (q.a === 'choose') return choosePage_(q);
    if (q.a === 'freply' || q.a === 'fchoose') { PAGE_BRAND = FAC_SITE_NAME; return q.a === 'freply' ? facReplyPage_(q) : facChoosePage_(q); }
    if (q.a === 'xans') return extWithLock_(function () { return extAnsPage_(q); });
    if (q.a === 'xchoose') return extWithLock_(function () { return extChoosePage_(q); });
    if (q.a === 'xmore') return q.go === '1' ? extWithLock_(function () { return extMorePage_(q); }) : extMorePage_(q); // 重なりの判定と送信を1つのロックの中で
    if (q.a === 'xopt') return extOptPage_(q);
    if (q.a === 'xformng') return extWithLock_(function () { return extFormNgPage_(q); });
    if (q.a === 'xformsent') return extFormSentPage_(q);
    if (q.a === 'xformdone') return extFormDonePage_(q);
    if (q.a === 'xformfail') return extFormFailPage_(q);
    if (q.a === 'withdraw') return withdrawPage_(q);
    if (q.a === 'pcancel') return partnerCancelPage_(q);
    if (q.a === 'ride') return ridePage_(q);
    if (q.a === 'survey') return surveyPage_(q);
    if (q.a === 'admin') return adminPage_(q);
    if (q.a === 'prefill') return prefill_(q);
    if (q.a === 'dash') return dashPage_(q);
    if (q.a === 'agree') return agreePage_(q);
    if (q.a === 'pconf') return pconfPage_(q);
    if (q.a === 'pinfo') return pinfoPage_(q);
    if (q.a === 'pinfo_view') return pinfoViewPage_(q);
    if (q.a === 'pinfo_ok') return pinfoReviewPage_(q);
  } catch (err) {
    log_('ページエラー: ' + err);
    return page_('エラー', '<p>うまく表示できませんでした。時間をおいてもう一度お試しください。</p>');
  }
  return page_(CONFIG.SERVICE_NAME, '<p><a href="' + esc_(CONFIG.SITE_URL) + '" target="_top">トップページへ</a></p>');
}

function acceptPage_(q) {
  if (!q.id || !q.p || q.k !== sign_(q.id + ':' + q.p)) return page_('リンクが正しくありません', '<p>お手数ですが、届いたメール（LINE）のリンクからもう一度開いてください。</p>');
  var pt = partnerById_(q.p);
  var row = findReq_(q.id);
  if (!pt || !row) return page_('見つかりません', '<p>このご依頼は見つかりませんでした。</p>');
  var r = row.data;

  if (q.go === '1') {
    var fare = Number(String(q.fare || '').replace(/[^\d]/g, ''));
    var at = replyAt_(r, q);
    var way = retWayOf_(q.ret_way);
    var asks = checks_(pt, r).ask;
    if (asks.some(function (x, i) { return q['ok' + i] !== '1'; })) return page_('確認が終わっていません', '<p>「引き受ける前にご確認ください」の項目に、すべてチェックを入れてください。できない項目があるときは、お受けにならないでください。</p><p><a href="javascript:history.back()">戻る</a></p>');
    var ct = replyContact_(q, pt);
    if (ct.err) return page_('連絡先を確かめてください', '<p>' + esc_(ct.err) + '</p><p><a href="javascript:history.back()">戻る</a></p>');
    if (!fare || !at || (isRound_(r) && !way)) return page_('入力が足りません', '<p>' + (r['日付のみ'] ? 'お迎え時刻・' : '') + '確定料金（円）' + (isRound_(r) ? '・帰りのやり方' : '') + 'を入れてください。</p><p><a href="javascript:history.back()">戻る</a></p>');
    if (needsChoice_(r) && at.getTime() - CONFIG.QUOTE_CUTOFF_MIN * 60000 <= Date.now()) return page_('お迎えが近すぎます', '<p>お迎えの' + cutoffText_() + '前を過ぎるお返事は、お客さまが予約を確定できないため、お送りできません。お迎えの時刻を確かめてください。</p><p><a href="javascript:history.back()">戻る</a></p>');
    if (needsChoice_(r)) {
      var qr = quote_(q.id, pt, at, fare, clip_(q.msg, 300), yenNum_(q.fare_hw), way, ct);
      if (!qr.ok) return page_('締め切りました', '<p>' + esc_(qr.msg) + '</p>');
      if (isAsk_(r)) return page_('お返事を送りました', '<p>お客さまに、空き状況（お迎え時刻）と確定料金をお届けしました。<b>お客さまが「予約する」を押したら、お名前・ご連絡先をメールでお知らせします。</b>予約にならなかったときは「締め切り」のお知らせをお送りします。</p><p>このお返事は' + CONFIG.QUOTE_VALID_HOURS + '時間（お迎えの' + cutoffText_() + '前まで）有効です。そのあいだに予約が確定したときは、お引き受けください。</p>' + withdrawNote_(q.id, pt.id));
      return page_(isQuoteReq_(r) ? 'お見積もりを送りました' : '引き受けのお返事を送りました', '<p>お客さまに' + (isQuoteReq_(r) ? 'お見積もり' : '引き受けのお返事と確定料金') + 'をお届けしました。<b>お客さまが貴社を選んだら、お名前・ご連絡先をメールでお知らせします。</b>選ばれなかったときは「締め切り」のお知らせをお送りします。</p>');
    }
    var res = accept_(q.id, pt, at, fare, clip_(q.msg, 300), yenNum_(q.fare_hw), way, ct);
    if (!res.ok) return page_('締め切りました', '<p>' + esc_(res.msg) + '</p>');
    var c = res.r;
    return page_('ありがとうございます！決まりました', '<p>お客さまに「決まりました」とお知らせしました。<b>お客さまへ直接ご連絡をお願いします。</b>この画面の内容を控えておいてください。</p>' +
      '<div class="box">' + nl2br_(esc_(customerForPartner_(c))) + '</div>');
  }

  if (r['状態'] === ST.DONE && r['決定した提携先ID'] === pt.id) {
    return page_('あなたに決まっています', '<p>お客さまへ直接ご連絡をお願いします。</p><div class="box">' + nl2br_(esc_(customerForPartner_(r))) + '</div>' +
      '<p class="note">やむを得ずお受けできなくなったときは、<a href="' + esc_(partnerCancelUrl_(q.id, pt.id)) + '" target="_top">こちら</a>から取り消してください。お客さまにお知らせします。</p>');
  }
  if (r['状態'] !== ST.OPEN) return page_('締め切りました', '<p>このご依頼は締め切りました。ご確認ありがとうございました。</p>');
  var quoted = needsChoice_(r) && quotesOf_(r).filter(function (x) { return x.pid === pt.id; })[0];
  if (quoted && quoted.withdrawn) return page_('お返事は取り下げ済みです', '<p>このお問い合わせへのお返事は取り下げました。お客さまには、この内容では予約できないことをお知らせしています。</p>');
  if (quoted) return page_(isQuoteReq_(r) ? 'お見積もりをお送り済みです' : 'お返事をお送り済みです', '<p>確定料金 ' + esc_(fareText_(quoted.fare, quoted.fareHw)) + '・お迎え予定 ' + esc_(fmt_(new Date(quoted.at))) + ' でお客さまにお届けしています。お客さまが' + (isAsk_(r) ? '予約を決めたら' : '選んだら') + 'お知らせします。</p>' + withdrawNote_(q.id, pt.id));
  var def = defaultAt_(r);
  var html = '<p>' + esc_(pt.name) + ' 様</p>' +
    (isAsk_(r) ? '<div class="box"><b>空き状況と料金のお問い合わせです' + (pickedIds_(r).length > 1 ? '（お客さまが' + pickedIds_(r).length + '社にお声がけしています）' : '') + '。</b>お受けできる場合は、' + inputWord_(r) + 'を入れてください。お客さまが内容を見て「予約する」を押した時点で決まり、お名前・ご連絡先をお知らせします。</div>'
      : isQuoteReq_(r) ? '<div class="box"><b>お見積もりのご依頼です。</b>入れた確定料金をお客さまにお届けし、お客さまがほかの会社とくらべて1社を選びます。選ばれたら、お名前・ご連絡先をお知らせします。</div>'
      : needsChoice_(r) ? '<div class="box"><b>お客さまが' + pickedIds_(r).length + '社にお声がけしています。</b>引き受ける場合は確定料金を入れてください。お客さまが引き受けた会社の中から1社を選んだ時点で決まり、お名前・ご連絡先をお知らせします。</div>'
      : '<div class="box"><b>お客さまのお名前・電話番号・メールは、下の「引き受ける」を押すとすぐにこの画面に表示されます。</b>同じ内容をメールでもお送りします。先着1社です。</div>') +
    '<h2 class="sec">📋 ご依頼の内容<span class="tag">お客さまの希望・変えられません</span></h2>' +
    '<div class="fixed"><div class="when">🕙 ' + esc_(whenText_(r)) + '</div>' +
    nl2br_(esc_(rideText_(r).replace(/^■ 希望日時：[^\n]*\n?/, '') + retAsk_(r) + waitRuleForPartner_(r) + '\n■ お支払い：' + payForPartner_(pt))) + '</div>' +
    (r['日付のみ'] ? '' : '<p class="note">この日時でお受けできないときは、お返事しないでください（日時は変えられません）。</p>') +
    '<form method="get" action="' + esc_(linkBase_()) + '" target="_top">' +
    hidden_('a', 'accept') + hidden_('id', q.id) + hidden_('p', q.p) + hidden_('k', q.k) + hidden_('go', '1') +
    '<h2 class="sec">✏️ 貴社に入れていただくこと</h2>' +
    askBoxes_(pt, r) +
    (r['日付のみ'] ? '<label>お迎え予定の時刻（' + esc_(whenText_(r).replace(/ 時間はご相談$/, '')) + '）<input type="time" name="t" value="' + def.slice(11) + '" required></label>' : '') +
    (isRound_(r) ? retSelect_() : '') +
    '<label>確定料金・一般道で行く場合（円・税込' + (isRound_(r) ? '、往復の合計' : '') + '）<input type="number" name="fare" inputmode="numeric" min="0" step="10" placeholder="例：4800" required></label>' +
    '<label>確定料金・高速道路を使う場合（円・税込、高速代込み）<input type="number" name="fare_hw" inputmode="numeric" min="0" step="10" placeholder="高速を使わないなら空欄"></label>' +
    '<p class="note">入れた金額を、お客さまに確定の料金としてお伝えします。</p>' +
    '<label>お客さまからの連絡を受ける電話番号<input type="tel" name="ctel" inputmode="tel" autocomplete="tel" value="' + esc_(pt.tel || '') + '" placeholder="例：090-1234-5678"></label>' +
    '<label>お客さまからの連絡を受けるメールアドレス<input type="email" name="cmail" autocomplete="email" value="' + esc_(pt.email || '') + '" placeholder="例：info@example.jp"></label>' +
    '<p class="note">予約が決まったら、この電話番号とメールアドレスをお客さまにお伝えします（どちらか一つでも大丈夫です）。登録の内容が入っています。違うときは書きかえてください。</p>' +
    '<label>お客さまへ一言（なくてもOK。往復で待つときは、待機料の単価を書いていただくとお客さまに伝わります）<textarea name="msg" maxlength="300" placeholder="例：前日にお電話します／待機料は10分ごとに300円です"></textarea></label>' +
    '<button type="submit">' + (isAsk_(r) ? 'この内容でお返事する' : isQuoteReq_(r) ? 'この内容でお見積もりを送る' : 'この内容で引き受ける') + '</button></form>' +
    '';
  return page_(isAsk_(r) ? '空き状況と料金をお返事しますか？' : isQuoteReq_(r) ? 'お見積もりを出しますか？' : 'ご依頼を引き受けますか？', html);
}

// 引き受け画面のチェック欄（すべてにチェックしないと引き受けられない）
function askBoxes_(pt, r) {
  var a = checks_(pt, r).ask;
  if (!a.length) return '';
  return '<div class="box"><b>引き受ける前にご確認ください</b>（できない項目があるときは、お受けにならないでください）' +
    a.map(function (x, i) { return '<label style="display:flex;gap:8px;align-items:flex-start;font-weight:400"><input type="checkbox" name="ok' + i + '" value="1" required style="width:auto;margin-top:4px"> ' + esc_(x) + '</label>'; }).join('') + '</div>';
}

function accept_(id, pt, at, fare, msg, fareHw, retWay, contact) {
  fareHw = fareHw || '';
  contact = contact || {};
  var cpt = custPt_(pt, contact.tel, contact.mail);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  var row;
  try {
    row = findReq_(id);
    if (!row || row.data['状態'] !== ST.OPEN) {
      var mine = row && row.data['状態'] === ST.DONE && row.data['決定した提携先ID'] === pt.id;
      return { ok: false, msg: mine ? 'このご依頼はすでにこの会社に決まっています。' : '申し訳ありません、ほかの方が先に引き受けたか、受付が終わりました。' };
    }
    if (pickedIds_(row.data).length && pickedIds_(row.data).indexOf(pt.id) < 0) return {ok:false,msg:'お客さまが選んだ会社と異なるため引き受けできません。'};
    ensureReqHeaders_(sheet_(SHEET_REQ));
    setReq_(row.rowIndex, {
      '会社の連絡先（電話）': contact.tel || '', '会社の連絡先（メール）': contact.mail || '',
      '状態': ST.DONE, '決定した提携先ID': pt.id, '決定した提携先': pt.name, 'お迎え予定': at,
      '料金の目安': fare, '高速利用時の料金': fareHw, '帰りのやり方': retWay || '', '提携先から一言': msg, '決定日時': new Date()
    });
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  var r = findReq_(id).data;
  bumpCount_(pt);
  log_(id + ' 決定: ' + pt.id);

  var cancelUrl = cancelUrl_(id);
  toCustomer_(r, '【' + CONFIG.SERVICE_NAME + '】ご予約が確定しました（受付番号 ' + id + '）' + legTag_(r),
    r['お名前'] + ' 様\n\nペットタクシーのご予約が確定しました！\n\n' +
    '■ ペットタクシー：' + pt.name + '\n' +
    '■ お迎え予定：' + fmt_(at) + '\n' +
    '■ 料金（確定・税込）：' + fareText_(fare, fareHw) + '\n' +
    '　※' + changeNote_(pt) + 'くわしくは会社にご確認ください。\n' + waitRuleForCustomer_(r, pt) +
    (retWay ? '■ 帰りのやり方：' + retWay + '（料金が安くなるほうをペットタクシーに選んでもらいました）\n' : '') +
    '■ お支払い：' + payForCustomer_(pt) + '\n' +
    (msg ? '■ ペットタクシーから：' + msg + '\n' : '') +
    partnerContactText_(cpt) +
    '\nこのあと「' + pt.name + '」から、ご連絡先あてに直接ご連絡があります。ペットの様子などのご質問も、ペットタクシーと直接やりとりしてください。領収書が必要なときも、ペットタクシーにお申し出ください。\n' +
    'お迎えの時刻が近づいても連絡がない・遅れているときは、まず「' + pt.name + '」へご連絡ください。つながらないときは、このメールに返信してください。\n' +
    '送迎のご契約は、お客さまと「' + pt.name + '」との間で結ばれます（当サイトは送迎を行わず、契約の当事者ではありません）。\n\n' +
    '▼ 取り消す場合はこちら\n' + cancelUrl + '\n' + cancelAfterText_(pt) + 'お迎えの3時間前を過ぎてから取り消すときは、このリンクを押す前に「' + pt.name + '」へ直接ご連絡ください。', confirmHtml_(r, cpt, at, fare, fareHw, retWay, msg, cancelUrl));
  var how = deliver_(pt, '【決定】' + id + ' お客さまのご連絡先', decidedText_(r, pt), r, decidedHtml_(r, pt));
  closeOthers_(r, pt.id);
  notifyAdmin_((how === 'manual' ? '【LINEで決定を伝えてください】' : '') + '決定 ' + id + '：' + pt.name,
    (how === 'manual' ? pt.name + 'はLINE公式アカウントだけの会社です。手配ページの「決定をLINEで伝える」を押してください（お客さまの連絡先が入った文面です）。\n\n' : '') +
    '■ ' + pt.name + '\n■ お迎え予定：' + fmt_(at) + '\n■ 確定料金：' + fareText_(fare, fareHw) + '\n\n' + rideText_(r) + '\n\n▼ 手配ページ\n' + adminUrl_(id));
  return { ok: true, r: r };
}

/* ───────── 見積もり依頼（2026-10-31 Nori「見積もり依頼か予約依頼かはユーザに選択できるように」） ───────── */

// 会社のお見積もりを受け取り、お客さまに「この会社に決める」リンクつきでお届けする。お客さまの連絡先はまだ渡さない
function quote_(id, pt, at, fare, msg, fareHw, retWay, contact) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  var r;
  try {
    var row = findReq_(id);
    if (!row || row.data['状態'] !== ST.OPEN) return { ok: false, msg: 'このご依頼は締め切りました。ご確認ありがとうございました。' };
    if (pickedIds_(row.data).indexOf(pt.id) < 0) return { ok: false, msg: 'お客さまが選んだ会社と異なるため、お見積もりを出せません。' };
    var list = quotesOf_(row.data).filter(function (x) { return x.pid !== pt.id; });
    var mine = { pid: pt.id, at: at.getTime(), fare: fare, fareHw: fareHw || '', way: retWay || '', msg: msg || '', time: Date.now(), tel: (contact && contact.tel) || '', mail: (contact && contact.mail) || '' };
    list.push(mine);
    setReq_(row.rowIndex, { '見積もりJSON': JSON.stringify(list) });
    SpreadsheetApp.flush();
    r = findReq_(id).data;
  } finally {
    lock.releaseLock();
  }
  log_(id + ' 見積もり: ' + pt.id + ' ' + fare);
  var word = isAsk_(r) ? '空き状況と料金のお返事' : isQuoteReq_(r) ? 'お見積もり' : '引き受けのお返事';
  var many = pickedIds_(r).length > 1;
  toCustomer_(r, '【' + CONFIG.SERVICE_NAME + '】' + word + 'が届きました：' + pt.name + '（受付番号 ' + id + '）' + legTag_(r),
    r['お名前'] + ' 様\n\n「' + pt.name + '」から' + word + 'が届きました。' + (isAsk_(r) ? '下のお迎え予定の時刻で空いています。\n※まだ予約は確定していません。内容に納得できたら、下のリンクから「この内容で予約する」を押してください。\n\n' : 'まだ予約は決まっていません。\n\n') +
    '■ ペットタクシー：' + pt.name + '\n■ お迎え予定：' + fmt_(at) + '\n■ 料金（確定・税込）：' + fareText_(fare, fareHw) + '\n' +
    '　※' + changeNote_(pt) + 'くわしくは会社にご確認ください。\n' + waitRuleForCustomer_(r, pt) +
    (retWay ? '■ 帰りのやり方：' + retWay + '\n' : '') + '■ お支払い：' + payForCustomer_(pt) + '\n' + '■ 予約したあとのキャンセル：' + cancelRuleText_(pt) + '\n' + (msg ? '■ ペットタクシーから：' + msg + '\n' : '') +
    '■ この内容で予約できる期限：' + fmt_(new Date(quoteUntil_(mine))) + 'まで（過ぎると会社の空き状況が変わるため、この内容では予約できません）\n' +
    (isAsk_(r) ? '\n▼ この内容で予約する（押すと予約が確定し、この会社からご連絡があります）\n' : '\n▼ この会社に決める（押すと予約が決まり、この会社からご連絡があります）\n') + chooseUrl_(id, pt.id) +
    '\n\n' + (!isAsk_(r) || many ? 'ほかの会社の' + word + 'も、届きしだいお送りします。くらべてから決めてかまいません。' : '') +
    (isAsk_(r) ? '予約しない場合は、何もしなくて大丈夫です（下のリンクで取り消すこともできます）。\n' : 'どの会社にも決めない場合は、何もしなくて大丈夫です（下のリンクで取り消すこともできます）。\n') + cancelUrl_(id), quoteHtml_(r, pt, at, fare, fareHw, retWay, msg, mine, word, many));
  notifyAdmin_(word + ' ' + id + '：' + pt.name, '■ ' + pt.name + '\n■ お迎え予定：' + fmt_(at) + '\n■ 確定料金：' + fareText_(fare, fareHw) + '\n\n' + rideText_(r));
  return { ok: true };
}

// 会社がお返事を取り下げるリンク（Nori 2026-11-08：お返事のあとにほかの予約が入ったとき）
function withdrawUrl_(id, pid) { return linkBase_() + '?a=withdraw&id=' + encodeURIComponent(id) + '&p=' + encodeURIComponent(pid) + '&k=' + sign_(id + ':' + pid + ':withdraw'); }
function withdrawNote_(id, pid) {
  return '<p class="note">お返事のあとにほかのご予約が入って受けられなくなったときは、お客さまが予約する前に <a href="' + esc_(withdrawUrl_(id, pid)) + '" target="_top">このお返事を取り下げる</a> を押してください。お客さまはこの内容では予約できなくなります。このリンクは、お問い合わせのメールの「お返事する」リンクを開くといつでも出ます。</p>';
}
function withdrawPage_(q) {
  if (!q.id || !q.p || q.k !== sign_(q.id + ':' + q.p + ':withdraw')) return page_('リンクが正しくありません', '<p>お手数ですが、届いたメールのリンクからもう一度開いてください。</p>');
  var pt = partnerById_(q.p);
  if (!pt) return page_('見つかりません', '<p>このご依頼は見つかりませんでした。</p>');
  if (q.go !== '1') {
    var row0 = findReq_(q.id);
    if (!row0) return page_('見つかりません', '<p>このご依頼は見つかりませんでした。</p>');
    return page_('お返事を取り下げますか？', '<p>押すと、お客さまはこのお返事の内容では予約できなくなります。お客さまには、ほかのご予約が入ったためとお知らせします。</p>' +
      '<form method="get" action="' + esc_(linkBase_()) + '" target="_top">' + hidden_('a', 'withdraw') + hidden_('id', q.id) + hidden_('p', q.p) + hidden_('k', q.k) + hidden_('go', '1') +
      '<button type="submit">お返事を取り下げる</button></form>');
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  var r;
  try {
    var row = findReq_(q.id);
    if (!row) return page_('見つかりません', '<p>このご依頼は見つかりませんでした。</p>');
    r = row.data;
    if (r['状態'] === ST.DONE && r['決定した提携先ID'] === pt.id) return page_('すでに予約が確定しています', '<p>お客さまが先に予約を確定しました。受けられない場合は、<a href="' + esc_(partnerCancelUrl_(q.id, pt.id)) + '" target="_top">こちら</a>から取り消してください。お客さまにお知らせします。</p>');
    if (r['状態'] !== ST.OPEN) return page_('締め切りました', '<p>このご依頼はもう締め切られています。取り下げは必要ありません。</p>');
    var list = quotesOf_(r), mine = list.filter(function (x) { return x.pid === pt.id; })[0];
    if (!mine) return page_('お返事が見つかりません', '<p>このお問い合わせへのお返事はまだありません。</p>');
    if (mine.withdrawn) return page_('取り下げ済みです', '<p>このお返事は、もう取り下げています。</p>');
    mine.withdrawn = Date.now();
    setReq_(row.rowIndex, { '見積もりJSON': JSON.stringify(list) });
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  log_(q.id + ' 取り下げ: ' + pt.id);
  toCustomer_(r, '【' + CONFIG.SERVICE_NAME + '】' + pt.name + 'のお返事が取り下げられました（受付番号 ' + q.id + '）' + legTag_(r),
    r['お名前'] + ' 様\n\n「' + pt.name + '」から、ほかのご予約が入ったため、さきほどのお返事を取り下げるとの連絡がありました。このお返事の内容では予約できません。申し訳ありません。\n\n' +
    (quotesOf_(findReq_(q.id).data).some(function (x) { return x.pid !== pt.id && !x.withdrawn; }) ? 'ほかの会社からのお返事は、そのままご予約いただけます。届いたメールをご確認ください。\n' : 'お手数ですが、同じ内容でもう一度お問い合わせいただけます。\n' + retryUrl_(q.id) + '\n'));
  notifyAdmin_('取り下げ ' + q.id + '：' + pt.name, pt.name + 'がお返事を取り下げました。\n\n' + rideText_(r));
  return page_('お返事を取り下げました', '<p>お客さまに、この内容では予約できないことをお知らせしました。ご連絡ありがとうございました。</p>');
}
// 予約が確定したあとで、会社がやむを得ず受けられなくなったとき（Nori 2026-11-08「破綻しないか」）
function partnerCancelUrl_(id, pid) { return linkBase_() + '?a=pcancel&id=' + encodeURIComponent(id) + '&p=' + encodeURIComponent(pid) + '&k=' + sign_(id + ':' + pid + ':pcancel'); }
function partnerCancelPage_(q) {
  if (!q.id || !q.p || q.k !== sign_(q.id + ':' + q.p + ':pcancel')) return page_('リンクが正しくありません', '<p>お手数ですが、届いたメールのリンクからもう一度開いてください。</p>');
  var pt = partnerById_(q.p), row0 = findReq_(q.id);
  if (!pt || !row0) return page_('見つかりません', '<p>このご依頼は見つかりませんでした。</p>');
  if (row0.data['状態'] !== ST.DONE || row0.data['決定した提携先ID'] !== pt.id) return page_('取り消しは必要ありません', '<p>このご予約は、いま貴社に決まっていません（お客さまが取り消したか、受付が終わっています）。</p>');
  if (q.go !== '1') {
    return page_('このご予約を取り消しますか？', '<div class="box">' + nl2br_(esc_('受付番号：' + q.id + '\nお迎え予定：' + fmt_(row0.data['お迎え予定']) + '\nお客さま：' + row0.data['お名前'] + ' 様')) + '</div>' +
      '<p>押すと、お客さまに「ペットタクシーの都合でお受けできなくなりました」とお知らせし、このご予約は取り消しになります。お客さまにすでにご連絡している場合も、念のためお知らせします。</p>' +
      '<form method="get" action="' + esc_(linkBase_()) + '" target="_top">' + hidden_('a', 'pcancel') + hidden_('id', q.id) + hidden_('p', q.p) + hidden_('k', q.k) + hidden_('go', '1') +
      '<button type="submit" class="gray">このご予約を取り消す</button></form>');
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var row = findReq_(q.id);
    if (row.data['状態'] !== ST.DONE || row.data['決定した提携先ID'] !== pt.id) return page_('取り消しは必要ありません', '<p>このご予約は、いま貴社に決まっていません。</p>');
    setReq_(row.rowIndex, { '状態': ST.CANCEL, '終了日時': new Date() });
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  var r = findReq_(q.id).data;
  log_(q.id + ' 会社の都合で取り消し: ' + pt.id);
  toCustomer_(r, '【' + CONFIG.SERVICE_NAME + '】ご予約をお受けできなくなりました（受付番号 ' + q.id + '）' + legTag_(r),
    r['お名前'] + ' 様\n\n申し訳ありません。「' + pt.name + '」から、やむを得ない事情で ' + fmt_(r['お迎え予定']) + ' のご予約をお受けできなくなったと連絡がありました。このご予約は取り消しになりました。キャンセル料はかかりません。\n\nお手数ですが、同じ内容でほかの会社に問い合わせる場合は、こちらからどうぞ。\n' + retryUrl_(q.id));
  notifyAdmin_('【会社の都合で取り消し】' + q.id + '：' + pt.name, pt.name + 'が確定後に取り消しました。お客さまに連絡が届いているか、必要なら確かめてください。\n\n' + rideText_(r));
  return page_('ご予約を取り消しました', '<p>お客さまにお知らせしました。ご連絡ありがとうございました。</p>');
}
function chooseUrl_(id, pid) { return linkBase_() + '?a=choose&id=' + encodeURIComponent(id) + '&p=' + encodeURIComponent(pid) + '&k=' + sign_(id + ':' + pid + ':choose'); }

// お客さまが見積もりの中から1社に決めるページ
function choosePage_(q) {
  if (!q.id || !q.p || q.k !== sign_(q.id + ':' + q.p + ':choose')) return page_('リンクが正しくありません', '<p>お手数ですが、届いたメールのリンクからもう一度開いてください。</p>');
  var row = findReq_(q.id), pt = partnerById_(q.p);
  if (!row || !pt) return page_('見つかりません', '<p>このご依頼は見つかりませんでした。</p>');
  var r = row.data, qt = quotesOf_(r).filter(function (x) { return x.pid === pt.id; })[0];
  if (r['状態'] === ST.DONE) return page_(r['決定した提携先ID'] === pt.id ? (isAsk_(r) ? 'ご予約は確定しています' : 'この会社に決まっています') : 'ほかの会社に決まっています', '<p>' + esc_(r['決定した提携先'] || '') + 'に決まっています。決定のメールをご確認ください。</p>');
  if (r['状態'] !== ST.OPEN || !qt) return page_('締め切りました', '<p>このご依頼は締め切りました。</p>');
  if (qt.withdrawn) return page_('このお返事は取り下げられました', '<p>「' + esc_(pt.name) + '」は、ほかのご予約が入ったため、このお返事を取り下げました。この内容では予約できません。</p><p>お手数ですが、<a href="' + esc_(retryUrl_(q.id)) + '" target="_top">同じ内容でもう一度問い合わせる</a>からお問い合わせください。</p>');
  if (Date.now() > quoteUntil_(qt)) return page_('お返事の期限が過ぎました', '<p>「' + esc_(pt.name) + '」のお返事で予約できる期限（' + esc_(fmt_(new Date(quoteUntil_(qt)))) + '）が過ぎました。会社の空き状況が変わっている場合があるため、この内容では予約できません。</p><p>お手数ですが、<a href="' + esc_(retryUrl_(q.id)) + '" target="_top">同じ内容でもう一度問い合わせる</a>からお問い合わせください。</p>');
  if (q.go === '1') {
    var res = accept_(q.id, pt, new Date(qt.at), qt.fare, qt.msg, qt.fareHw, qt.way, { tel: qt.tel, mail: qt.mail });
    if (!res.ok) return page_('決められませんでした', '<p>' + esc_(res.msg) + '</p>');
    return page_(isAsk_(r) ? 'ご予約が確定しました' : '決まりました', '<p>「' + esc_(pt.name) + '」' + (isAsk_(r) ? 'のご予約が確定しました。確定のメールをお送りしました。' : 'に決まりました。決定のメールをお送りしました。') + 'このあと、' + esc_(pt.name) + 'からご連絡があります。</p>');
  }
  return page_(isAsk_(r) ? 'この内容で予約しますか？' : 'この会社に決めますか？', '<div class="box">■ ペットタクシー：' + esc_(pt.name) + '<br>■ お迎え予定：' + esc_(fmt_(new Date(qt.at))) + '<br>■ 料金（確定・税込）：' + esc_(fareText_(qt.fare, qt.fareHw)) + '<br>　※' + esc_(changeNote_(pt)) +
    (qt.way ? '<br>■ 帰りのやり方：' + esc_(qt.way) : '') + '<br>■ お支払い：' + esc_(payForCustomer_(pt)) + '<br>■ 予約したあとのキャンセル：' + esc_(cancelRuleText_(pt)) + '<br>■ 予約できる期限：' + esc_(fmt_(new Date(quoteUntil_(qt)))) + 'まで</div>' +
    '<p>' + (isAsk_(r) ? '押すと予約が確定し、' + esc_(pt.name) + 'にお名前・ご連絡先をお知らせします。' + (pickedIds_(r).length > 1 ? 'ほかの会社へのお問い合わせは締め切ります。' : '') : '決めると、ほかの会社へのご依頼は締め切ります。') + '</p>' +
    '<form method="get" action="' + esc_(linkBase_()) + '" target="_top">' + hidden_('a', 'choose') + hidden_('id', q.id) + hidden_('p', q.p) + hidden_('k', q.k) + hidden_('go', '1') +
    '<button type="submit">' + (isAsk_(r) ? 'この内容で予約する' : 'この会社に決める') + '</button></form>');
}

/* ───────── 運営者の手配ページ（LINEで送る・決定の入力） ───────── */

function adminPage_(q) {
  if (!q.id || q.k !== sign_(q.id + ':admin')) return page_('リンクが正しくありません', '<p>運営者あてのメールのリンクから開いてください。</p>');
  var row = findReq_(q.id);
  if (!row) return page_('見つかりません', '<p>このご依頼は見つかりませんでした。</p>');
  var notice = '';

  if (q.go === '1') { // 返信で答えてきた会社に決める
    var pt = partnerById_(q.p);
    var fare = Number(String(q.fare || '').replace(/[^\d]/g, ''));
    var at = parseJst_(q.at);
    var way = retWayOf_(q.ret_way);
    if (!pt || !fare || !at || (isRound_(row.data) && !way)) {
      notice = '<p class="note"><b>会社・お迎え時刻・確定料金' + (isRound_(row.data) ? '・帰りのやり方' : '') + 'を入れてください。</b></p>';
    } else {
      // お客さまがあとで決める依頼は、会社の返事をお客さまに届けるだけ（決めるのはお客さま。Nori 2026-11-01）
      var res = needsChoice_(row.data) ? quote_(q.id, pt, at, fare, clip_(q.msg, 300), yenNum_(q.fare_hw), way) : accept_(q.id, pt, at, fare, clip_(q.msg, 300), yenNum_(q.fare_hw), way);
      notice = '<p class="note"><b>' + esc_(res.ok ? (needsChoice_(row.data) ? 'お客さまに空き状況と料金を送りました。お客さまが「予約する」を押すと決まります。' : '決定しました。お客さまへお知らせを送りました。') : res.msg) + '</b></p>';
    }
    row = findReq_(q.id);
  } else if (q.wave === '2') {
    var sent = sendWave_(q.id, 2);
    notice = '<p class="note"><b>近くのエリア・全国対応の会社にも送りました：' + esc_(sent || 'なし') + '</b></p>';
    row = findReq_(q.id);
  }

  var r = row.data;
  var st = r['状態'];
  var asked = String(r['通知した提携先'] || '').split(',').filter(String).map(partnerById_).filter(Boolean);
  var winner = st === ST.DONE || (st === ST.CANCEL && r['決定した提携先ID']) ? partnerById_(r['決定した提携先ID']) : null;
  var auto = function (pt) { return pt.email || (pt.lineId && CONFIG.LINE_CHANNEL_ACCESS_TOKEN); };
  var html = notice + '<p>状態：<b>' + esc_(st) + '</b>' + (winner ? '（' + esc_(winner.name) + '）' : '') + '</p>' +
    '<div class="box">' + nl2br_(esc_('受付番号：' + r['受付番号'] + '\n' + rideText_(r) + '\n\nお名前：' + r['お名前'] + '\n電話：' + String(r['電話番号']).replace(/^'/, '') + '\nメール：' + r['メール'])) + '</div>';

  if (st === ST.OPEN) {
    html += '<h2>声をかけた会社</h2>';
    asked.forEach(function (pt) {
      html += '<div class="pt"><b>' + esc_(pt.name) + '</b><br><span class="note">' + (auto(pt) ? '自動で送信済み' : 'LINE公式だけの会社です。下のボタンで送ってください') + '</span>' +
        lineAction_(pt, 'LINEで依頼を送る' + (auto(pt) ? '（任意）' : ''), requestText_(r, pt)) + '</div>';
    });
    if (!asked.length) html += '<p class="note">まだどこにも送れていません。</p>';
    if (!pickedIds_(r).length && Number(r['通知段階']) < 2) {
      html += '<form method="get" action="' + esc_(linkBase_()) + '" target="_top">' + hidden_('a', 'admin') + hidden_('id', q.id) + hidden_('k', q.k) + hidden_('wave', '2') +
        '<button type="submit" class="gray">近くのエリア・全国対応の会社にも今すぐ送る</button></form>';
    }
    if (asked.length) {
      var def = defaultAt_(r);
      html += needsChoice_(r) ? '<h2>返信で答えてきた会社の空き状況と料金をお客さまに送る</h2><p class="note">リンクから入力してもらえた場合は自動で届くので、ここは不要です。決めるのはお客さまです。</p>' :
        '<h2>返信で答えてきた会社に決める</h2><p class="note">リンクから入力してもらえた場合は自動で決まるので、ここは不要です。</p>';
      html += '' +
        '<form method="get" action="' + esc_(linkBase_()) + '" target="_top">' + hidden_('a', 'admin') + hidden_('id', q.id) + hidden_('k', q.k) + hidden_('go', '1') +
        '<label>会社<select name="p" required>' + asked.map(function (pt) { return '<option value="' + esc_(pt.id) + '">' + esc_(pt.name) + '</option>'; }).join('') + '</select></label>' +
        '<label>お迎え予定の時刻<input type="datetime-local" name="at" value="' + def + '" required></label>' +
        (isRound_(r) ? retSelect_() : '') +
        '<label>確定料金・一般道（円・税込）<input type="number" name="fare" inputmode="numeric" min="0" step="10" required></label>' +
        '<label>確定料金・高速を使う場合（円・税込、なければ空欄）<input type="number" name="fare_hw" inputmode="numeric" min="0" step="10"></label>' +
        '<label>会社からの一言（なくてもOK）<textarea name="msg" maxlength="300"></textarea></label>' +
        '<button type="submit">' + (needsChoice_(r) ? 'この内容をお客さまに送る' : 'この会社に決めて、お客さまに知らせる') + '</button></form>';
    }
  } else {
    var btns = '';
    if (winner && (winner.oaId || winner.lineUrl) && !auto(winner)) {
      btns += st === ST.CANCEL ? lineBtn_(winner, '取り消しをLINEで伝える', cancelText_(r, winner)) : lineBtn_(winner, '決定をLINEで伝える', decidedText_(r, winner));
    }
    asked.forEach(function (pt) {
      if ((pt.oaId || pt.lineUrl) && !auto(pt) && (!winner || pt.id !== winner.id)) btns += lineBtn_(pt, '締め切りをLINEで伝える', closedText_(r, pt));
    });
    html += btns ? '<h2>LINEで伝えること</h2>' + btns : '<p class="note">LINEで伝えることはありません。連絡はすべて自動で送りました。</p>';
  }
  return page_('手配ページ ' + r['受付番号'], html);
}

function lineBtn_(pt, label, text) {
  return '<div class="pt"><b>' + esc_(pt.name) + '</b>' + lineAction_(pt, label, text) + '</div>';
}

// @IDなら文面入りでトークを開く。URLだけの相手は、文面をコピーしてからトークを開く
function lineAction_(pt, label, text) {
  if (pt.oaId) return '<a class="line" href="' + esc_(oaLink_(pt, text)) + '">' + esc_(label) + '</a>';
  if (!pt.lineUrl) return '';
  return '<textarea readonly onclick="this.select()" style="min-height:120px">' + esc_(text) + '</textarea>' +
    '<button type="button" class="gray" onclick="var t=this.previousElementSibling;t.select();document.execCommand(\'copy\');this.textContent=\'コピーしました\'">1. 文面をコピー</button>' +
    '<a class="line" href="' + esc_(pt.lineUrl) + '">2. LINEを開いて貼り付け（' + esc_(label) + '）</a>';
}

function cancelPage_(q) {
  if (!q.id || q.k !== sign_(q.id + ':cancel')) return page_('リンクが正しくありません', '<p>お手数ですが、届いたメールのリンクからもう一度開いてください。</p>');
  var row = findReq_(q.id);
  if (!row) return page_('見つかりません', '<p>このご依頼は見つかりませんでした。</p>');
  var r = row.data;
  if (r['状態'] === ST.CANCEL) return page_('取り消し済みです', '<p>このご依頼はすでに取り消されています。</p>');
  if (r['状態'] === ST.NONE) return page_('受付は終了しています', '<p>このご依頼は受付が終わっています。取り消しの手続きは不要です。</p>');

  if (q.go === '1') {
    var res = cancel_(q.id);
    return page_('取り消しました', '<p>' + esc_(res.msg) + '</p><p>またいつでもご利用ください。</p>');
  }
  var warn = '';
  if (r['状態'] === ST.DONE) {
    var left = (r['お迎え予定'].getTime() - Date.now()) / 3600000;
    var cpt = decidedPt_(r);
    warn = '<p class="note">ペットタクシー「' + esc_(r['決定した提携先']) + '」に決まっています。取り消すと、こちらからペットタクシーへお伝えします。' +
      (cpt ? '<br>' + esc_(cancelAfterText_(cpt)) : '') +
      (left < 3 ? '<br><b>お迎えの3時間前を過ぎています。押す前に、ペットタクシーへ直接ご連絡ください。</b>' + (cpt ? '<br>' + esc_(partnerContactText_(cpt).replace(/^■ /, '').trim()) : '') : '') + '</p>';
  }
  var html = '<div class="box">' + nl2br_(esc_('受付番号：' + q.id + '\n希望日時：' + whenText_(r) + '\nお迎え：' + r['お迎えの場所'] + '\n行き先：' + r['行き先'])) + '</div>' + warn +
    '<form method="get" action="' + esc_(linkBase_()) + '" target="_top">' + hidden_('a', 'cancel') + hidden_('id', q.id) + hidden_('k', q.k) + hidden_('go', '1') +
    '<button type="submit" class="gray">このご依頼を取り消す</button></form>';
  return page_('ご依頼を取り消しますか？', html);
}

function cancel_(id) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  var before;
  try {
    var row = findReq_(id);
    before = row.data['状態'];
    if (before !== ST.OPEN && before !== ST.DONE) return { msg: 'このご依頼はすでに受付が終わっています。' };
    setReq_(row.rowIndex, { '状態': ST.CANCEL, '終了日時': new Date() });
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  var r = findReq_(id).data;
  log_(id + ' 取り消し（' + before + 'から）');
  var pt = before === ST.DONE ? partnerById_(r['決定した提携先ID']) : null;
  toCustomer_(r, '【' + CONFIG.SERVICE_NAME + '】ご依頼を取り消しました（受付番号 ' + id + '）',
    r['お名前'] + ' 様\n\nご依頼を取り消しました。\n希望日時：' + whenText_(r) + '\n' +
    (pt ? '\n' + cancelAfterText_(pt) + '\n' + partnerContactText_(decidedPt_(r)) : '') +
    '\nまたいつでもご利用ください。\n' + CONFIG.SITE_URL);
  if (before === ST.DONE) {
    var how = pt && deliver_(pt, '【取り消し】' + id + ' ' + fmt_(r['お迎え予定']) + ' のご依頼', cancelText_(r, pt), r);
    if (how === 'manual') {
      notifyAdmin_('【LINEで取り消しを伝えてください】' + id, pt.name + 'へ、手配ページの「取り消しをLINEで伝える」を押してください。\n\n▼ 手配ページ\n' + adminUrl_(id));
    }
  } else {
    closeOthers_(r, '');
  }
  notifyAdmin_('取り消し ' + id, '状態「' + before + '」から取り消されました。\n\n' + rideText_(r));
  return { msg: before === ST.DONE ? 'ご依頼を取り消し、ペットタクシーにもお伝えしました。' : 'ご依頼を取り消しました。' };
}

/* ───────── 日時だけ変えて再依頼（LPがフォームに入れ直すためのデータ） ───────── */

function prefill_(q) {
  var row = q.id && q.k === sign_(q.id + ':prefill') ? findReq_(q.id) : null;
  if (!row) return json_({ ok: false });
  var r = row.data;
  return json_({
    ok: true, pref: PREF_FULL[r['都府県']] || r['都府県'], pickup: r['お迎えの場所'], via: r['経由地'] || '', dropoff: r['行き先'],
    trip: r['片道・往復'], riders: r['同乗人数'], name: r['お名前'], tel: String(r['電話番号']).replace(/^'/, ''), email: r['メール'],
    notes: r['メモ'], pet_count: Number(r['ペット数']) || 1, pets_json: r['ペットJSON'] || '', luggage: r['荷物'] || '',
    return_pickup: r['帰りのお迎え'] || '', return_dropoff: r['帰りの行き先'] || '', wait_time: String(r['待ち時間（分）'] || '')
  });
}

function retryUrl_(id) { return CONFIG.SITE_URL + '?r=' + encodeURIComponent(id) + '&k=' + sign_(id + ':prefill') + '#form'; }

/* ───────── 古い個人情報を消す（1日1回。個人情報の取り扱い「お迎えの日から1年」） ───────── */

var PERSONAL_REQ_COLS = ['お名前', '電話番号', 'メール', '連絡方法', 'メモ', 'お迎えの場所', '行き先', '経由地', '帰りのお迎え', '帰りの行き先', 'お客さまLINE'];
var PERSONAL_CONTACT_COLS = ['お名前', 'メール', '内容'];
var PURGED = '（削除済み）';

// 消してよい行か：基準の日（お迎え予定→希望日時→帰りの日時→受付日時のいちばん遅い日）から days 日たっている
function purgeDue_(r, now, days) {
  var t = ['お迎え予定', '希望日時', '帰りの日時', '受付日時'].map(function (k) { var d = r[k] ? new Date(r[k]).getTime() : NaN; return isNaN(d) ? 0 : d; });
  var base = Math.max.apply(null, t);
  return base > 0 && now - base > days * 86400000;
}

function purgeSheet_(sh, cols, now, days) {
  if (!sh) return 0;
  var rng = sh.getDataRange(), vals = rng.getValues(), h = vals[0], n = 0;
  var idx = cols.map(function (c) { return h.indexOf(c); }).filter(function (i) { return i >= 0; });
  for (var i = 1; i < vals.length; i++) {
    var r = toObj_(h, vals[i]);
    if (!purgeDue_(r, now, days)) continue;
    var changed = false;
    idx.forEach(function (j) { if (vals[i][j] !== '' && vals[i][j] !== PURGED) { vals[i][j] = PURGED; changed = true; } });
    if (changed) { sh.getRange(i + 1, 1, 1, h.length).setValues([vals[i]]); n++; }
  }
  return n;
}

function purgeOldPersonal_() {
  var day = Utilities.formatDate(new Date(), TZ, 'yyyyMMdd'), props = PropertiesService.getScriptProperties();
  if (props.getProperty('purge_day') === day) return;
  props.setProperty('purge_day', day);
  var now = Date.now(), days = CONFIG.KEEP_PERSONAL_DAYS;
  var n = purgeSheet_(sheet_(SHEET_REQ), PERSONAL_REQ_COLS, now, days) + purgeSheet_(sheet_('問い合わせ'), PERSONAL_CONTACT_COLS, now, days);
  // 運営者あての通知（送信済み・受信箱とも）と、お客さまあてのメールの控えも、同じ期間をこえたらごみ箱へ（30日で消える）。トリガーは pettaxi のアカウントで動かす（ほかのアカウントで動かすとそのアカウントのメールが対象になる）
  var q = ['subject:"[運営]" older_than:' + days + 'd', 'in:sent subject:"【' + CONFIG.SERVICE_NAME + '】" older_than:' + days + 'd'];
  // 検索は記号を無視して広く当たるので、件名がこのしくみのメールの形で始まるスレッドだけにしぼる（「サイト運営について」など他人のメールは消さない）
  var mine = function (t) { var sub = String(t.getFirstMessageSubject() || ''); return sub.indexOf('[運営] ') === 0 || sub.indexOf('【' + CONFIG.SERVICE_NAME + '】') === 0; };
  q.forEach(function (s) { try { var th = GmailApp.search(s, 0, 100).filter(mine); if (th.length) GmailApp.moveThreadsToTrash(th); n += th.length; } catch (e) {} });
  if (n) log_('古い個人情報を消しました：' + n + '件');
}

// Mac の作業担当あての合図（「送り先をさがして送る」「フォームで送る」と、提携していない会社への問い合わせの控え）は、
// 受信箱に残すと Nori さんに届いたように見えるので、ラベル「運営の作業」を付けて受信箱から外す（消さない。検索・ラベルからは見える）。
// Nori 2026-12-23「全部対応してね。こんなアラートが飛ばなくていいようにしっかり整えてください。」
var WORK_MAIL_LABEL = '運営の作業';
var WORK_MAIL_PREFIX = ['[送り先をさがして送る', '[フォームで送る', '[運営] [提携していない会社への問い合わせ]', '[運営] [テスト] [提携していない会社への問い合わせ]'];
function isWorkMailSubject_(sub) {
  sub = String(sub || '');
  return WORK_MAIL_PREFIX.some(function (p) { return sub.indexOf(p) === 0; });
}
function quietWorkMail_() {
  var th = GmailApp.search('in:inbox newer_than:30d (subject:"送り先をさがして送る" OR subject:"フォームで送る" OR subject:"提携していない会社への問い合わせ")', 0, 100)
    .filter(function (t) { return isWorkMailSubject_(t.getFirstMessageSubject()); });
  if (!th.length) return 0;
  var label = GmailApp.getUserLabelByName(WORK_MAIL_LABEL) || GmailApp.createLabel(WORK_MAIL_LABEL);
  label.addToThreads(th);
  GmailApp.moveThreadsToArchive(th);
  return th.length;
}

/* ───────── 決まらないときの自動対応（5分ごとに実行） ───────── */

function checkPending() {
  try { purgeOldPersonal_(); } catch (err) { log_('個人情報の削除でエラー: ' + err); } // 1日1回だけ動く
  try { quietWorkMail_(); } catch (err) { log_('作業メールの整理でエラー: ' + err); } // 作業の合図を受信箱から外す
  try { extReadReplies_(); } catch (err) { log_('事業所の返信の読み取りでエラー: ' + err); } // 会社がメールで返した「○／×」を記録する
  try { updateSummary_(); } catch (err) { log_('集計でエラー: ' + err); } // 1時間に1回だけ作り直す
  var sh = sheet_(SHEET_REQ);
  try { ensureReqHeaders_(sh); } catch (err) {} // 「送迎確認」の列を先に足しておく（足せなくても rideCheckDue_ が列のない行には送らない）
  var vals = sh.getDataRange().getValues();
  var h = vals[0];
  var now = Date.now(), stateOf = {};
  for (var j = 1; j < vals.length; j++) stateOf[vals[j][0]] = vals[j][h.indexOf('状態')];
  for (var i = 1; i < vals.length; i++) {
    var r = toObj_(h, vals[i]);
    if (rideCheckDue_(r, now, stateOf)) { sendRideCheck_(r['受付番号']); continue; }
    if (r['状態'] !== ST.OPEN) continue;
    var age = openMinutes_(r['受付日時'], now, CONFIG.OPEN_HOURS); // 会社が動いている時間だけ数える
    var until = (new Date(r['希望日時']).getTime() - now) / 3600000;
    var today = Utilities.formatDate(new Date(), TZ, 'yyyyMMdd') === Utilities.formatDate(new Date(r['希望日時']), TZ, 'yyyyMMdd');
    var k = (r['日付のみ'] ? today : until < CONFIG.URGENT_HOURS) ? 0.5 : 1;
    // 見積もりが届いているあいだは、お客さまが選ぶのを待つ（お迎えの時刻を過ぎたら終わり）
    if (until < 0 || (age >= CONFIG.GIVE_UP_MIN * k && !(needsChoice_(r) && quotesOf_(r).filter(function (x) { return !x.withdrawn; }).length))) {
      giveUp_(r['受付番号']);
    } else if (!pickedIds_(r).length && age >= CONFIG.WAVE2_MIN * k && Number(r['通知段階']) < 2) {
      var sent = sendWave_(r['受付番号'], 2);
      notifyAdmin_('まだ決まっていません ' + r['受付番号'], Math.round(age) + '分たっても決まっていません。近くのエリア・全国対応の提携先にも送りました：' + (sent || 'なし') +
        '\nこのまま決まらなければ、' + Math.round(CONFIG.GIVE_UP_MIN * k) + '分でお客さまにお詫びを自動で送ります。\n\n' + rideText_(r));
    }
  }
}

// 締め切りの理由は、事業者からのお返事の履歴で出し分ける。既存の終了状態・時刻は変えない。
function unbookedOutcome_(r) {
  var replies = quotesOf_(r);
  replies = needsChoice_(r) && Array.isArray(replies) ? replies.filter(function (q) { return q && q.pid; }) : [];
  if (replies.some(function (q) { return !q.withdrawn; })) {
    return { label: '見積もりあり・予約未確定', subject: '予約が確定しないまま受付が終了しました',
      copy: 'ペットタクシー会社から空き状況と料金のお返事がありましたが、ご予約が確定しないまま受付が終了しました。以前のお返事の内容では予約できません。' };
  }
  if (replies.length) {
    return { label: 'お返事取り下げ・予約未確定', subject: 'お返事が取り下げられ、受付が終了しました',
      copy: 'ペットタクシー会社からのお返事が取り下げられ、ご予約は確定しませんでした。' };
  }
  return { label: '見つからず', subject: '申し訳ありません、空いている車が見つかりませんでした',
    copy: 'ご案内できる空き状況と料金のお返事がありませんでした。お力になれず、申し訳ありません。' };
}

function giveUp_(id) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var row = findReq_(id);
    if (!row || row.data['状態'] !== ST.OPEN) return;
    setReq_(row.rowIndex, { '状態': ST.NONE, '終了日時': new Date() });
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  var r = findReq_(id).data;
  var outcome = unbookedOutcome_(r);
  log_(id + ' ' + outcome.label);
  closeOthers_(r, '');
  toCustomer_(r, '【' + CONFIG.SERVICE_NAME + '】' + outcome.subject + '（受付番号 ' + id + '）' + legTag_(r),
    r['お名前'] + ' 様\n\nご依頼ありがとうございました。\n' + whenText_(r) + ' のお迎えについて、' + outcome.copy + '\n\n' +
    (r['ペアの受付番号'] ? 'これは往復の' + legTag_(r).slice(1) + 'のご依頼です。もう片方（受付番号 ' + r['ペアの受付番号'] + '）は、そのまま続いています。取り消す場合は、そちらのメールのリンクからどうぞ。\n\n' : '') +
    '時間を少しずらすと見つかることがあります。下のリンクから開くと、前回の内容が入った状態になるので、日時だけ変えてもう一度お送りいただけます。\n' + retryUrl_(id));
  notifyAdmin_(outcome.label + ' ' + id, 'お客さまに受付終了のお知らせを送りました。\n\n' + rideText_(r) + '\n\nお名前：' + r['お名前'] + '\n電話：' + r['電話番号']);
}

/* ───────── 送迎のあとの確認（飼い主さんに聞いて、会社の月末の申告と照らし合わせる） ───────── */

// 決まった予約で、送り届けた時刻（目安）から RIDE_CHECK_AFTER_HOURS たち、まだ聞いていない、いまが送ってよい時間帯
// Nori 2026-11-15「送り届けたあと12時間後くらいに。往復の場合は復路のあとね」
// stateOf：受付番号 → 状態（行きと帰りで別の会社の往復で、行きの分は帰りが決まっていれば帰りのほうで聞く）
function rideCheckDue_(r, now, stateOf) {
  if (!('送迎確認' in r) || r['状態'] !== ST.DONE || r['送迎確認'] || !r['メール']) return false; // 列がない古いシートでは送らない（同じメールをくり返さないため）
  if (/^行き/.test(String(r['区間'] || '')) && r['ペアの受付番号'] && stateOf && stateOf[r['ペアの受付番号']] === ST.DONE) return false;
  var at = rideEndAt_(r);
  if (!isFinite(at) || now - at < CONFIG.RIDE_CHECK_AFTER_HOURS * 3600000) return false;
  if (now - at > 14 * 24 * 3600000) return false; // 古すぎる予約には聞かない
  return inHours_(Number(Utilities.formatDate(new Date(now), TZ, 'H')), hoursOf_(CONFIG.RIDE_CHECK_SEND_HOURS));
}
// 送り届けた時刻の目安（ミリ秒）。乗っている時間は道のり1kmを2.4分とみる（料金の夜間の判定と同じ）。距離が分からなければ1時間。
// 往復は帰りのお迎えの時刻＋乗っている時間。帰りの時刻が分からない往復は、行きのお迎え＋行き帰りの時間＋2時間。
function rideEndAt_(r) {
  var go = new Date(r['お迎え予定']).getTime();
  if (!isFinite(go)) return NaN;
  var km = num_(r['概算km']), round = isRound_(r) && !r['区間'];
  var leg = km ? Math.min(600, Math.max(20, (round ? km / 2 : km) * 2.4)) * 60000 : 3600000;
  if (!round) return go + leg;
  var back = r['帰りの日時'] instanceof Date ? r['帰りの日時'].getTime() : new Date(r['帰りの日時'] || '').getTime();
  return isFinite(back) && back > go ? back + leg : go + leg * 2 + 2 * 3600000;
}

function rideUrl_(id) { return linkBase_() + '?a=ride&id=' + encodeURIComponent(id) + '&k=' + sign_(id + ':ride'); }

function sendRideCheck_(id) {
  var row = findReq_(id);
  if (!row || row.data['送迎確認']) return;
  setReq_(row.rowIndex, { '送迎確認': '確認中' });
  var r = row.data;
  toCustomer_(r, '【' + CONFIG.SERVICE_NAME + '】無事に送迎できましたか？（受付番号 ' + id + '）' + legTag_(r),
    r['お名前'] + ' 様\n\n先日はご利用ありがとうございました。\n' + fmt_(r['お迎え予定']) + ' の「' + r['決定した提携先'] + '」の送迎について、ひとつだけ教えてください。\n\n' +
    '▼ 送迎できたか・キャンセルしたかを答える（1回押すだけです）\n' + rideUrl_(id) + '\n\n' +
    'よろしければ、そのあとに出るアンケート（星を押すだけ）にもお答えください（任意です）。\n\n' +
    'サービスをよくするため、また提携の会社との確認のために使います。お答えの内容が、お客さまと会社とのやり取りに影響することはありません。', rideCheckHtml_(r, id));
  log_(id + ' 送迎の確認を送った');
}

// お客さまへ：無事に送迎できましたか？（Nori 2026-11-15「どんなメールのUIでとどくの？」→ ほかのメールと同じ見た目で、答えをメールの中のボタンで選べるように）
// ボタンは答えを選んだ画面を開くだけで、記録はその画面で「送る」を押したとき（メールのリンクを自動で開くしくみに押されても記録されないように）
// 「はい」のリンクにはアンケートの鍵（sk）と会社名・お迎えの時刻を付け、サイトの /go/ が受付の仕組みを待たずに星の画面を出す（Nori 2026-11-15「読み込みが少し長い」）
function rideCheckHtml_(r, id) {
  var u = rideUrl_(id);
  return mailPage_(
    mailHead_('ご利用ありがとうございました', '無事に送迎<br>できましたか？', MAIL_C.green) +
    mailCard_([
      ['🚕', 'ペットタクシー', r['決定した提携先']],
      ['🕙', 'お迎え', fmt_(r['お迎え予定'])]
    ]) +
    mailButton_('はい、送迎してもらいました', u + '&ans=done&sk=' + surveyKey_(id) + '&pn=' + encodeURIComponent(r['決定した提携先'] || '') + '&at=' + encodeURIComponent(fmt_(r['お迎え予定'])), 'このあと、星をタップするだけのアンケート（どれも任意）があります') +
    mailButtons2_([['キャンセルしました', u + '&ans=cancel'], ['予定と違いました', u + '&ans=other']]) +
    mailFine_([
      'サービスをよくするため、また提携の会社との確認のために使います。お答えの内容が、お客さまと会社とのやり取りに影響することはありません。',
      '受付番号 ' + id
    ]));
}

function ridePage_(q) {
  if (!q.id || q.k !== sign_(q.id + ':ride')) return page_('リンクが正しくありません', '<p>お手数ですが、届いたメールのリンクからもう一度開いてください。</p>');
  var row = findReq_(q.id);
  if (!row) return page_('見つかりません', '<p>このご依頼は見つかりませんでした。</p>');
  var r = row.data;
  var ANS = { done: '送迎あり', cancel: 'キャンセル（お客さま回答）', other: '予定と違った（お客さま回答）' };
  if (q.go === '1' && ANS[q.ans]) {
    setReq_(row.rowIndex, { '送迎確認': ANS[q.ans], '送迎確認日時': new Date() });
    log_(q.id + ' 送迎の確認：' + ANS[q.ans]);
    if (q.ans !== 'done') notifyAdmin_('送迎の確認：' + ANS[q.ans] + ' ' + q.id, '飼い主さんの答え：' + ANS[q.ans] + '\n会社：' + r['決定した提携先'] + '\n\n' + rideText_(r));
    if (q.ans !== 'cancel' && !surveyDone_(q.id)) return page_('ありがとうございました', '<p>お答えを受け付けました。</p>' + surveyForm_(q.id, r));
    return page_('ありがとうございました', '<p>お答えを受け付けました。またいつでもご利用ください。</p>');
  }
  if (r['送迎確認'] && r['送迎確認'] !== '確認中' && !/キャンセル/.test(r['送迎確認']) && !surveyDone_(q.id)) return page_('お答えいただいています', '<p>「' + esc_(r['送迎確認']) + '」で受け付けています。ありがとうございました。</p>' + surveyForm_(q.id, r));
  if (r['送迎確認'] && r['送迎確認'] !== '確認中') return page_('お答えいただいています', '<p>「' + esc_(r['送迎確認']) + '」で受け付けています。ありがとうございました。</p>');
  if (q.ans === 'done') return page_('送迎してもらいました', '<div class="box">' + nl2br_(esc_('ペットタクシー：' + r['決定した提携先'] + '\nお迎え予定：' + fmt_(r['お迎え予定']))) + '</div>' + surveyForm_(q.id, r, 'done'));
  if (ANS[q.ans]) {
    var one = '<form method="get" action="' + esc_(linkBase_()) + '" target="_top">' + hidden_('a', 'ride') + hidden_('id', q.id) + hidden_('k', q.k) + hidden_('go', '1') + hidden_('ans', q.ans) +
      '<button type="submit">「' + esc_(q.ans === 'cancel' ? 'キャンセルしました' : '予定と違いました') + '」で送る</button></form>';
    return page_(q.ans === 'cancel' ? 'キャンセルされたのですね' : '予定と違ったのですね', '<div class="box">' + nl2br_(esc_('ペットタクシー：' + r['決定した提携先'] + '\nお迎え予定：' + fmt_(r['お迎え予定']))) + '</div>' + one);
  }
  function btn(ans, label, gray) {
    return '<form method="get" action="' + esc_(linkBase_()) + '" target="_top">' + hidden_('a', 'ride') + hidden_('id', q.id) + hidden_('k', q.k) + hidden_('go', '1') + hidden_('ans', ans) +
      '<button type="submit"' + (gray ? ' class="gray"' : '') + '>' + esc_(label) + '</button></form>';
  }
  return page_('無事に送迎できましたか？', '<div class="box">' + nl2br_(esc_('受付番号：' + q.id + '\nペットタクシー：' + r['決定した提携先'] + '\nお迎え予定：' + fmt_(r['お迎え予定']))) + '</div>' +
    btn('done', 'はい、送迎してもらいました') + btn('cancel', 'キャンセルしました', true) + btn('other', '日時や内容が予定と違いました', true));
}

/* ───────── ご利用後のアンケート（a=survey。Nori 2026-11-14「作ろう」） ─────────
   「無事に送迎できましたか？」で「送迎してもらいました」「予定と違いました」と答えた方に、続けて聞く。
   答えは「アンケート」タブに1件1行。連絡先は入れない（受付番号と会社だけ）。
   Nori 2026-11-15「サイトの利用に関しての満足も聞けるように」「匿名でウェブに掲載していいか、実名で掲載していいかのパーミッションもとって。サイトと事業者に対する」「ユーザにとって負担なく」：
   Nori 2026-11-16「アンケートの許諾のやつは違うな。そもそものサイトの利用規約の方に入れておこう」：載せてよいかは聞かない。
   利用規約の第9条（ご利用後のアンケート）で、感想はお名前・連絡先を出さずに載せることがあると決め、画面にはその一文とリンクだけ出す。
   載せてほしくない方はお問い合わせから（受付番号で探して載せない）。お名前は残さない。サイトに載せるのは、運営者が読んでから。 */
var SHEET_SURVEY = 'アンケート';
var SURVEY_HEADERS = ['答えた日時', '受付番号', '提携先ID', '会社', 'お迎えの都道府県', 'お迎え予定', '全体の満足度（星）', '会社の対応（星）', '料金の納得感（星）', '会社へのひとこと',
  'サイトの使いやすさ（星）', 'サイトへのひとこと', '会社への感想の掲載', 'サイトへの感想の掲載', 'お名前（11/16より前に実名でOKを選んだ方だけ）'];
// Nori 2026-11-14「簡単に答えられるように。基本星で回答」。11-15 にサイトの使いやすさを足した
var SURVEY_Q = { sat: '全体の満足度', staff: 'ペットタクシーの会社の対応', fare: '料金の納得感', site: 'このサイトの使いやすさ' };
var SURVEY_PUB_TEXT = { no: '載せない', anon: '匿名でOK', name: '実名でOK' }; // 11/15〜16 の形で届いた答えのため
var SURVEY_TERMS_NOTE = 'いただいたご感想は、<a href="https://pet.shiokonbu.com/terms/" target="_blank" rel="noopener">利用規約</a>の第9条にしたがって、お名前・連絡先を出さずにサイトに載せることがあります。ひとことには電話番号・住所は書かないでください。';
function surveySheet_() {
  var sh = ensureSheet_(SpreadsheetApp.getActive(), SHEET_SURVEY, SURVEY_HEADERS);
  // 前からあるタブは見出しを今の形にそろえる（列は後ろに足しただけなので、前の行はそのまま）
  if (sh.getLastColumn() <= SURVEY_HEADERS.length && sh.getRange(1, 1, 1, SURVEY_HEADERS.length).getValues()[0].join('|') !== SURVEY_HEADERS.join('|')) {
    sh.getRange(1, 1, 1, SURVEY_HEADERS.length).setValues([SURVEY_HEADERS]).setFontWeight('bold').setBackground('#fff1e6');
  }
  return sh;
}
function surveyKey_(id) { return sign_(id + ':survey'); }
function surveyDone_(id) {
  var sh = sheet_(SHEET_SURVEY);
  if (!sh || sh.getLastRow() < 2) return false;
  return sh.getRange(2, 2, sh.getLastRow() - 1, 1).getValues().some(function (v) { return String(v[0]) === String(id); });
}
function surveyForm_(id, r, ride) {
  // 星もえらぶ欄も押すだけ（JSなし。星は右から並べて、選んだ星より左も色がつくようにする）。go/index.html の同じ画面とそろえる
  var css = '<style>.sv{background:#fbfaf9;border:1px solid #eee5dc;border-radius:16px;padding:14px 12px 10px;margin:12px 0}.sv .sq{font-weight:700;margin:0 0 4px;text-align:center}' +
    '.stars{display:flex;flex-direction:row-reverse;justify-content:center;gap:4px}.stars input{position:absolute;opacity:0;width:1px;height:1px}' +
    '.stars label{display:flex;align-items:center;justify-content:center;width:52px;height:52px;font-size:2.4rem;line-height:1;color:#ddd6ce;cursor:pointer;margin:0;padding:0;font-weight:400;transition:transform .1s,color .1s;-webkit-tap-highlight-color:transparent}' +
    '.stars label:active{transform:scale(1.25)}.stars input:checked~label{color:#ffa41c}.stars input:focus-visible+label{outline:2px solid #ff6a1a;border-radius:10px}' +
    '.sv .ends{display:flex;justify-content:space-between;font-size:.75rem;color:#8a837c;max-width:290px;margin:2px auto 0}' +
    '.svh{font-weight:800;margin:22px 0 2px}.svc{font-weight:700;margin:12px 0 4px;font-size:.92rem}.sv textarea{min-height:64px}' +
    '</style>';
  var stars = function (key) {
    var h = '<p class="sq">' + esc_(SURVEY_Q[key]) + '</p><div class="stars" role="radiogroup" aria-label="' + esc_(SURVEY_Q[key]) + '">';
    for (var n = 5; n >= 1; n--) {
      var fid = 'sv_' + key + n;
      h += '<input type="radio" name="' + key + '" value="' + n + '" id="' + fid + '"><label for="' + fid + '" title="星' + n + 'つ" aria-label="星' + n + 'つ">★</label>';
    }
    return h + '</div><div class="ends"><span>いまひとつ</span><span>とてもよい</span></div>';
  };
  var html = css + '<h2>' + (ride ? 'よろしければ、ご感想も教えてください' : 'よろしければ、かんたんなアンケートにもご協力ください') + '</h2>' +
    '<p class="note">星をタップするだけです（どれも任意）。' + (ride ? '何も選ばずに「送る」を押してもかまいません。' : '') + '</p>' +
    '<form method="get" action="' + esc_(linkBase_()) + '" target="_top">' + hidden_('a', 'survey') + hidden_('id', id) + hidden_('k', surveyKey_(id)) + hidden_('go', '1') + (ride ? hidden_('ride', ride) : '') +
    '<div class="sv">' + stars('sat') + '</div>' +
    '<p class="svh">ペットタクシーの会社について</p>' +
    '<div class="sv">' + stars('staff') + '</div><div class="sv">' + stars('fare') +
    '<p class="svc">会社へのひとこと（任意）</p><textarea name="comment" maxlength="500" placeholder="よかったこと、こまったことなど"></textarea></div>' +
    '<p class="svh">このサイトについて</p>' +
    '<div class="sv">' + stars('site') +
    '<p class="svc">サイトへのひとこと（任意）</p><textarea name="scomment" maxlength="500" placeholder="使いやすかったこと、わかりにくかったことなど"></textarea></div>' +
    '<p class="note">' + SURVEY_TERMS_NOTE + '</p>' +
    '<button type="submit">' + (ride ? '送る' : 'アンケートを送る') + '</button></form>';
  return html;
}
function surveyPage_(q) {
  if (!q.id || q.k !== surveyKey_(q.id)) return page_('リンクが正しくありません', '<p>お手数ですが、届いたメールのリンクからもう一度開いてください。</p>');
  var row = findReq_(q.id);
  if (!row) return page_('見つかりません', '<p>このご依頼は見つかりませんでした。</p>');
  var r = row.data;
  if (q.ride === 'done' && q.go === '1' && (!r['送迎確認'] || r['送迎確認'] === '確認中')) {
    setReq_(row.rowIndex, { '送迎確認': '送迎あり', '送迎確認日時': new Date() });
    log_(q.id + ' 送迎の確認：送迎あり');
  }
  if (surveyDone_(q.id)) return page_('ありがとうございました', '<p>お答えを受け付けました。またいつでもご利用ください。</p>');
  if (q.go !== '1') return page_('ご利用後のアンケート', surveyForm_(q.id, r));
  var pick = function (key) { var v = Number(q[key]); return v >= 1 && v <= 5 && Math.floor(v) === v ? v : ''; };
  // 載せてよいかはもう聞かない（利用規約の第9条で匿名で載せることがある）。前の形で届いたものだけ、その答えを残す
  var pubOf = function (key) { return q[key] === '1' ? (q.pub_name === '1' ? 'name' : 'anon') : SURVEY_PUB_TEXT[q[key]] ? q[key] : ''; };
  var safe = function (t) { return /^[=+\-@]/.test(t) ? "'" + t : t; };
  var a = { sat: pick('sat'), staff: pick('staff'), fare: pick('fare'), site: pick('site'),
    comment: clip_(String(q.comment || '').trim(), 500), scomment: clip_(String(q.scomment || '').trim(), 500), pubCo: pubOf('pub_co'), pubSite: pubOf('pub_site') };
  if (!a.sat && !a.staff && !a.fare && !a.site && !a.comment && !a.scomment) {
    if (q.ride === 'done') return page_('ありがとうございました', '<p>お答えを受け付けました。またいつでもご利用ください。</p>');
    return page_('ご利用後のアンケート', '<p class="note">どれか1つ選んでから送ってください。</p>' + surveyForm_(q.id, r));
  }
  // 実名でOKを選んだときだけ、お名前を残す（どちらにも「実名でOK」がなければ空のまま）
  var realName = (a.pubCo === 'name' || a.pubSite === 'name') ? String(r['お名前'] || '') : '';
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (surveyDone_(q.id)) return page_('ありがとうございました', '<p>アンケートはすでにお答えいただいています。</p>');
    surveySheet_().appendRow([new Date(), String(q.id), r['決定した提携先ID'], r['決定した提携先'], r['都府県'], r['お迎え予定'], a.sat, a.staff, a.fare, safe(a.comment),
      a.site, safe(a.scomment), SURVEY_PUB_TEXT[a.pubCo] || '利用規約（匿名）', SURVEY_PUB_TEXT[a.pubSite] || '利用規約（匿名）', safe(realName)]);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  log_(q.id + ' アンケートの答え');
  var star = function (v) { return v ? '星' + v : '―'; };
  notifyAdmin_('アンケート ' + q.id + '：' + r['決定した提携先'] + (a.sat ? '（満足度 ' + a.sat + '）' : ''),
    '■ 会社：' + r['決定した提携先'] + '\n■ お迎え予定：' + fmt_(r['お迎え予定']) + '\n■ 全体の満足度：' + star(a.sat) +
    '\n\n【会社について】\n■ 会社の対応：' + star(a.staff) + '\n■ 料金の納得感：' + star(a.fare) + '\n■ ひとこと：' + (a.comment || '―') +
    '\n\n【サイトについて】\n■ サイトの使いやすさ：' + star(a.site) + '\n■ ひとこと：' + (a.scomment || '―') +
    (realName ? '\n\n■ 実名で載せるときのお名前：' + realName : '') + '\n\n「アンケート」タブにも入っています。');
  return page_('ありがとうございました', '<p>アンケートを受け付けました。いただいた声は、サイトとサービスをよくするために使わせていただきます。</p><p>またいつでもご利用ください。</p>');
}

// テスト：アンケートのメール（送迎の確認）を1通だけ送る（Nori 2026-11-15「テストで僕に送れる？」）。
// 予約シートに「テスト」の行を1つ足して送る（お名前が「テスト」で始まるので集計には入らない。アンケートの答えも集計から外す）。会社には何も送らない。
// to を省くと、このスクリプトを動かしている人のアドレスへ。例：sendTestRideCheck('あなたのアドレス')
function sendTestRideCheck(to) {
  to = String(to || Session.getEffectiveUser().getEmail() || '').trim();
  if (!/^[^@\s]+@[^@\s]+$/.test(to)) throw new Error('送り先のメールアドレスがありません');
  var sh = sheet_(SHEET_REQ);
  ensureReqHeaders_(sh);
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  var id = newId_(sh), now = new Date(), at = new Date(now.getTime() - 24 * 3600000);
  var r = { '受付番号': id, '受付日時': now, '状態': ST.DONE, '都府県': '東京', 'お迎えの場所': '（テスト）', '行き先': '（テスト）', '希望日時': at, '片道・往復': '片道',
    'お名前': 'テスト（アンケートの見本）', 'メール': to, '決定した提携先ID': 'TEST', '決定した提携先': 'ペットタクシー（テストの見本）', 'お迎え予定': at, '決定日時': now, '送迎確認': '', '依頼の種類': '問い合わせ' };
  sh.appendRow(head.map(function (k) { return k in r ? r[k] : ''; }));
  SpreadsheetApp.flush();
  sendRideCheck_(id);
  log_(id + ' テストの送迎の確認を送った（' + to + '）');
  return id + ' を ' + to + ' に送りました';
}

/* ───────── 集計（「集計」タブ。1日1回 checkPending から作り直す。手で直さない） ─────────
   月ごと（受付日時の月）に、問い合わせ → 予約確定 → 取り消し・見つからず → 送迎の確認 → アンケート を数える。
   テストの依頼（お名前が「テスト」で始まる・運営のアドレスから）は数えない。個人情報を消したあとの行は見分けられないのでそのまま数える。 */
var SHEET_SUMMARY = '集計';
function updateSummary_(force) {
  var day = Utilities.formatDate(new Date(), TZ, 'yyyyMMddH'), props = PropertiesService.getScriptProperties();
  if (!force && props.getProperty('summary_hour') === day) return;
  props.setProperty('summary_hour', day);
  var sh = sheet_(SHEET_REQ), vals = sh.getDataRange().getValues(), h = vals[0], m = {}, months = [], testIds = {};
  var admin = String(adminEmail_() || '').toLowerCase();
  var row0 = function (k) { if (!m[k]) { m[k] = { ask: 0, done: 0, cancel: 0, none: 0, open: 0, rode: 0, rcancel: 0, other: 0, noans: 0, sv: 0, satSum: 0, satN: 0, siteSum: 0, siteN: 0 }; months.push(k); } return m[k]; };
  for (var i = 1; i < vals.length; i++) {
    var r = toObj_(h, vals[i]);
    if (!r['受付番号']) continue;
    if (/^\s*テスト/.test(String(r['お名前'] || '')) || (admin && String(r['メール'] || '').trim().toLowerCase() === admin)) { testIds[String(r['受付番号'])] = 1; continue; }
    var t = r['受付日時'] instanceof Date ? r['受付日時'] : new Date(r['受付日時']);
    if (isNaN(t.getTime())) continue;
    var c = row0(Utilities.formatDate(t, TZ, 'yyyy-MM'));
    c.ask++;
    var st = r['状態'], rc = String(r['送迎確認'] || '');
    if (st === ST.DONE) c.done++; else if (st === ST.CANCEL) c.cancel++; else if (st === ST.NONE) c.none++; else c.open++;
    if (r['決定日時']) { if (st === ST.CANCEL) c.done++; } // 決まってから取り消したものも「予約確定」に数える
    if (rc === '送迎あり') c.rode++; else if (/キャンセル/.test(rc)) c.rcancel++; else if (/予定と違/.test(rc)) c.other++; else if (st === ST.DONE && rc === '確認中') c.noans++;
  }
  var sv = sheet_(SHEET_SURVEY);
  if (sv && sv.getLastRow() > 1) sv.getRange(2, 1, sv.getLastRow() - 1, Math.max(11, Math.min(sv.getLastColumn(), SURVEY_HEADERS.length))).getValues().forEach(function (v) {
    if (testIds[String(v[1])] || String(v[2]) === 'TEST') return; // テストの答えは数えない
    var t = v[0] instanceof Date ? v[0] : new Date(v[0]);
    if (isNaN(t.getTime())) return;
    var c = row0(Utilities.formatDate(t, TZ, 'yyyy-MM'));
    c.sv++;
    if (Number(v[6])) { c.satSum += Number(v[6]); c.satN++; }
    if (Number(v[10])) { c.siteSum += Number(v[10]); c.siteN++; }
  });
  months.sort();
  var head = ['月', '問い合わせ', '予約確定（あとで取り消しも含む）', '取り消し（確定の前・あと）', '見つからず', 'まだ返事待ち', '送迎あり（お客さまの答え）', 'キャンセル（お客さまの答え）', '予定と違った（お客さまの答え）', '送迎の確認に未回答', 'アンケートの数', '満足度の平均', 'サイトの使いやすさの平均'];
  var out = [head].concat(months.map(function (k) {
    var c = m[k];
    return [k, c.ask, c.done, c.cancel, c.none, c.open, c.rode, c.rcancel, c.other, c.noans, c.sv, c.satN ? Math.round(c.satSum / c.satN * 10) / 10 : '', c.siteN ? Math.round(c.siteSum / c.siteN * 10) / 10 : ''];
  }));
  var ss = SpreadsheetApp.getActive(), sum = ss.getSheetByName(SHEET_SUMMARY) || ss.insertSheet(SHEET_SUMMARY);
  sum.clearContents();
  sum.getRange(1, 1, out.length, head.length).setValues(out);
  sum.getRange(1, 1, 1, head.length).setFontWeight('bold').setBackground('#fff1e6');
  sum.setFrozenRows(1);
  sum.getRange(out.length + 2, 1).setValue('このタブは自動で作り直します（1時間ごと）。手で直しても消えます。テストの依頼は数えていません。更新：' + Utilities.formatDate(new Date(), TZ, 'yyyy/MM/dd HH:mm'));
}
// 手で今すぐ作り直したいとき（Apps Script の画面で選んで実行。何も送らない）
function updateSummary() { updateSummary_(true); }

/* ───────── お客さまへのメール ───────── */

function sendReceipt_(r) {
  var lineNote = '';
  if (CONFIG.LINE_CHANNEL_ACCESS_TOKEN && CONFIG.LINE_ADD_URL) {
    lineNote = '\n\n▼ LINEでもお知らせを受け取れます\n友だち追加して、受付番号「' + r['受付番号'] + '」を送ってください。\n' + CONFIG.LINE_ADD_URL;
  }
  toCustomer_(r, '【' + CONFIG.SERVICE_NAME + '】' + (isAsk_(r) ? 'お問い合わせを受け付けました' : '受け付けました') + '（受付番号 ' + r['受付番号'] + '）' + legTag_(r),
    r['お名前'] + ' 様\n\nお問い合わせありがとうございます。受け付けました。\n' + (isAsk_(r) ? '※まだ予約は確定していません。\n\n選んだ会社「' + r['指定した提携先'] + '」に、この日時の空き状況と料金を問い合わせています。ほかの会社には問い合わせません。\n会社から空き状況と確定料金のお返事が届いたら、メールでお送りします' + (pickedIds_(r).length > 1 ? '（届くたびにお送りします）' : '') + '。内容に納得できたら、メールの「この内容で予約する」を押してください。押した時点で予約が確定します' + (pickedIds_(r).length > 1 ? '（ほかの会社へのお問い合わせは締め切ります）' : '') + '。\n\n'
      : isQuoteReq_(r) ? '選んだ会社「' + r['指定した提携先'] + '」にお見積もりを依頼しています。ほかの会社には依頼しません。お見積もりが届くたびにメールでお送りするので、料金をくらべて、決める会社のリンクを押してください。押すまで予約は決まりません。\n\n'
      : needsChoice_(r) ? '選んだ会社「' + r['指定した提携先'] + '」に空き状況を確認しています。ほかの会社には依頼しません。引き受けた会社から、お迎えの時間と確定料金が届くたびにメールでお送りするので、決める会社のリンクを押してください。押した時点で予約が決まり、ほかの会社への依頼は取り消します。\n\n'
      : (r['指定した提携先'] ? '選んだ会社「' + r['指定した提携先'] + '」に空き状況を確認しています。ほかの会社には依頼しません。' : 'いま、空いているペットタクシーを探しています。') + '引き受けが決まりしだい、お迎えの時間と確定料金をお送りします。\n\n') +
    '受付番号：' + r['受付番号'] + '\n' + rideText_(r) +
    (num_(r['概算料金']) ? '\n■ 料金の目安（概算）：' + estShown_(r) + '\n　※各社の公式サイトの料金表から計算した概算（100円単位）です。当日の道順などで変わります。確定料金は、問い合わせた会社の返事でお知らせします' : '') + lineNote +
    '\n\n▼ 取り消す場合はこちら（予約が確定する前ならいつでも無料です）\n' + cancelUrl_(r['受付番号']) +
    '\n\n※このメールは自動でお送りしています。');
}

function toCustomer_(r, subject, text, html) {
  if (r['メール']) mail_(r['メール'], subject, text + footer_(), html || '');
  if (r['お客さまLINE']) linePush_(r['お客さまLINE'], text);
}

/* ───────── LINE（公式アカウントを作ったら使えます） ───────── */

// 提携先：LINEで「登録コード」を送ると、その提携先へのお知らせがLINEになります
// お客さま：LINEで「受付番号」を送ると、決まったときのお知らせがLINEにも届きます
function handleLine_(body) {
  (body.events || []).forEach(function (ev) {
    var uid = ev.source && ev.source.userId;
    if (!uid || !ev.replyToken) return;
    if (ev.type === 'follow') {
      return lineReply_(ev.replyToken, '友だち追加ありがとうございます！\nご依頼のお知らせを受け取るには、メールに書いてある「受付番号」（例：1026-4821）を送ってください。');
    }
    if (ev.type !== 'message' || !ev.message || ev.message.type !== 'text') return;
    var t = toHalf_(ev.message.text).replace(/\s/g, '').toUpperCase();

    var pt = partners_().filter(function (x) { return x.lineCode && x.lineCode.toUpperCase() === t; })[0];
    if (pt) {
      sheet_(SHEET_PARTNER).getRange(pt.row, partnerCol_('LINE userId')).setValue(uid);
      log_('提携先LINE登録: ' + pt.id);
      return lineReply_(ev.replyToken, pt.name + ' 様\n登録できました。これからご依頼のお知らせをLINEでお送りします。');
    }
    var m = t.match(/(\d{4})-?(\d{4})/);
    var row = m && findReq_(m[1] + '-' + m[2]);
    if (row) {
      setReq_(row.rowIndex, { 'お客さまLINE': uid });
      var s = row.data['状態'];
      var msg = s === ST.DONE ? 'ペットタクシー「' + row.data['決定した提携先'] + '」に決まっています。\nお迎え予定：' + fmt_(row.data['お迎え予定']) + '\n料金（確定・税込）：' + fareText_(row.data['料金の目安'], row.data['高速利用時の料金'])
        : s === ST.OPEN ? 'いま、空いているペットタクシーを探しています。決まったらLINEでもお知らせしますね。'
        : 'このご依頼の受付は終わっています（' + s + '）。';
      return lineReply_(ev.replyToken, '受付番号 ' + row.data['受付番号'] + ' を確認しました。\n' + msg);
    }
    lineReply_(ev.replyToken, 'メッセージありがとうございます。\nご依頼のお知らせを受け取るには「受付番号」（例：1026-4821）を送ってください。\nご依頼はこちらから：' + CONFIG.SITE_URL);
  });
}

function lineReply_(token, text) {
  lineApi_('reply', { replyToken: token, messages: [{ type: 'text', text: text.slice(0, 4900) }] });
}

function linePush_(to, text) {
  return lineApi_('push', { to: to, messages: [{ type: 'text', text: text.slice(0, 4900) }] });
}

function lineApi_(kind, payload) {
  if (!CONFIG.LINE_CHANNEL_ACCESS_TOKEN) return false;
  var res = UrlFetchApp.fetch('https://api.line.me/v2/bot/message/' + kind, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + CONFIG.LINE_CHANNEL_ACCESS_TOKEN },
    payload: JSON.stringify(payload)
  });
  if (res.getResponseCode() === 200) return true;
  log_('LINE送信エラー ' + res.getResponseCode() + ': ' + res.getContentText());
  return false;
}

/* ───────── 送信まわり ───────── */

// 提携先へ：こちらのLINEに登録済みならLINE → メール → 先方LINE公式（運営者がボタンで送信）
// 戻り値：'auto'（自動で送った）/ 'manual'（手配ページから運営者が送る）/ false（届けられない）
function deliver_(pt, subject, text, r, html) {
  if (r && isTest_(r)) {
    if (!pt.email && !pt.lineId && !pt.oaId && !pt.lineUrl) return false;
    var to = pt.email || (pt.lineId ? 'こちらのLINE' : 'LINE公式 ' + (pt.oaId || pt.lineUrl));
    return mail_(adminEmail_(), '【テスト｜本来は ' + pt.name + '（' + to + '）へ】' + subject, text + footer_(), html || '') ? 'auto' : false;
  }
  if (pt.lineId && CONFIG.LINE_CHANNEL_ACCESS_TOKEN && linePush_(pt.lineId, text)) return 'auto';
  if (pt.email && mail_(pt.email, '【' + CONFIG.SERVICE_NAME + '】' + subject, text + footer_(), html || '')) return 'auto';
  if (pt.oaId || pt.lineUrl) return 'manual';
  log_('届けられませんでした: ' + pt.id + ' ' + subject);
  return false;
}

// 声をかけたほかの会社へ「締め切りました」（自動で送れる相手だけ。LINE公式の相手は手配ページにボタン）
function closeOthers_(r, winnerId) {
  String(r['通知した提携先'] || '').split(',').filter(String).forEach(function (pid) {
    if (pid === winnerId) return;
    var pt = partnerById_(pid);
    if (pt && (pt.email || (pt.lineId && CONFIG.LINE_CHANNEL_ACCESS_TOKEN))) deliver_(pt, '【締め切り】' + r['受付番号'] + ' のご依頼', closedText_(r, pt), r);
  });
}

function notifyAdmin_(subject, text) {
  if (!CONFIG.ADMIN_NOTIFY) return;
  // メールの1日の上限が近いときは、お客さま・会社あてを先に残すため、運営者あての通知を止める（ログには残る）
  try { if (MailApp.getRemainingDailyQuota() < CONFIG.MAIL_RESERVE) { log_('上限が近いので運営者への通知を省略：' + subject); return; } } catch (e) {}
  mail_(adminEmail_(), '[運営] ' + subject, text + '\n\n予約シート：' + SpreadsheetApp.getActive().getUrl());
}

function mail_(to, subject, body, html) {
  try {
    var replyTo = CONFIG.REPLY_TO || CONFIG.FROM_EMAIL || adminEmail_();
    if (fromOk_()) {
      var opt = { from: CONFIG.FROM_EMAIL, name: CONFIG.SERVICE_NAME, replyTo: replyTo };
      if (html) opt.htmlBody = html;
      GmailApp.sendEmail(to, subject, body, opt);
    } else {
      var m = { to: to, subject: subject, body: body, name: CONFIG.SERVICE_NAME, replyTo: replyTo };
      if (html) m.htmlBody = html;
      MailApp.sendEmail(m);
    }
    return true;
  } catch (err) {
    log_('メール送信エラー（' + to + '）: ' + err);
    return false;
  }
}

// FROM_EMAIL がGmailの送信元に登録済みか（1回の実行の中では覚えておく）
var FROM_OK_ = null;
function fromOk_() {
  if (FROM_OK_ !== null) return FROM_OK_;
  try {
    var f = String(CONFIG.FROM_EMAIL || '').toLowerCase();
    FROM_OK_ = !!f && GmailApp.getAliases().some(function (a) { return String(a).toLowerCase() === f; });
  } catch (err) { FROM_OK_ = false; }
  return FROM_OK_;
}

/* ───────── 見た目のあるメール（Nori 2026-11-09「文字が多くてげんなり」「案にアップデートして・GASも」） ─────────
   文字だけの本文（body）はそのまま残し、メールアプリが対応していれば同じ内容を見やすい形（htmlBody）で見せる。
   書いてある内容・条件は文字だけの本文と同じ。カードに載せない細かい説明は、下に小さく残す。 */
var MAIL_C = { orange: '#EE6A1F', blue: '#2F6FA8', green: '#2E8B57', ink: '#1F2A37', sub: '#6B665F', bg: '#F3F1EE', note: '#FFF4EA', line: '#F0ECE6' };
function mh_(s) { return nl2br_(esc_(s)); }
function mailPage_(inner) {
  return '<!doctype html><html><body style="margin:0;padding:0;background:' + MAIL_C.bg + '">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:' + MAIL_C.bg + '"><tr><td align="center" style="padding:16px 12px">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;font-family:-apple-system,\'Hiragino Sans\',\'Noto Sans JP\',sans-serif;color:' + MAIL_C.ink + '">' +
    '<tr><td style="text-align:center;font-size:13px;font-weight:700;color:' + MAIL_C.orange + ';padding:4px 0 12px">' + esc_(PAGE_BRAND || CONFIG.SERVICE_NAME) + '</td></tr>' +
    inner +
    '<tr><td style="font-size:11px;color:#8A857E;line-height:1.6;padding:20px 4px 8px;text-align:center">' + esc_(PAGE_BRAND || CONFIG.SERVICE_NAME) + '　<a href="' + esc_(CONFIG.SITE_URL) + '" style="color:#8A857E">' + esc_(CONFIG.SITE_URL) + '</a><br>このメールに返信すると運営に届きます。</td></tr>' +
    '</table></td></tr></table></body></html>';
}
function mailHead_(badge, title, color) {
  return '<tr><td style="text-align:center;padding:4px 0 16px">' +
    (badge ? '<span style="display:inline-block;background:' + (color || MAIL_C.orange) + ';color:#fff;border-radius:999px;padding:4px 14px;font-size:12px;font-weight:700">' + esc_(badge) + '</span>' : '') +
    '<div style="font-size:22px;font-weight:800;line-height:1.4;margin-top:10px">' + title + '</div></td></tr>';
}
function mailCard_(rows) {
  rows = rows.filter(function (x) { return x && x[2]; });
  return '<tr><td style="background:#fff;border-radius:16px;padding:4px 16px">' + rows.map(function (x, i) {
    return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"' + (i ? ' style="border-top:1px solid ' + MAIL_C.line + '"' : '') + '><tr>' +
      '<td width="34" valign="top" style="font-size:20px;padding:12px 0">' + x[0] + '</td>' +
      '<td style="padding:12px 0"><div style="font-size:12px;color:' + MAIL_C.sub + '">' + esc_(x[1]) + '</div>' +
      '<div style="font-size:16px;font-weight:700;line-height:1.5">' + mh_(x[2]) + '</div>' +
      (x[3] ? '<div style="font-size:12px;color:' + MAIL_C.sub + ';line-height:1.5">' + mh_(x[3]) + '</div>' : '') + '</td></tr></table>';
  }).join('') + '</td></tr>';
}
function mailButton_(label, url, sub) {
  return '<tr><td style="padding:18px 0 4px;text-align:center"><a href="' + esc_(url) + '" style="display:block;background:' + MAIL_C.orange + ';color:#fff;text-decoration:none;border-radius:999px;padding:14px;font-size:17px;font-weight:800">' + esc_(label) + '</a>' +
    (sub ? '<div style="font-size:12px;color:' + MAIL_C.sub + ';margin-top:6px">' + mh_(sub) + '</div>' : '') + '</td></tr>';
}
function mailButtons2_(list) {
  list = list.filter(function (x) { return x && x[1]; });
  if (!list.length) return '';
  return '<tr><td style="padding:14px 0 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' + list.map(function (x, i) {
    return '<td width="' + Math.floor(100 / list.length) + '%" style="' + (i ? 'padding-left:10px' : '') + '"><a href="' + esc_(x[1]) + '" style="display:block;text-align:center;border:2px solid ' + MAIL_C.orange + ';color:' + MAIL_C.orange + ';text-decoration:none;border-radius:999px;padding:10px;font-size:15px;font-weight:800">' + esc_(x[0]) + '</a></td>';
  }).join('') + '</tr></table></td></tr>';
}
// 連絡先のボタン（押す前にどこへかかるか分かるよう、番号・アドレスをボタンに書く。Nori 2026-11-09）
function mailContactButtons_(tel, telShown, email) {
  var list = [tel ? ['📞', telShown + ' に電話する', 'tel:' + tel] : null, email ? ['✉', email + ' にメールする', 'mailto:' + email] : null].filter(Boolean);
  if (!list.length) return '';
  return list.map(function (x) {
    return '<tr><td style="padding:10px 0 0"><a href="' + esc_(x[2]) + '" style="display:block;text-align:center;border:2px solid ' + MAIL_C.orange + ';color:' + MAIL_C.orange + ';text-decoration:none;border-radius:999px;padding:10px 12px;font-size:15px;font-weight:800;word-break:break-all">' + esc_(x[0] + ' ' + x[1]) + '</a></td></tr>';
  }).join('');
}
function mailNotes_(items) {
  items = items.filter(function (x) { return x && x[1]; });
  if (!items.length) return '';
  return '<tr><td style="padding-top:14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:' + MAIL_C.note + ';border-radius:14px"><tr><td style="padding:6px 14px">' +
    items.map(function (x) { return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td width="26" valign="top" style="font-size:15px;padding:7px 0">' + x[0] + '</td><td style="font-size:14px;line-height:1.6;padding:7px 0">' + mh_(x[1]) + '</td></tr></table>'; }).join('') +
    '</td></tr></table></td></tr>';
}
function mailSteps_(steps) {
  return '<tr><td style="padding-top:14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' + steps.map(function (x, i) {
    return '<td width="' + Math.floor(100 / steps.length) + '%" valign="top" style="' + (i ? 'padding-left:6px' : '') + '"><div style="background:#fff;border-radius:12px;padding:10px 6px;text-align:center;font-size:12px;line-height:1.4">' +
      '<div style="width:24px;height:24px;line-height:24px;border-radius:12px;background:' + MAIL_C.orange + ';color:#fff;font-weight:800;margin:0 auto 4px">' + (i + 1) + '</div>' + mh_(x) + '</div></td>';
  }).join('') + '</tr></table></td></tr>';
}
// 細かい説明（小さく灰色）。links は [文言, URL]
function mailFine_(parts) {
  parts = parts.filter(Boolean);
  if (!parts.length) return '';
  return '<tr><td style="font-size:12px;color:' + MAIL_C.sub + ';line-height:1.7;padding:16px 4px 0">' + parts.map(function (x) {
    return Array.isArray(x) ? '<a href="' + esc_(x[1]) + '" style="color:' + MAIL_C.sub + '">' + esc_(x[0]) + '</a>' : mh_(x);
  }).join('<br>') + '</td></tr>';
}
// 依頼のくわしい内容（会社あて。文字だけの本文と同じ項目を小さく）
function mailDetail_(title, text) {
  return '<tr><td style="padding-top:14px"><div style="background:#fff;border-radius:14px;padding:12px 14px;font-size:13px;line-height:1.7;color:' + MAIL_C.ink + '"><div style="font-weight:700;color:' + MAIL_C.sub + ';font-size:12px;margin-bottom:4px">' + esc_(title) + '</div>' + mh_(String(text).replace(/^\n+/, '')) + '</div></td></tr>';
}
function petSummary_(r) {
  if (Number(r['ペット数']) >= 2 && r['ペット詳細']) return r['ペット数'] + '匹';
  return [r['種類'], r['犬種・猫種'] ? '（' + r['犬種・猫種'] + '）' : '', r['体重kg'] ? r['体重kg'] + 'kg' : '', r['年齢'] ? '・' + r['年齢'] + '歳' : ''].filter(String).join('');
}
function backText_(r) {
  return r['帰りの日時'] instanceof Date ? '帰りは ' + fmt_(r['帰りの日時']).replace(/^.*\) /, '') : '';
}

// 会社へ：空き状況と料金のお問い合わせ（問い合わせの形のときだけ。ほかの形は文字だけ）
function requestHtml_(r, pt) {
  if (!isAsk_(r)) return '';
  var round = isRound_(r), checks = checks_(pt, r).ask;
  return mailPage_(
    mailHead_('お名前・連絡先は、予約が決まったらお知らせします', '空き状況と料金の<br>お問い合わせです', MAIL_C.blue) +
    mailCard_([
      ['🕙', '日時', whenText_(r), [r['片道・往復'], backText_(r)].filter(String).join('・')],
      ['📍', '区間', PREF_FULL[r['都府県']] + ' ' + r['お迎えの場所'] + '\n→ ' + r['行き先'], r['経由地'] ? '経由：' + r['経由地'] : ''],
      ['🐾', 'ペット', petSummary_(r), [cageText_(r['キャリー']), r['同乗人数'] ? '同乗' + r['同乗人数'] : '', r['荷物'] ? '荷物' + r['荷物'] : ''].filter(String).join('・')],
      ['💴', 'お支払い', payForPartner_(pt).replace(/（貴社の設定としてお客さまにもお伝えしています）$/, '')]
    ]) +
    mailButton_('空き状況と料金を返事する', acceptUrl_(r['受付番号'], pt.id), inputWord_(r) + 'を入れるだけ') +
    mailNotes_([
      checks.length ? ['☑', '引き受ける前にご確認ください（できない場合はお受けにならないでください）\n' + checks.map(function (x) { return '・' + x; }).join('\n')] : null,
      ['⏱', '当日の道路事情' + (round ? 'や待ち時間' : '') + 'で料金表どおりに変わる分は、当日の実際の時間・道のりで精算してください'],
      round ? ['🔁', '待つ場合の確定料金は、帰りの時刻まで待った金額でお返事ください'] : null
    ]) +
    mailDetail_('くわしい内容', rideText_(r) + retAsk_(r) + estText_(r)) +
    mailFine_([
      'お返事の内容は' + CONFIG.QUOTE_VALID_HOURS + '時間（お迎えの' + cutoffText_() + '前まで）有効です。お返事のあとにほかのご予約が入ったときは、お返事のリンクを開いて「このお返事を取り下げる」を押してください。',
      pickedIds_(r).length > 1 ? 'お客さまが選んだ' + pickedIds_(r).length + '社にお声がけしています。' : '',
      'ご返信でお答えいただく場合：受けられる（' + (r['日付のみ'] ? 'お迎え時刻・' : '') + '一般道〇円・高速を使う場合〇円' + (round ? '・帰りは「待つ」か「あとで迎え」か' : '') + '）か、難しい、でお願いします。',
      'ペットの様子などのご質問は、決まったあとにお客さまへ直接どうぞ。ご都合が合わない場合、お返事は不要です。'
    ]));
}

// お客さまへ：お返事が届きました
function quoteHtml_(r, pt, at, fare, fareHw, retWay, msg, mine, word, many) {
  var ask = isAsk_(r), f = feeFlags_(pt);
  return mailPage_(
    mailHead_(ask ? 'まだ予約は確定していません' : 'まだ決まっていません', esc_(pt.name) + 'から<br>' + (ask ? 'お返事' : esc_(word)) + 'が届きました') +
    mailCard_([
      ['🕙', 'お迎え', fmt_(at)],
      ['💴', '確定料金（税込）', yen_(fare) + (num_(fareHw) ? '' : '（高速道路は使いません）'), num_(fareHw) ? '一般道で行く場合。高速道路を使うと ' + yen_(fareHw) + '（高速代込み）' : ''],
      ['🔁', '帰り', retWay],
      ['💳', 'お支払い', payForCustomer_(pt)],
      ['💬', pt.name + 'から', msg]
    ]) +
    mailButton_(ask ? 'この内容で予約する' : 'この会社に決める', chooseUrl_(r['受付番号'], pt.id), fmt_(new Date(quoteUntil_(mine))) + 'まで') +
    mailNotes_([
      ['⏱', changeNote_(pt) + 'くわしくは会社にご確認ください。'],
      isRound_(r) && !f.noWait ? ['🔁', '待っていてもらうときの待ち時間の料金は、当日の実際の待ち時間で精算します。'] : null,
      ['✕', '予約したあとのキャンセル：' + cancelRuleText_(pt)]
    ]) +
    mailFine_([
      '期限を過ぎると会社の空き状況が変わるため、この内容では予約できません。',
      !ask || many ? 'ほかの会社の' + word + 'も、届きしだいお送りします。くらべてから決めてかまいません。' : '',
      (ask ? '予約しない場合は、何もしなくて大丈夫です。' : 'どの会社にも決めない場合は、何もしなくて大丈夫です。'),
      ['問い合わせを取り消す', cancelUrl_(r['受付番号'])],
      '受付番号 ' + r['受付番号']
    ]));
}

// お客さまへ：ご予約が確定しました
function confirmHtml_(r, pt, at, fare, fareHw, retWay, msg, cancelUrl) {
  var tel = String(pt.tel || '').replace(/[^\d+]/g, ''), f = feeFlags_(pt);
  return mailPage_(
    mailHead_('✓ 確定', 'ご予約が<br>確定しました', MAIL_C.green) +
    mailCard_([
      ['🚕', 'ペットタクシー', pt.name],
      ['🕙', 'お迎え', fmt_(at)],
      ['💴', '料金（確定・税込）', yen_(fare) + (num_(fareHw) ? '' : '（高速道路は使いません）'), num_(fareHw) ? '一般道で行く場合。高速道路を使うと ' + yen_(fareHw) + '（高速代込み）' : ''],
      ['🔁', '帰り', retWay ? retWay + '（料金が安くなるほう）' : ''],
      ['💳', 'お支払い', payForCustomer_(pt)],
      ['💬', pt.name + 'から', msg]
    ]) +
    mailSteps_([pt.name + 'から\n連絡が来ます', '当日\nお迎え', 'お支払いは\n会社へ直接']) +
    mailContactButtons_(tel, pt.tel, pt.email) +
    mailNotes_([
      ['⏰', '連絡がない・遅れているときは、まず' + pt.name + 'へ。つながらなければ、このメールに返信してください'],
      ['⏱', changeNote_(pt)],
      isRound_(r) && !f.noWait ? ['🔁', '待ち時間の料金は、当日の実際の待ち時間で精算します'] : null,
      ['🧾', '領収書は' + pt.name + 'にお申し出ください。ペットの様子などのご質問も、会社と直接どうぞ']
    ]) +
    mailFine_([
      cancelAfterText_(pt) + 'お迎えの3時間前を過ぎてから取り消すときは、押す前に「' + pt.name + '」へ直接ご連絡ください。',
      ['予約を取り消す', cancelUrl],
      '送迎のご契約は、お客さまと「' + pt.name + '」との間で結ばれます（当サイトは送迎を行わず、契約の当事者ではありません）。',
      '受付番号 ' + r['受付番号']
    ]));
}

// 会社へ：ご依頼が決まりました（お客さまの連絡先）
function decidedHtml_(r, pt) {
  var tel = String(r['電話番号'] || '').replace(/^'/, '').replace(/[^\d+]/g, '');
  return mailPage_(
    mailHead_('✓ 決定', 'ご依頼が<br>決まりました', MAIL_C.green) +
    mailCard_([
      ['👤', 'お客さま', r['お名前'] + ' さま', 'ご希望の連絡方法：' + r['連絡方法']],
      ['📞', '電話・メール', String(r['電話番号'] || '').replace(/^'/, '') + '\n' + r['メール']],
      ['🕙', 'お迎え', fmt_(r['お迎え予定']), r['お迎えの場所'] + ' → ' + r['行き先']],
      ['💴', 'お伝えした確定料金', fareText_(r['料金の目安'], r['高速利用時の料金'])]
    ]) +
    mailContactButtons_(tel, String(r['電話番号'] || '').replace(/^'/, ''), r['メール']) +
    mailNotes_([
      ['📣', 'お客さまへ直接ご連絡をお願いします'],
      ['⏱', '当日の道路事情' + (isRound_(r) ? 'や待ち時間' : '') + 'で料金表どおりに変わる分は、当日の実際の時間・道のりで精算してください'],
      ['🔒', 'ご連絡先は、この送迎のためだけにお使いください']
    ]) +
    mailDetail_('くわしい内容', rideText_(r) + '\n■ お支払い：' + payForPartner_(pt)) +
    mailFine_([
      'やむを得ずお受けできなくなったときは、こちらから取り消してください（お客さまにお知らせし、このご予約は取り消しになります）。',
      ['このご予約を取り消す', partnerCancelUrl_(r['受付番号'], pt.id)],
      '当サイトへのご連絡（お客さまとの間で困ったこと、条件の変更など）は、このメールに返信してください。',
      '受付番号 ' + r['受付番号']
    ]));
}

function footer_() {
  return '\n\n――――――――――\n' + CONFIG.SERVICE_NAME + '\n' + CONFIG.SITE_URL + '\nこのメールに返信すると運営に届きます。';
}

// テストの依頼か（会社には送らず、運営者のメールに送る）
function isTest_(r) {
  if (CONFIG.TEST_MODE) return true;
  var ids = pickedIds_(r); // 受け付けを始めた会社だけに宛てた依頼は、B1 が「止める」でも会社に送る（Nori 2026-11-08「aiaiはOPENにしていい」）
  if (!liveSending_() && !(ids.length && ids.every(isOpen_))) return true;
  if (/^\s*テスト/.test(String(r['お名前'] || ''))) return true;
  var m = String(r['メール'] || '').trim().toLowerCase();
  var me = ''; try { me = Session.getEffectiveUser().getEmail(); } catch (err) {}
  return [adminEmail_(), me].some(function (a) { return a && m === String(a).toLowerCase(); }); // 運営のアドレス（通知先・スクリプトの持ち主）からの依頼もテスト
}

// 「設定」シートの B1 が「送る」のときだけ、本物の会社に送る（シートが無い・空欄・「止める」ならテスト扱い）
function liveSending_() {
  try {
    var sh = sheet_('設定');
    return !!sh && String(sh.getRange(1, 2).getValue()).trim() === '送る';
  } catch (err) { return false; }
}

function adminEmail_() {
  return CONFIG.ADMIN_EMAIL || Session.getEffectiveUser().getEmail();
}

/* ───────── 文面 ───────── */

// ケージの希望を、会社が読んでわかる言葉にする
function cageText_(v) {
  var map = { '持ち込む': 'お客さまがケージを持ってきます', '持っている': 'お客さまがケージを持ってきます', 'なし': 'ケージなしで乗せたい',
    '借りたい': '貴社のケージを借りたい（お客さまは持っていません）', 'どれでも': 'ケージはあり・なしどちらでも大丈夫（貴社のやり方に合わせます）', '持っていない': '貴社のケージを借りたい（お客さまは持っていません）' };
  return String(v || '').split('・').map(function (x) { x = x.trim(); return map[x] || x; }).filter(String).join('／');
}

// 1匹のときの予防接種と介護のくわしいこと（ペットJSON から。2匹以上はペット詳細の行に入っている）
function petExtraText_(r) {
  var p;
  try { p = JSON.parse(r['ペットJSON'] || '[]')[0]; } catch (e) { p = null; }
  if (!p) return '';
  var vac = [p.vaccine === '済' ? '混合ワクチン' : '', p.rabies === '済' ? '狂犬病の予防注射' : ''].filter(String);
  var care = (p.care_need || []).concat(p.care_note ? [p.care_note] : []);
  return [vac.length ? '■ 予防接種：' + vac.join('・') + ' 済み' : '',
          care.length ? '■ 介護のようす：' + care.join('／') : ''].filter(String).join('\n');
}

function rideText_(r) {
  var many = Number(r['ペット数']) >= 2 && r['ペット詳細'];
  var pet = many ? r['ペット数'] + '匹\n' + String(r['ペット詳細']).split('\n').map(function (l) { return '　' + l; }).join('\n')
    : [r['種類'], r['犬種・猫種'], r['体重kg'] ? r['体重kg'] + 'kg' : '', r['年齢'] ? r['年齢'] + '歳' : '', r['性別']].filter(String).join(' ');
  return [
    '■ 希望日時：' + whenText_(r) + '（' + r['片道・往復'] + '）',
    r['区間'] ? '■ 区間：' + r['区間'] + (r['ペアの受付番号'] ? '。' + (/^行き/.test(r['区間']) ? '帰り' : '行き') + 'は別のご依頼です（受付番号 ' + r['ペアの受付番号'] + '）' : '') : '',
    '■ お迎え：' + PREF_FULL[r['都府県']] + ' ' + r['お迎えの場所'],
    r['経由地'] ? '■ 経由地：' + r['経由地'] : '',
    '■ 行き先：' + r['行き先'],
    '■ ペット：' + pet,
    '■ ケージ：' + cageText_(r['キャリー']),
    many ? '■ 同乗：' + r['同乗人数'] : '■ 介助：' + r['介助'] + '　同乗：' + r['同乗人数'],
    many ? '' : petExtraText_(r),
    r['荷物'] ? '■ 荷物：' + r['荷物'] : '',
    r['帰りの日時'] || r['帰りのお迎え'] ? '■ 帰り：' + (r['帰りの日時'] instanceof Date ? fmt_(r['帰りの日時']) + ' ' : '') +
      (r['帰りのお迎え'] || r['行き先']) + ' → ' + (r['帰りの行き先'] || r['お迎えの場所']) : '',
    r['帰りのやり方'] ? '■ 帰りのやり方：' + r['帰りのやり方'] : '',
    r['待ち時間（分）'] ? '■ 待ち時間の目安：' + (/^\d+$/.test(String(r['待ち時間（分）'])) ? r['待ち時間（分）'] + '分' : r['待ち時間（分）']) : '',
    r['メモ'] ? '■ メモ：' + r['メモ'] : ''
  ].filter(String).join('\n');
}

function customerForPartner_(r) {
  return '受付番号：' + r['受付番号'] + '\n■ お名前：' + r['お名前'] + ' 様\n■ 電話：' + String(r['電話番号']).replace(/^'/, '') + '\n■ メール：' + r['メール'] +
    '\n■ ご希望の連絡方法：' + r['連絡方法'] + '\n■ お迎え予定：' + fmt_(r['お迎え予定']) + '\n■ お伝えした確定料金：' + fareText_(r['料金の目安'], r['高速利用時の料金']) + '\n■ お支払い：' + payForPartner_(partnerById_(r['決定した提携先ID'])) + '\n\n' + rideText_(r) +
    '\n\n※ご連絡先は、この送迎のためだけにお使いください。';
}

/* ───────── シート操作 ───────── */

function sheet_(name) { return SpreadsheetApp.getActive().getSheetByName(name); }

function findReq_(id) {
  var sh = sheet_(SHEET_REQ);
  var vals = sh.getDataRange().getValues();
  for (var i = vals.length - 1; i >= 1; i--) {
    if (String(vals[i][0]) === String(id)) return { rowIndex: i + 1, data: toObj_(vals[0], vals[i]) };
  }
  return null;
}

function setReq_(rowIndex, obj) {
  var sh = sheet_(SHEET_REQ);
  var h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  Object.keys(obj).forEach(function (k) {
    var c = h.indexOf(k);
    if (c >= 0) sh.getRange(rowIndex, c + 1).setValue(obj[k]);
  });
}

function toObj_(h, v) {
  var o = {};
  h.forEach(function (k, i) { o[k] = v[i]; });
  return o;
}

function bumpCount_(pt) {
  var c = sheet_(SHEET_PARTNER).getRange(pt.row, partnerCol_('引き受け件数'));
  c.setValue((Number(c.getValue()) || 0) + 1);
}

function partnerCol_(name) {
  var sh = sheet_(SHEET_PARTNER);
  return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].indexOf(name) + 1;
}

function newId_(sh) {
  var used = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(function (v) { return String(v[0]); }) : [];
  var day = Utilities.formatDate(new Date(), TZ, 'MMdd');
  for (var i = 0; i < 50; i++) {
    var id = day + '-' + ('000' + Math.floor(Math.random() * 10000)).slice(-4);
    if (used.indexOf(id) < 0) return id;
  }
  throw new Error('受付番号を作れませんでした');
}

function log_(text) {
  var sh = sheet_(SHEET_LOG);
  if (sh) sh.appendRow([new Date(), text]);
}

/* ───────── 小物 ───────── */

function webUrl_() { return CONFIG.WEB_APP_URL || ScriptApp.getService().getUrl(); }

// メールに載せるリンクの行き先（LPの /go/ があればそちら）
function linkBase_() { return CONFIG.PAGE_URL || webUrl_(); }

function acceptUrl_(id, pid) { return linkBase_() + '?a=accept&id=' + encodeURIComponent(id) + '&p=' + encodeURIComponent(pid) + '&k=' + sign_(id + ':' + pid); }

function adminUrl_(id) { return linkBase_() + '?a=admin&id=' + encodeURIComponent(id) + '&k=' + sign_(id + ':admin'); }

function cancelUrl_(id) { return linkBase_() + '?a=cancel&id=' + encodeURIComponent(id) + '&k=' + sign_(id + ':cancel'); }

function sign_(s) {
  var secret = PropertiesService.getScriptProperties().getProperty('SECRET');
  var sig = Utilities.computeHmacSha256Signature(s, secret);
  return Utilities.base64EncodeWebSafe(sig).replace(/=+$/, '').slice(0, 22);
}

function makeCode_() { return 'PT' + ('0000' + Math.floor(Math.random() * 100000)).slice(-5); }

// "2026-10-28T14:00" / "2026-10-28 14:00" → 日本時間の Date
function parseJst_(s) {
  var m = String(s || '').match(/(\d{4})-(\d{1,2})-(\d{1,2})[T ](\d{1,2}):(\d{2})/);
  if (!m) return null;
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 9, +m[5]));
}

// 希望日の表示。日付だけの依頼は「10月28日(水) 時間はご相談」
function whenText_(r) {
  var d = new Date(r['希望日時']);
  if (!r['日付のみ']) return fmt_(d);
  return fmt_(d).replace(/ \d{1,2}:\d{2}$/, '') + ' 時間はご相談';
}

// 引き受け・決定の入力欄の初期値（日付だけの依頼はその日の10:00）
function defaultAt_(r) {
  var d = new Date(r['希望日時']);
  return r['日付のみ'] ? Utilities.formatDate(d, TZ, 'yyyy-MM-dd') + 'T10:00' : Utilities.formatDate(d, TZ, "yyyy-MM-dd'T'HH:mm");
}

// 会社が返事で入れるもの。日時はお客さまが決めたもので変えられない（日付だけの依頼だけ時刻を入れる。Nori 2026-11-09）
function inputWord_(r) { return r['日付のみ'] ? 'お迎え時刻と確定料金' : '確定料金'; }

// 返事のお迎え時刻。時刻つきの依頼は希望日時に固定（画面の値は使わない）。日付だけの依頼はその日の入力された時刻
function replyAt_(r, q) {
  if (!r['日付のみ']) return new Date(r['希望日時']);
  var m = String(q.t || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  return parseJst_(Utilities.formatDate(new Date(r['希望日時']), TZ, 'yyyy-MM-dd') + 'T' + ('0' + m[1]).slice(-2) + ':' + m[2]);
}

// 予約シートの見出しに足りない列があれば右端に足す（あとから増えた列のため）
function ensureReqHeaders_(sh) {
  var head = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].filter(String);
  var add = REQ_HEADERS.filter(function (h) { return head.indexOf(h) < 0; });
  if (add.length) {
    sh.getRange(1, head.length + 1, 1, add.length).setValues([add]);
    head = head.concat(add);
  }
  return head;
}

function fmt_(d) {
  if (!(d instanceof Date)) d = new Date(d);
  if (isNaN(d.getTime())) return '';
  var w = '日月火水木金土'.charAt(new Date(d.getTime() + 9 * 3600000).getUTCDay());
  return Utilities.formatDate(d, TZ, 'M月d日') + '(' + w + ') ' + Utilities.formatDate(d, TZ, 'H:mm');
}

function yen_(n) { return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '円'; }

function shortPref_(s) { return String(s || '').trim().replace(/[都府県]$/, ''); }

function clip_(s, n) { return String(s == null ? '' : s).slice(0, n || 200); }

function toHalf_(s) { return String(s || '').replace(/[０-９Ａ-Ｚａ-ｚ－]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/[ー−‐]/g, '-'); }

function esc_(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

function nl2br_(s) { return String(s).replace(/\n/g, '<br>'); }

function hidden_(n, v) { return '<input type="hidden" name="' + esc_(n) + '" value="' + esc_(v) + '">'; }

// シートの数字を読む（日付として読まれてしまったものは使わない）
function num_(v) { return v instanceof Date ? 0 : Number(v) || 0; }

// 確定料金の書き方（高速を使う場合の料金があれば並べる）
function fareText_(fare, hw) {
  hw = num_(hw);
  return hw ? '一般道で行く場合 ' + yen_(fare) + '／高速道路を使う場合 ' + yen_(hw) + '（高速代込み）' : yen_(fare) + '（高速道路は使いません）';
}

function yenNum_(v) { return Number(String(v || '').replace(/[^\d]/g, '')) || ''; }

// お支払い（提携先シートの「支払い方法」「支払いのタイミング」。空欄なら現地でその会社のやり方で）
function payForCustomer_(pt) {
  var m = pt && pt.payMethod, w = pt && pt.payWhen;
  if (!m && !w) return 'ペットタクシーへ現地で直接（方法はペットタクシーからご案内します）';
  return 'ペットタクシーへ現地で直接、' + (m || '方法はペットタクシーからご案内') + (w ? '（' + w + 'にお支払い）' : '');
}

function payForPartner_(pt) {
  var m = pt && pt.payMethod, w = pt && pt.payWhen;
  if (!m && !w) return 'お客さまから貴社へ現地で直接（方法・タイミングは貴社のやり方でご案内ください）';
  return 'お客さまから貴社へ現地で直接、' + (m || '貴社のやり方で') + (w ? '・' + w : '') + '（貴社の設定としてお客さまにもお伝えしています）';
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

var PAGE_BRAND = ''; // 施設の返事・申込みのページは「ペットのくらし窓口」（タクシー以外の分野のサイト名）
function page_(title, inner) {
  var css = 'body{font-family:-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;background:#fff8f2;color:#1c1a18;margin:0;padding:24px 16px;line-height:1.7}' +
    '.card{max-width:560px;margin:0 auto;background:#fff;border-radius:20px;padding:24px 20px;box-shadow:0 8px 24px rgba(0,0,0,.06)}' +
    'h1{font-size:1.25rem;margin:0 0 12px}h2{font-size:1.05rem;margin:22px 0 4px}.box{background:#fbfaf9;border:1px solid #eee5dc;border-radius:12px;padding:14px;margin:12px 0;font-size:.95rem}' +
    'label{display:block;font-weight:700;margin:14px 0 4px}input,textarea{display:block;width:100%;box-sizing:border-box;font:inherit;font-size:16px;padding:12px;border:1.5px solid #e6ded6;border-radius:12px;margin-top:4px}' +
    'textarea{min-height:80px}button{display:block;width:100%;margin-top:20px;background:#ff6a1a;color:#fff;border:0;border-radius:999px;padding:16px;font:inherit;font-weight:800;font-size:1.05rem}' +
    'button.gray{background:#5b5650}a.line{display:block;text-align:center;background:#06c755;color:#fff;text-decoration:none;border-radius:999px;padding:12px;font-weight:800;margin:8px 0}' +
    '.pt{border-top:1px solid #eee5dc;padding:12px 0}select{display:block;width:100%;font:inherit;font-size:16px;padding:12px;border:1.5px solid #e6ded6;border-radius:12px;margin-top:4px;background:#fff}' +
    'button.gray{background:#5b5650}.note{font-size:.85rem;color:#5b5650}.sec{font-size:1rem;margin:20px 0 6px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}.sec .tag{font-size:.75rem;font-weight:600;color:#5b5650;background:#ece8e3;border-radius:999px;padding:2px 10px}.fixed{background:#f1efec;border-radius:12px;padding:14px;margin:6px 0 8px;font-size:.92rem;color:#3d3833}.fixed .when{font-size:1.15rem;font-weight:800;color:#2b2622;margin-bottom:8px}.brand{text-align:center;color:#e2560a;font-weight:800;margin-bottom:12px}';
  if (JSON_PAGE) {
    return ContentService.createTextOutput(JSON.stringify({ ok: true, title: title, html: inner }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var html = '<!doctype html><html><head><meta charset="utf-8"><base target="_top"><style>' + css + '</style></head><body><div class="brand">' + esc_(PAGE_BRAND || CONFIG.SERVICE_NAME) +
    '</div><div class="card"><h1>' + esc_(title) + '</h1>' + inner + '</div></body></html>';
  return HtmlService.createHtmlOutput(html).setTitle(title + '｜' + (PAGE_BRAND || CONFIG.SERVICE_NAME))
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ───────── 提携の確認ページ（a=pconf。Nori 2026-11-14「事業者のサイトの内容を入れた状態のフォームを送る」） ───────── */
// お誘いのメールの見本のリンクと同じ合言葉（demoToken_）で開く。公式サイトから読み取った内容を先に入れておき、
// 会社にはまちがいを直して、サイトになかったところだけ入れてもらう。最後に、その内容で計算した料金の例が合っているかを聞く。
// 答えは「提携の確認」タブに残し、運営者にメールで知らせる（提携先シートは書き換えない。受付を始めるのは運営者が確かめてから）。
// tag：site＝公式サイトに書いてあった／chk＝サイトから読んだが当てはめ方に自信がない／need＝サイトになかった
var SHEET_PCONF = '提携の確認';
var PCONF_HEADERS = ['受け付けた日時', '会社のID', '会社名', 'ご担当のお名前', '答え', '計算例の答え', '答えJSON'];
var PCONF = {
  'D5598693': { name: 'ふわふわペットタクシー【横浜】', site: 'https://pet-yokohama.com/', read: '2026年11月14日', sections: [
    { h: '1. どこへ行けるか', items: [
      { k: 'origin', l: 'お迎えの起点', tag: 'site', type: 'text', v: '相鉄線 緑園都市駅（車両基地）' },
      { k: 'radius', l: 'お迎えに行ける範囲', tag: 'site', type: 'radio', o: ['上限なし', '上限がある（下に書いてください）'], v: '上限なし', note: '公式サイト「関東近県から全国へ。またはその逆」', more: '上限があるときは何kmまでか' },
      { k: 'ng_area', l: '行けない地域', tag: 'site', type: 'check', o: ['沖縄県', '離島'], v: ['沖縄県', '離島'], more: 'ほかにもあれば' },
      { k: 'ng_short', l: '受けない依頼', tag: 'site', type: 'check', o: ['乗る距離が、お迎えに向かう距離より短い依頼'], v: ['乗る距離が、お迎えに向かう距離より短い依頼'] },
      { k: 'kanto', l: '関東を通らない依頼（例：大阪→福岡）', tag: 'chk', type: 'radio', o: ['受ける', '受けない（お迎えか行き先が関東近県のときだけ）'] }
    ]},
    { h: '2. いつ行けるか', items: [
      { k: 'hours', l: '送迎できる曜日・時間帯', tag: 'need', type: 'text', ph: '例：毎日 24時間／毎日 7時〜22時', note: '深夜早朝料金（22時〜8時）の記載はありました' },
      { k: 'same', l: '当日の依頼', tag: 'need', type: 'radio', o: ['受けない（前日まで）', '空いていれば受ける'], more: '当日を受けるときは、お迎えの何時間前までか' }
    ]},
    { h: '3. 何を乗せられるか', items: [
      { k: 'animals', l: '乗せられる動物', tag: 'site', type: 'text', v: '犬（大型犬も）・猫・鳥・うさぎ・小動物' },
      { k: 'riders', l: '一緒に乗れる飼い主さん', tag: 'site', type: 'text', v: '3名まで（追加料金なし）' },
      { k: 'cage', l: 'ケージ', tag: 'site', type: 'text', v: '弊社のケージ（85×52cm、高さ60cm）か、お客さまのキャリー。支障がなければケージなしで飼い主さんの隣に座れる' },
      { k: 'big1', l: '大型犬（30kg以上）1頭のとき、一緒に乗れる大人', tag: 'need', type: 'text', ph: '例：3人' },
      { k: 'big2', l: '大型犬2頭のとき、一緒に乗れる大人', tag: 'need', type: 'text', ph: '例：乗せられない' },
      { k: 'maxkg', l: '乗せられる体重の上限', tag: 'need', type: 'text', ph: '例：50kgまで' },
      { k: 'care', l: '介護', tag: 'site', type: 'text', v: '介護資格のドライバーが付き添い（身体介護は除く）。酸素吸入器など医療用100V電源あり' },
      { k: 'petonly', l: 'ペットだけの送迎（飼い主さんが乗らない）', tag: 'need', type: 'radio', o: ['できる', 'できない'] },
      { k: 'vaccine', l: 'ワクチン', tag: 'need', type: 'radio', o: ['接種していなくても乗せられる', '接種していれば証明はいらない', '証明が必要'] },
      { k: 'via', l: '途中で寄る', tag: 'need', type: 'radio', o: ['できる', 'できない'] },
      { k: 'luggage', l: '大きな荷物', tag: 'need', type: 'radio', o: ['載せられる', '少しなら載せられる', '載せられない'] }
    ]},
    { h: '4. 料金', items: [
      { k: 'ride', l: '移動ケア料金（乗る距離）', tag: 'chk', type: 'text', v: '5kmまで3,100円、6〜100kmは1kmごとに200円、101〜200kmは130円、201km〜は110円', note: 'サイトの料金例（50km 12,100円・100km 22,100円・200km 35,100円・500km 68,100円）から逆算しました' },
      { k: 'pick', l: 'お迎え対応費', tag: 'site', type: 'text', v: '起点からお迎えの場所まで8km以上なら、距離のぜんぶ×100円（8km→800円）' },
      { k: 'pick2', l: '往復のときのお迎え対応費', tag: 'need', type: 'radio', o: ['行きの1回だけ', '行きと帰りで2回'] },
      { k: 'back', l: '送ったあと戻る分の料金', tag: 'chk', type: 'radio', o: ['かからない', 'かかる（下に書いてください）'], v: 'かからない', note: '料金の一覧になかったので、かからないとしています', more: 'かかるときの金額' },
      { k: 'wait', l: '帰宅待機ケア', tag: 'site', type: 'text', v: '20分まで無料、その先は10分ごとに250円' },
      { k: 'night', l: '深夜早朝料金（22時〜翌8時、実走料金の3割増し）のかかり方', tag: 'chk', type: 'radio', o: ['乗る時刻がその時間帯のとき', 'その時間帯に走った分だけ', '少しでもかかれば、ぜんぶ'], note: '長い距離で夜にかかるときの数え方を選んでください' },
      { k: 'toll', l: '高速料金（実費）をいただく区間', tag: 'chk', type: 'check', o: ['乗せている区間', 'お迎えに向かう分', '戻る分'], v: ['乗せている区間'] },
      { k: 'other', l: 'そのほかの料金', tag: 'site', type: 'text', v: '北海道特別料金 10,000円＋フェリー代（実費）、立替手数料 立て替え額の4%、駐車場料金（実費）、頭数・同乗の追加料金なし、消費税なし' },
      { k: 'ferry', l: '北海道へのフェリー代の目安（車1台・同乗の方）', tag: 'need', type: 'text', ph: '例：片道 約〇〇円' },
      { k: 'cancel', l: 'キャンセル料・お支払い', tag: 'site', type: 'text', v: '前々日・前日25%、当日の出発前50%、それ以降100%。現金・クレジットカード・電子マネー・QR。フェリーを使う長距離は事前に全額' }
    ]},
    { h: '5. 車と許可', items: [
      { k: 'car', l: 'このサイトのご依頼で使う車', tag: 'chk', type: 'radio', o: ['軽自動車（黒ナンバー）', 'ミニバン（運転手付きレンタカー）', 'どちらも'], note: 'サイトに「軽貨物（黒ナンバー）」と「ミニバンは運転手付きレンタカー（別料金、迎車・実走は10%増し）」の両方がありました' },
      { k: 'animal_no', l: '動物取扱業の登録番号', tag: 'need', type: 'text' },
      { k: 'insurance', l: '保険', tag: 'site', type: 'text', v: '貨物保険に加入', more: '事業用の自動車保険などほかにもあれば' }
    ]}
  ], examples: [
    { l: '横浜市泉区（起点から5km）→ 10km先の動物病院、昼', yen: '4,100円', d: '移動ケア 4,100円＋お迎え 0円' },
    { l: '起点から20kmの場所 → 30km先、昼', yen: '10,100円', d: '移動ケア 8,100円＋お迎え 2,000円' },
    { l: '起点から10kmの場所 → 20km先、23時', yen: '8,930円', d: '移動ケア 6,100円×1.3＋お迎え 1,000円' },
    { l: '大阪市（起点から450km）→ 横浜市 450km、昼', yen: '107,600円＋高速料金', d: '移動ケア 62,600円＋お迎え 45,000円' },
    { l: '大阪市内 10km（お迎え450km）', yen: 'ご依頼をお送りしません', d: '乗る距離がお迎えより短いため' }
  ]}
};
// 確認ページの中身。PCONF に手で書いた会社はそれを使い、ほかの会社は公式サイトから集めた情報（DISPLAY_COMPANIES）から作る（Nori 2026-11-14「全社に」）。
// 公式サイトの情報がない会社（新しく申し込む会社など）は、全部「入力してください」の白紙で出す
function pconfOf_(id) {
  if (publicPaused_(id)) return null;
  if (PCONF[id]) return PCONF[id];
  var c = DISPLAY_COMPANIES.filter(function(x) { return x.id === id; })[0];
  if (c) return id === 'D01478c8' ? pconfIrPublic_(c) : pconfAuto_(c);
  var pt = id && partnerById_(id);
  return pt ? pconfAuto_({ id: id, name: pt.name }) : null;
}
// アイアールサービスの公開資料のみ。候補表示・料金計算・受付可否とは別の確認欄。
function pconfIrPublic_(company) {
  var schema = pconfAuto_({ name: company.name, url: 'https://www.i-and-r.com/pettaxi.html', pref: '大阪府' });
  // 車両 https://www.i-and-r.com/car.html ／ 利用規約 https://www.i-and-r.com/gaiyou.html
  const item=k=>schema.sections.flatMap(s=>s.items).find(x=>x.k===k);
  const p=(k,v,note)=>{ const it=pconfSite_(item(k),v,'site'); if(note) it.note=note; return it; };
  const u=(k,note)=>Object.assign(item(k),{tag:'need',v:undefined,note});
  const c=(k,note)=>Object.assign(item(k),{tag:'chk',v:undefined,note});
  const rows=[[10,3000,5400],[15,3950,7100],[20,4900,8800],[25,5850,10500],[30,6800,12200]];
  const fmt=n=>n.toLocaleString('ja-JP');
  p('origin','大阪市北区','公式サイトの事業所所在地。実際の迎車距離の計算起点が異なる場合は訂正してください。');
  u('radius','公式サイトの大阪府内対応先には大阪市・堺・東大阪・高槻・豊中などと関西空港・伊丹空港を記載。地域欄の列挙は距離上限として扱っていません。');
  c('dest','近畿・関東・中部・中国・四国・九州などの掲載あり。遠方地域をお迎えと行き先のどちらに使えるか確認。');
  u('hours','電話受付は年中無休8:00〜22:00。利用規約の会社概要には営業時間8:00〜20:00・24時間活動とあり、送迎できる時間は未確認。');
  p('animals',['犬','猫','うさぎ・小動物','鳥','爬虫類'],'公式サイト：犬（大型犬も可）・猫・うさぎ・ハムスター・鳥・爬虫類・熱帯魚');
  u('riders','飼い主の付き添い同乗可。上限は公式サイトに記載なし。');
  u('big_adults','大型犬と座席で同乗可。30kg以上1頭に大人が何人まで乗れるかは未確認。');
  p('cage','なくても乗せられる','ケージが必要なときはお客さまが用意。動物ごとの容器・安全条件があれば追記してください。');
  c('via','走行途中に散歩できるとの記載。別の立ち寄り・経由の可否は未確認。');
  p('luggage','載せられる','積載可能な範囲。ペット用品・スーツケース・ゴルフバッグの掲載あり。大型犬と大きな荷物を同時に載せられる条件は未確認。');
  p('tax','税込（消費税なしも含む）');
  p('ride',rows.map(r=>r[0]+'kmまで：片道'+fmt(r[1])+'円／往復'+fmt(r[2])+'円').join('、'),'公式表の掲載額のみ。1km単位と記載がありますが、表にない距離・端数処理・往復距離の数え方は決めつけません。');
  p('pick','距離で（〇kmまで無料・定額、その先1kmごと）','迎車の起点・端数の処理が表の説明と異なる場合は訂正してください。');
  item('pick').mv='10kmまで無料、その先は1kmごとに100円';
  p('wait','30分まで無料。31〜45分300円、46〜60分600円、61〜75分900円、76〜90分1,200円、91〜105分1,500円、106〜120分1,800円。以後15分ごとに300円加算。');
  c('night','22:00〜翌7:00は深夜・早朝割増。割増額は公式サイトに記載なし。');
  c('night_how','乗る時刻・割増時間内の走行分・時間帯にかかる全体のどれかと、加算する対象を確認。');
  c('long','100km以上の長距離割引は相談。通常計算と見積もりの境目、30km超の式は未確認。');
  c('other','頭数追加料金なし。駐車料金などの実費、利用者都合の経路変更・待機延長は別途。その他は該当時だけ補足してください。');
  p('cancel','当日だけかかる'+PCONF_D,'前日までは無料。搬送途中の取消扱いは公開規約に明記なし。');
  item('cancel').mv='当日は料金の半額';
  p('pay',['現金'],'現金払い（カード・後日請求不可）。');
  p('plate','黒ナンバー（貨物軽自動車の届出）','公式サイトに事業の届出を記載。今回のご依頼で使う車に当てはまらなければ訂正してください。');
  p('insurance',['貨物保険'],'貨物賠償責任保険の掲載あり。運ぶ動物が対象となる条件・範囲は未確認。');
  c('car','後部はフラットまたは座席に変更可能。車種・台数の明記は確認できません。');
  schema.read = '2026年11月24日';
  return schema;
}
function pconfHours_(h) {
  if (!h) return '';
  if (h === '0-24') return '毎日 24時間';
  var m = String(h).match(/^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/);
  var t = function(x) { x = Number(x); return Math.floor(x) + ':' + (x % 1 ? '30' : '00'); };
  return m ? '毎日 ' + t(m[1]) + '〜' + t(m[2]) : String(h);
}
function pconfAnimals_(c) {
  var a = c.animals || {};
  if (a.only) return '犬・猫だけ';
  if (a.all) return '犬・猫・小動物・鳥など（公式サイトに「動物はなんでも」の記載）';
  var ok = (a.ok || []).map(function(k) { return ANIMAL_LABEL[k]; }).filter(String);
  return ok.length ? '犬・猫・' + ok.join('・') : '';
}
// 公式サイトの料金表（fare）を、会社が読んで確かめられる文にする
function pconfRide_(F) {
  if (!F) return '';
  if (F.base && F.tiers) return yen_(F.base[0]) + 'で' + F.base[1] + 'kmまで' + F.tiers.map(function(t) {
    return '、' + t[0] + (t[1] == null ? 'km〜' : '〜' + t[1] + 'km') + 'は' + (t[3] ? t[3] + 'km' : '1km') + 'ごとに' + yen_(t[2]); }).join('');
  if (F.kind === 'time') return '時間で決まる料金（公式サイトの料金表のとおり）';
  if (F.kind === 'table') return '距離ごとの料金表（公式サイトのとおり）';
  if (F.kind === 'zone' || F.kind === 'zones') return 'エリア・区間ごとの定額（公式サイトのとおり）';
  return '';
}
function pconfPickType_(q) {
  if (!q) return '';
  if (q.whole) return '〇km以上なら、距離のぜんぶ×単価';
  if (q.per != null) return '距離で（〇kmまで無料・定額、その先1kmごと）';
  if (q.yen === 0) return 'かからない';
  if (q.yen != null || q.places || q.table || q.bands || q.tiers || q.base) return 'そのほか（下に書いてください）';
  return '';
}
function pconfPickText_(q) {
  if (!q) return '';
  if (q.base && q.tiers) return pconfRide_(q);   // 距離の段階つき（おさんぽ：20kmまで1,800円、その先は乗車の料金表）
  if (q.whole) return q.km + 'km以上なら、距離のぜんぶ×' + yen_(q.per);
  if (q.per != null) return (q.freeWithin ? q.freeWithin + 'kmまで無料、' : q.km ? q.km + 'kmまで' + yen_(q.yen || 0) + '、' : '') + 'その先1kmごとに' + yen_(q.per) + (q.cap != null ? '（上限' + yen_(q.cap) + '）' : '');
  if (q.yen != null && q.yen > 0) return '定額 ' + yen_(q.yen);
  return '';
}
function pconfNightText_(N) {
  if (!N) return '';
  var span = N.from + '時〜' + N.to + '時';
  if (N.rate) return span + 'は' + Math.round(N.rate * 100) + '%増し';
  if (N.flat) return span + 'は' + yen_(N.flat) + 'を足す';
  if (N.bands) return '時間帯で ' + N.bands.map(function(b) { return b[0] + '〜' + b[1] + '時 ' + yen_(b[2]); }).join('、');
  return span + 'は割増あり';
}
// サイトの内容を、選ぶ項目の先頭の選択肢にして先に選んでおく（自由記入をへらす。Nori 2026-11-29「定型フォームも作り直して」→ 選ぶだけで1分）
function pconfSite_(it, v, tag) {
  if (v == null || v === '' || (Array.isArray(v) && !v.length)) return it;
  if (it.type === 'radio' && it.o.indexOf(v) < 0) { v = 'サイトのとおり：' + v; it.o = [v].concat(it.o); }
  it.v = v; it.tag = tag || 'site';
  return it;
}
var PCONF_D = '（下に書いてください）';
function pconfAuto_(c) {
  var F = c.fare || null, D = PCONF_D;
  var lim = (c.limits || []).join('・'), pts = (c.points || []).join('・');
  var riders = (lim.match(/同乗は(\d+)人まで/) || [])[1];
  var big = (lim.match(/大型犬(\d+)頭まで/) || [])[1];
  var pickT = F && F.pick ? pconfPickType_(F.pick) : '', backT = F && F.back ? pconfPickType_(F.back) : '';
  var nightT = F && F.night ? pconfNightText_(F.night) : '';
  var item = function(k, l, tag, type, ex) { var o = { k: k, l: l, tag: tag, type: type }; for (var x in ex || {}) o[x] = ex[x]; return o; };
  var R = function(k, l, o, ex) { return item(k, l, 'need', 'radio', Object.assign({ o: o }, ex || {})); };
  var K = function(k, l, o, ex) { return item(k, l, 'need', 'check', Object.assign({ o: o }, ex || {})); };
  var site = pconfSite_;
  var a = c.animals || {}, an = [];
  if (a.only) an = ['犬', '猫'];
  else if (a.all) an = ['犬', '猫', 'うさぎ・小動物', '鳥', '爬虫類'];
  else if ((a.ok || []).length) an = ['犬', '猫'].concat((a.ok || []).map(function(x) { return { small: 'うさぎ・小動物', bird: '鳥', reptile: '爬虫類' }[x]; }).filter(Boolean));
  var pays = ['現金', 'カード', 'QRコード決済', '電子マネー', '振込'];
  var payV = c.pay ? pays.filter(function(p) { return String(c.pay).indexOf(p === '振込' ? '振込' : p) >= 0; }) : [];
  var hoursT = pconfHours_(c.hours), rk = Number(c.radius_km) || 0;
  var rides = riders ? (Number(riders) >= 3 ? '3人以上' : riders + '人まで') : '';
  return { name: c.name, site: c.url || '', read: '', auto: true, shop: c.shop || null, sections: [
    { h: '1. どこへ行けるか', items: [
      item('origin', 'お迎えの起点（お店・車庫のある市区町村か最寄り駅。番地は不要です）', 'need', 'text', { ph: '例：横浜市泉区（相鉄線 緑園都市駅）', note: c.pref ? '公式サイトの所在地：' + c.pref + (c.area_text ? '。対応エリア：' + c.area_text : '') : '' }),
      site(R('radius', 'お迎えに行ける範囲（起点から）', ['10kmまで', '20kmまで', '30kmまで', '50kmまで', '100kmまで', '上限なし', '地域を指定' + D], { more: '地域名（例：横浜市・川崎市・町田市）' }),
        c.anywhere ? '上限なし' : rk ? rk + 'kmまで' : ''),
      site(R('dest', '行き先の範囲', ['お迎えの都道府県の中だけ', '50kmまで', '100kmまで', '全国どこへでも', '地域を指定' + D], { more: '地域名（例：大阪府内と関西空港）' }), c.long ? '全国どこへでも' : '', 'chk'),
      site(K('ng_area', '行けない地域（あれば）', ['沖縄県', '離島', 'ほかにもある' + D], { more: '行けない都道府県' }), c.ng_prefs && c.ng_prefs.indexOf('沖縄') >= 0 ? ['沖縄県'] : []),
      site(K('ng_short', '受けない依頼（あれば）', ['乗る距離が、お迎えに向かう距離より短い依頼', 'お迎えも行き先も、お店の地域の外の依頼']),
        (c.ride_ge_pick ? ['乗る距離が、お迎えに向かう距離より短い依頼'] : []).concat(c.need_prefs ? ['お迎えも行き先も、お店の地域の外の依頼'] : []))
    ]},
    { h: '2. いつ行けるか', items: [
      site(R('hours', '送迎できる曜日・時間帯', ['毎日 24時間', '毎日 朝〜夜（8時〜20時ごろ）', '平日だけ', 'そのほか' + D], { more: '例：月〜土 9時〜18時' }), hoursT ? hoursT + ((c.closed || []).length ? '（定休日あり）' : '') : ''),
      site(R('same', '当日の依頼', ['受けない（前日まで）', '空いていれば受ける'], { more: '何時まで受け付けるか（任意）', moreOn: ['空いていれば受ける'], mv: c.cut != null ? '当日の受付は' + c.cut + '時まで' : '' }),
        c.lead_days === 0 ? '空いていれば受ける' : c.lead_days > 0 ? '受けない（前日まで）' : ''),
      R('prep', '依頼を受けてから出発できるまで', ['30分くらい', '1時間くらい', '2時間くらい', '3時間以上']),
      R('emg', '夜間の救急・緊急の搬送', ['受ける', '受けない'])
    ]},
    { h: '3. 何を乗せられるか', items: [
      site(K('animals', '乗せられる動物', ['犬', '猫', 'うさぎ・小動物', '鳥', '爬虫類']), an),
      R('maxkg', '乗せられる体重の上限（1頭）', ['10kgまで', '20kgまで', '30kgまで', '50kgまで', '上限なし', '車の大きさで決める']),
      site(R('riders', '一緒に乗れる飼い主さん', ['乗れない', '1人まで', '2人まで', '3人以上']), rides),
      site(R('bigmax', '大型犬（30kg以上）は何頭まで', ['乗せられない', '1頭まで', '2頭まで', '3頭以上']), big ? (Number(big) >= 3 ? '3頭以上' : big + '頭まで') : ''),
      R('big_adults', '大型犬がいるとき、一緒に乗れる大人', ['乗れない', '1人まで', '2人まで', '3人以上']),
      R('bigbag', '大型犬と大きな荷物（車いす・カートなど）を一緒に', ['載せられる', '載せられない', '相談して決める']),
      R('cage', 'ケージ', ['なくても乗せられる', 'お客さまのケージが必要', 'ケージの貸し出しあり'], { more: '貸し出しのケージの大きさ（任意）', moreOn: ['ケージの貸し出しあり'] }),
      /介助|介護/.test(pts) ? site(R('care', '介護が必要な子', ['受けられる', '相談して決める', '受けられない']), '受けられる', 'chk') : R('care', '介護が必要な子', ['受けられる', '相談して決める', '受けられない']),
      R('petonly', 'ペットだけの送迎（飼い主さんが乗らない）', ['できる', 'できない']),
      R('vaccine', 'ワクチン', ['接種していなくても乗せられる', '接種していれば証明はいらない', '証明が必要']),
      R('via', '途中で寄る', ['できる', 'できない']),
      R('luggage', '大きな荷物', ['載せられる', '少しなら載せられる', '載せられない'])
    ]},
    { h: '4. 料金', items: [
      site(R('tax', '料金表の金額', ['税込（消費税なしも含む）', '税別']), F && F.tax ? (/税抜|税別/.test(F.tax) && !/税込/.test(F.tax) ? '税別' : '税込（消費税なしも含む）') : ''),
      pconfRide_(F) ? site(R('ride', '乗る距離の料金', ['ちがう' + D], { more: '正しい料金' }), pconfRide_(F))
        : R('ride', '乗る距離の料金', ['料金表のページがある（URLを下に）', '下に書く' + D], { more: '料金表のURLか、料金（例：5kmまで3,000円、その先1kmごとに200円）' }),
      R('kmhow', '料金の距離の数え方（お迎え・乗車とも）', ['地図アプリの車のいちばん短い道', '地図アプリで最初に出る道（ふだん走る道）', 'まっすぐの距離（直線）', '車のメーター（実際に走った距離）', 'そのほか' + D], { more: '例：お迎えは直線、乗車はメーター' }),
      R('kmfrom', 'お迎えの距離を数えはじめる場所', ['上の「お迎えの起点」から', '起点とちがう、お店・車庫の住所から' + D, 'その日の前の送迎の場所から'], { more: 'お店・車庫の市区町村と町名' }),
      site(R('pick', 'お迎えに向かう距離の料金', ['かからない', '距離で（〇kmまで無料・定額、その先1kmごと）', '〇km以上なら、距離のぜんぶ×単価', 'そのほか' + D], {
        more: '金額（例：5kmまで無料、その先1kmごとに100円）', mv: F ? pconfPickText_(F.pick) : '', moreOn: ['距離で（〇kmまで無料・定額、その先1kmごと）', '〇km以上なら、距離のぜんぶ×単価', 'そのほか' + D] }), pickT),
      site(R('pick2', '往復のときのお迎えの料金', ['行きの1回だけ', '行きと帰りで2回', '往復は受けない']), F && F.pickOnce ? '行きの1回だけ' : F && F.pickEachLeg ? '行きと帰りで2回' : ''),
      site(R('back', '送ったあと戻る分の料金', ['かからない', '距離で（〇kmまで無料・定額、その先1kmごと）', '往復のときだけかかる', 'そのほか' + D], {
        more: '金額', mv: F ? pconfPickText_(F.back) : '', moreOn: ['距離で（〇kmまで無料・定額、その先1kmごと）', '往復のときだけかかる', 'そのほか' + D] }),
        backT === 'かからない' || (F && F.back && !backT) ? 'かからない' : backT),
      site(R('wait', '待ち時間の料金', ['かからない', '待機は受けない', '時間でかかる' + D], { more: '例：10分まで無料、その先10分ごとに200円' }),
        F && F.wait ? (F.wait.free ? F.wait.free + '分まで無料、' : '') + 'その先' + (F.wait.unit || 10) + '分ごとに' + yen_(F.wait.yen) : ''),
      site(R('night', '夜間・早朝の割増', ['割増なし', '夜間・早朝は受けない', '割増あり' + D], { more: '例：22時〜5時は2割増し' }), nightT),
      site(R('night_how', '夜間・早朝の割増のかかり方', ['乗る時刻がその時間帯のとき', 'その時間帯に走った分だけ', '少しでもかかれば、ぜんぶ']),
        F && F.night ? (F.night.by === 'start' ? '乗る時刻がその時間帯のとき' : F.night.by === 'driven' ? 'その時間帯に走った分だけ' : '') : '', 'chk'),
      K('toll', '高速料金（実費）をいただく区間', ['乗せている区間', 'お迎えに向かう分', '戻る分', '料金に含んでいる', '有料道路は使わない', '個別見積もり']),
      site(R('long', '長い距離', ['同じ料金表で計算', '〇kmを超えるとお見積もり（下に書いてください）'], { more: '何kmを超えるとお見積もりか（例：100km）' }), c.long ? '同じ料金表で計算' : '', 'chk'),
      R('extra_pet', '頭数・大きさでの加算', ['なし', '2頭目から加算' + D, '大きさ・体重で加算' + D, '両方ある' + D], { more: '例：2頭目から1頭1,000円、20kg以上は1,000円' }),
      R('fixed', '区間の定額（空港・病院など）', ['なし', 'ある' + D], { more: '例：羽田空港まで片道15,000円（高速代込み）' }),
      R('round', '料金の端数', ['計算どおり（1円単位）', '10円未満を切り捨て', '100円単位にまるめる', 'そのほか' + D], { more: '例：50円単位で切り上げ' }),
      R('other', 'そのほかの料金（同乗の追加・介助・立て替え手数料・フェリー代など）', ['なし', 'あり' + D], { more: '例：介助1回1,000円、立替手数料5%' }),
      R('cancel', 'キャンセル料', ['かからない', '当日だけかかる' + D, '前日からかかる' + D], { more: '例：当日50%' }),
      site(K('pay', 'お支払い方法', pays), payV)
    ]},
    { h: '5. 車と許可', items: [
      R('plate', 'このサイトのご依頼で使う車のナンバー', ['黒ナンバー（貨物軽自動車の届出）', '緑ナンバー（旅客の許可）', '白ナンバー'], { note: '白ナンバーの車では、提携をお受けできません' }),
      site(R('car', '車', ['軽バン（エブリイ・N-VANなど）', 'ミニバン・ワゴン', 'そのほか' + D], { more: '車種' }), c.car_type || '', 'chk'),
      item('license', '旅客の許可番号', 'need', 'text', { ph: '例：関自旅二第〇〇号', showIf: ['plate', '緑ナンバー（旅客の許可）'] }),
      R('animal_no', '動物取扱業の登録', ['登録あり（番号を下に）', 'なし'], { more: '登録番号' }),
      K('insurance', '保険（あれば）', ['動物（運ぶ子）の賠償保険', '貨物保険', '事業用の自動車保険']),
      K('quals', 'スタッフの資格（あれば）', ['愛玩動物飼養管理士', 'ペット介護・ケアの資格', '動物看護師', 'そのほか' + D], { more: '資格の名前' })
    ]}
  ], examples: pconfExamples_(c) };
}
// 料金の例：お店の位置と料金表から、近く・少し遠く・夜・遠くからのお迎えの4つを、候補カードと同じ式で計算する
// 道のりは直線×1.3の概算（お店の場所が分からない会社・料金表のない会社は例を出さない）
function pconfExamples_(c) {
  if (!c.shop || !c.fare) return [];
  var shop = { lat: c.shop[0], lng: c.shop[1] }, d = new Date(Date.now() + 14 * 86400000 + 9 * 3600000);
  var day = d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
  var at = function(km) { return { lat: shop.lat + (km - 0.05) / 1.3 / 111.2, lng: shop.lng }; }; // 道のりは直線×1.3。km の切り上げで1km多くならないよう少し手前に置く
  return [[5, 10, '10:00', '昼'], [20, 30, '10:00', '昼'], [10, 20, '23:00', '23時'], [60, 80, '10:00', '昼']].map(function(x) {
    var from = at(x[0]), to = at(x[0] + x[1]);
    var p = { trip: '片道', pref: c.pref || '', datetime: day + 'T' + x[2], pickup: '', dropoff: '', weight: 5, pet_count: 1,
      route_details: JSON.stringify({ km: x[1], backKm: x[1], from: from, to: to, backFrom: to, backTo: from }) };
    var r = null; try { r = displayPrice_(c, p); } catch (e) {}
    var L = r && r.local;
    return { l: 'お店から' + x[0] + 'kmの場所 → ' + x[1] + 'km先、' + x[3] + '（5kgの子1頭・片道）', yen: r ? r.text : 'お見積もり',
      d: L ? '乗る距離 ' + yen_(L.ride) + '＋お迎え ' + yen_(L.pickup) + '＋戻り ' + yen_(L.returnFee) + (L.nightExtra ? '＋夜の割増 ' + yen_(L.nightExtra) : '') : '料金表から計算できませんでした' };
  });
}
// 新しく申し込む会社の入り口（a=pconf&new=1）：会社名・メール・ホームページだけを聞き、当サイトに公式サイトの情報がある会社は下書きを入れた確認ページを出す
function pconfFind_(site) {
  var h = String(site || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[\/?#]/)[0];
  if (!h || h.indexOf('.') < 0) return '';
  var c = DISPLAY_COMPANIES.filter(function(x) { return x.url && String(x.url).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[\/?#]/)[0] === h; })[0];
  return c ? c.id : '';
}
function pconfUrl_(id) { return linkBase_() + '?a=pconf&t=' + encodeURIComponent(demoToken_(id)); }
var PCONF_TAG = { site: ['サイトより', '#2e8b57'], chk: ['ご確認ください', '#b7791f'], need: ['入力してください', '#c0392b'], pick: ['えらんでください', '#c0392b'], opt: ['あれば', '#5b5650'] };
function pconfValidate_(c, q) {
  var issues = {}, need = ['origin','radius','dest','hours','same','animals','maxkg','riders','bigmax','big_adults','cage','petonly','tax','ride','kmhow','kmfrom','pick','pick2','back','wait','night','toll','long','extra_pet','fixed','round','other','cancel','plate','car','animal_no'];
  var noNight = /^(なし|無し|かからない|割増なし|夜間・早朝は受けない)$/;
  function read(k) { return String(q['f_' + k] || '').trim(); }
  function nonempty(v) { return !!v && !/^(?:未定|不明|あとで|未回答|[-ー?？]+)$/.test(v); }
  function vague(v) { return /^(相談|応相談|要相談|その都度|個別判断|依頼ごとに判断|案件による)$/.test(v); }
  function range(v) { return /^(?:[0-9]+(?:\.[0-9]+)?)\s*(?:km|キロ)?(?:まで)?$/i.test(v.normalize('NFKC')) && parseFloat(v.normalize('NFKC')) > 0; }
  var plate = read('plate');
  c.sections.forEach(function(s) { s.items.forEach(function(it) {
    var k = it.k, v = read(k), detail = read(k + '_more'), mandatory = need.indexOf(k) >= 0, on = pconfMoreOn_(it), text = it.type === 'text';
    if (it.showIf && read(it.showIf[0]) !== it.showIf[1]) return;   // 緑ナンバーのときだけの欄など
    if (it.type === 'check') {
      var bits = it.o.map(function(o, i) { var raw = q['f_' + k + '_' + i]; return raw == null ? '' : String(raw); });
      if (bits.some(function(x) { return x !== '' && x !== '1'; })) issues[k] = '選択肢から選んでください。';
      var selected = it.o.filter(function(o, i) { return bits[i] === '1'; });
      if (mandatory && !selected.length) issues[k] = '当てはまるものを選んでください。';
      if (k === 'toll' && selected.length > 1 && selected.some(function(x) { return /含んでいる|使わない|個別見積もり/.test(x); })) issues[k] = '実費の区間を選ぶか、下の選択肢のどれか1つを選んでください。';
      if (!issues[k] && /下に/.test((on || []).filter(function(o) { return selected.indexOf(o) >= 0; }).join('')) && !nonempty(detail)) issues[k] = '下の欄に書いてください。';
      return;
    }
    if (it.type === 'radio' && v && it.o.indexOf(v) < 0) issues[k] = '選択肢から選んでください。';
    else if (mandatory && !nonempty(v)) issues[k] = text ? 'この項目を入力するか、当てはまる選択肢を選んでください。' : '当てはまるものを選んでください。';
    if (issues[k]) return;
    if (/^(radius|dest)$/.test(k) && /地域|市区町村|依頼ごと/.test(v) && (!nonempty(detail) || vague(detail))) issues[k] = '対象の地域名か、受付の判断に使う条件を具体的に入力してください。';
    else if (/^(radius|dest|long)$/.test(k) && /km.*下に書いて/.test(v) && !range(detail)) issues[k] = '距離を0より大きい数字で入力してください（例：30km）。';
    else if (/^(pick|back)$/.test(k) && v && v !== 'かからない' && !/^サイトのとおり/.test(v) && !nonempty(detail)) issues[k] = '料金の金額と適用条件を入力してください。';
    else if (it.type === 'radio' && on && on.indexOf(v) >= 0 && /下に/.test(v) && !nonempty(detail)) issues[k] = '下の欄に書いてください。';
    // 料金の補足は、計算に使える数字があるかを見る（「別途」「相談」だけでは料金がずれる）
    else if (!text && /^(pick|back|wait|night|extra_pet|fixed|other|cancel)$/.test(k) && v && v !== 'かからない' && !/^サイトのとおり/.test(v) && on && on.indexOf(v) >= 0 && !/[0-9０-９]\s*(?:円|%|％|割)|半額|全額/.test(detail)) issues[k] = '金額（円・%）を数字で書いてください。';
    else if (!text && k === 'wait' && /下に/.test(v) && !/[0-9０-９]\s*分/.test(detail)) issues[k] = '何分ごとにいくらかを書いてください（例：10分ごとに200円）。';
    else if (!text && k === 'night' && /下に/.test(v) && !/[0-9０-９]\s*(?:時|:)/.test(detail)) issues[k] = '割増の時間帯を書いてください（例：22時〜5時）。';
    if (text && k === 'wait' && v && !/^(なし|無し|かからない|無料|待機は受けない|待機なし|個別見積もり)$/.test(v) && !( /[0-9]\s*分/.test(v.normalize('NFKC')) && /[0-9]\s*円/.test(v.normalize('NFKC')) )) issues[k] = '無料・待機は受けない・個別見積もり、または時間と金額を入力してください。';
    if (text && k === 'night' && v && !noNight.test(v) && v !== '個別見積もり' && !( /[0-9](?:\s*時|:)/.test(v.normalize('NFKC')) && /[0-9]\s*(?:円|%|割)/.test(v.normalize('NFKC')) )) issues[k] = '割増なし・夜間は受けない・個別見積もり、または時間帯と金額を入力してください。';
    if (k === 'night_how' && nonempty(read('night')) && !noNight.test(read('night')) && read('night') !== '個別見積もり' && !v) issues[k] = '割増がかかる条件を選んでください。';
    if (text && k === 'maxkg' && v && !/^(?:上限なし|体重の上限なし|個別に判断(?:[：:]\s*.+)?|(?:[0-9]+(?:\.[0-9]+)?)\s*kg(?:まで)?|(?:[0-9]+(?:\.[0-9]+)?)\s*キロ(?:まで)?)$/i.test(v.normalize('NFKC'))) issues[k] = '例：50kgまで、上限なし、個別に判断：車の寸法で確認。';
    if (text && k === 'maxkg' && /^0(?:\.0+)?\s*(?:kg|キロ)/i.test(v.normalize('NFKC'))) issues[k] = '上限は0より大きい数を入力してください。';
    if (k === 'plate' && v === '白ナンバー') issues[k] = '白ナンバーの車ではお申し込みを受けられません。';
    if (k === 'license' && /^緑ナンバー/.test(plate) && !nonempty(v)) issues[k] = '旅客の許可番号を入力してください。';
  }); });
  return issues;
}
// 「下に書いてください」などの補足の欄を開く選択肢（ない項目は、補足の欄をいつも出す）
function pconfMoreOn_(it) {
  if (it.moreOn) return it.moreOn;
  if (it.type !== 'radio' && it.type !== 'check') return null;
  var on = (it.o || []).filter(function(o) { return /下に/.test(o); });
  return on.length ? on : null;
}
function pconfItem_(it, q, error) {
  var tagKey = it.tag === 'need' && /（あれば）/.test(it.l) ? 'opt' : it.tag === 'need' && (it.type === 'radio' || it.type === 'check') ? 'pick' : it.tag;
  var t = PCONF_TAG[tagKey] || PCONF_TAG.need, nm = 'f_' + it.k, on = pconfMoreOn_(it);
  var html = '<div class="pt' + (it.showIf ? ' sif sif-' + it.k : '') + '" id="e_' + it.k + '"><b>' + esc_(it.l) + '</b> <span style="font-size:.75rem;font-weight:700;color:' + t[1] + ';border:1px solid ' + t[1] + ';border-radius:999px;padding:0 8px;white-space:nowrap">' + t[0] + '</span>';
  if (it.note) html += '<div class="note">' + esc_(it.note) + '</div>';
  if (error) html += '<p role="alert" style="color:#c0392b;font-weight:700">' + esc_(error) + '</p>';
  if (it.type === 'text') html += '<input name="' + nm + '" maxlength="400" value="' + esc_(q[nm] != null ? q[nm] : it.v || '') + '" placeholder="' + esc_(it.ph || '') + '">';
  var opts = '';
  if (it.type === 'radio') it.o.forEach(function(o, i) {
    var sel = q.go === '1' ? q[nm] === o : it.v === o;
    opts += '<label class="ch"><input type="radio" id="' + nm + '_r' + i + '" name="' + nm + '" value="' + esc_(o) + '"' + (on && on.indexOf(o) >= 0 ? ' data-more' : '') + (sel ? ' checked' : '') + '>' + esc_(o) + '</label>';
  });
  if (it.type === 'check') it.o.forEach(function(o, i) {
    var cn = nm + '_' + i, sel = q.go === '1' ? q[cn] === '1' : (it.v || []).indexOf(o) >= 0;
    opts += '<label class="ch"><input type="checkbox" name="' + cn + '" value="1"' + (on && on.indexOf(o) >= 0 ? ' data-more' : '') + (sel ? ' checked' : '') + '>' + esc_(o) + '</label>';
  });
  if (opts) html += '<div class="chs">' + opts + '</div>';
  if (it.more) html += '<input class="' + (on ? 'pm' : '') + '" name="' + nm + '_more" maxlength="200" value="' + esc_(q[nm + '_more'] != null ? q[nm + '_more'] : it.mv || '') + '" placeholder="' + esc_(it.more) + '">'; // mv：サイトから読んだ補足
  return html + '</div>';
}
// 選ぶ形のための見た目。補足の欄と「緑ナンバーのときだけ」の欄は、選んだときだけ出す（:has が使えない端末では、いつも出す）
function pconfCss_(c) {
  var css = '.chs{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.pt label.ch{display:inline-flex;align-items:center;gap:6px;margin:0;border:1.5px solid #e6ded6;border-radius:999px;padding:8px 14px;font-weight:400;background:#fff;cursor:pointer}' +
    '.pt label.ch input{width:auto;display:inline;margin:0;padding:0}.pt label.ch:has(input:checked){border-color:#ff6a1a;background:#fff1e8;font-weight:700}';
  var hide = '.pt input.pm{display:none}.pt:has(input[data-more]:checked) input.pm{display:block}';
  c.sections.forEach(function(s) { s.items.forEach(function(it) {
    if (!it.showIf) return;
    var src = null;
    c.sections.forEach(function(s2) { s2.items.forEach(function(x) { if (x.k === it.showIf[0]) src = x; }); });
    var i = src ? src.o.indexOf(it.showIf[1]) : -1;
    if (i >= 0) hide += '.sif-' + it.k + '{display:none}form:has(#f_' + src.k + '_r' + i + ':checked) .sif-' + it.k + '{display:block}';
  }); });
  return '<style>' + css + '@supports selector(:has(a)){' + hide + '}</style>';
}
// 答えを読みやすい文にする（メールと「提携の確認」タブ用）
function pconfAnswers_(c, q) {
  var out = {}, lines = [];
  c.sections.forEach(function(s) { s.items.forEach(function(it) {
    var nm = 'f_' + it.k, v;
    if (it.type === 'check') v = it.o.filter(function(o, i) { return q[nm + '_' + i] === '1'; }).join('・');
    else v = String(q[nm] || '').trim().slice(0, 400);
    var more = String(q[nm + '_more'] || '').trim().slice(0, 200);
    if (more) v += (v ? '／' : '') + more;
    var orig = it.type === 'check' ? (it.v || []).join('・') : (it.v || '');
    out[it.k] = v;
    lines.push('・' + it.l + '：' + (v || '（空欄）') + (it.v != null && it.tag !== 'need' && v !== orig ? '　←サイトの内容から変更' : ''));
  }); });
  return { obj: out, text: lines.join('\n') };
}
// 申し込み・確認を受け付けたら、その場で会社に受付のメールを送る（Nori 2026-11-29「提携の申し込み来たらひとまずの自動返信してる？」）。
// 送り先は、新しい申し込みは最初の画面のメール、お誘いした会社は「予約依頼の通知を受け取るメール」。お金の話は書かない。
function pconfReceipt_(to, coName, name, isNew) {
  if (!to || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return false;
  var what = isNew ? '提携のお申し込み' : '公式サイトの内容のご確認';
  return mail_(to, '【' + CONFIG.SERVICE_NAME + '】' + what + 'を受け付けました',
    coName + '\nご担当 ' + name + ' 様\n\n' +
    'このたびは、' + CONFIG.SERVICE_NAME + 'へ' + what + 'をいただき、誠にありがとうございます。\n' +
    'お送りいただいた内容を、確かに受け付けいたしました。\n\n' +
    'これより、いただいた内容を確認のうえ、あらためてご連絡申し上げます。\n' +
    '確認の中で、念のためおうかがいしたい点がございましたら、その際にまとめてお尋ねさせていただきます。お手数をおかけいたしますが、何卒よろしくお願い申し上げます。\n' +
    'なお、こちらからご連絡を差し上げるまでは、ご依頼のご案内はお控えいたします。\n\n' +
    'お送りいただいた内容に修正がございましたら、本メールにそのままご返信くださいませ。\n' +
    '本メールにお心当たりのない場合は、お手数ですが破棄していただけますと幸いです。\n\n' +
    '今後ともどうぞよろしくお願い申し上げます。\n\n' +
    CONFIG.SERVICE_NAME + '\n' + CONFIG.FROM_EMAIL + '\n');
}
function pconfTermsUrl_() { return CONFIG.SITE_URL.replace(/\/$/, '') + '/partner/terms/'; }
function pconfTermsReady_() {
  return !!(PTERMS_VER && PTERMS_VER.revised && /^[a-f0-9]{12}$/.test(PTERMS_VER.hash || ''));
}
function pconfSiteValue_(value) {
  var raw = String(value || '').trim(), site = raw;
  if (!raw) return '';
  if (raw.length > 200) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(site)) site = 'https://' + site;
  var label = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
  if (site.length > 200 || !new RegExp('^https?://(?:' + label + '\\.)+' + label + '(?::[0-9]{1,5})?(?:[/?#][^\\s<>"\x27]*)?$', 'i').test(site)) return null;
  return site;
}
function pconfIntakeEmail_(value) {
  var raw = String(value || '').trim();
  if (raw.length > 120) return '';
  var parts = raw.split('@'), label = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
  if (parts.length !== 2 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(parts[0]) ||
      parts[0].length > 64 || /^\.|\.$|\.\./.test(parts[0]) ||
      !new RegExp('^(?:' + label + '\\.)+' + label + '$', 'i').test(parts[1])) return '';
  return parts[0] + '@' + parts[1].toLowerCase();
}
function pconfTermsProof_(q, id) {
  var subject = q['new'] === '1' ?
    ['new', id, String(q.co || '').trim().slice(0, 80), String(q.email || '').trim().slice(0, 120), String(q.site || '').trim().slice(0, 200)] :
    ['invite', id, String(q.t || '')];
  return sign_('pconf-terms:' + JSON.stringify([PTERMS_VER.revised, PTERMS_VER.hash, pconfTermsUrl_(), subject]));
}
function pconfPage_(q, fromPost) {
  var isNew = q['new'] === '1', id = isNew ? '' : demoId_(q.t), c = null;
  if (isNew && q.step !== '2' && q.go !== '1') return pconfStart_(q);
  var siteValue = isNew ? pconfSiteValue_(q.site) : '';
  if (isNew && q.go !== '1' && siteValue === null) return pconfStart_(q, 'ホームページは有効なURLかドメインを入力してください。');
  if (isNew && siteValue !== null) q.site = siteValue;
  if (isNew) { id = siteValue && pconfFind_(siteValue); c = id ? pconfOf_(id) : pconfAuto_({ name: String(q.co || '').trim().slice(0, 80) }); }
  else c = id && pconfOf_(id);
  if (!c) return page_('リンクが正しくありません', '<p>お手数ですが、届いたメールのリンクからもう一度開いてください。</p>');
  var coName = isNew ? String(q.co || '').trim().slice(0, 80) : c.name, email = String(q.email || '').trim().slice(0, 120);
  if (!pconfTermsReady_()) return page_('現在、送信できません', '<p>提携規約を表示できません。時間をおいてリンクを開き直してください。</p>');
  var termsError = '', fieldErrors = {}, intakeEmail = pconfIntakeEmail_(isNew ? q.email : q.intake_email);
  if (q.go === '1') {
    var name = String(q.name || '').trim().slice(0, 60);
    if (!fromPost) termsError = 'このままでは送信できません。提携規約を読み、同意してから送ってください。';
    else if (q.terms_version !== PTERMS_VER.hash || q.terms_proof !== pconfTermsProof_(q, id)) termsError = '提携規約の版または入力内容を確認できませんでした。下の規約を開き直し、同意する場合はチェックしてください。';
    else if (q.terms_accept !== '1') termsError = '送信するには、提携規約を読み、同意する場合はチェックしてください。';
    if (fromPost) fieldErrors = pconfValidate_(c, q);
    if (!intakeEmail) fieldErrors.intake_email = '予約依頼を受け取る有効なメールアドレスを1件入力してください。';
    if (!name || (isNew && (!coName || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)))) q.err = 1;
    if (fromPost && c.auto && q.details_reviewed !== '1') fieldErrors.details_reviewed = '事前に入っている項目も含め、入力内容を確認してからチェックしてください。';
    if (isNew && siteValue === null) fieldErrors.site = 'ホームページは有効なURLかドメインを入力してください。';
    // 料金の例は、どれも「合っている／ちがう」を選んでもらう（ちがうときは正しい金額。料金のずれをここで見つける）
    (c.examples || []).forEach(function(e, i) { var v = String(q['ex' + i] || ''), fix = String(q['ex' + i + '_fix'] || '').trim();
      if (v !== '合っている' && v !== 'ちがう') fieldErrors['ex' + i] = '「合っている」か「ちがう」を選んでください。';
      else if (v === 'ちがう' && !/[0-9０-９]/.test(fix)) fieldErrors['ex' + i] = '正しい金額を書いてください。'; });
    if (!q.err && !termsError && !Object.keys(fieldErrors).length) {
      var a = pconfAnswers_(c, q);
      var ex = (c.examples || []).map(function(e, i) { var v = String(q['ex' + i] || ''), fix = String(q['ex' + i + '_fix'] || '').trim().slice(0, 200);
        return '・' + e.l + '：' + e.yen + ' → ' + (v || '（未回答）') + (fix ? '（' + fix + '）' : ''); }).join('\n');
      var memo = String(q.memo || '').trim().slice(0, 2000);
      var head = isNew ? '・メール：' + email + '\n・ホームページ：' + String(q.site || '').trim().slice(0, 200) + (id ? '\n・当サイトの公式サイトの情報：あり（' + id + '）' : '') + '\n' : '';
      var submittedAt = new Date();
      var terms = { accepted:true, at:submittedAt.toISOString(), version:PTERMS_VER.hash,
        revised:PTERMS_VER.revised, url:pconfTermsUrl_(), surface:'pconf-application' };
      var answerJson = JSON.stringify({ terms:terms, intake_email:intakeEmail, a:a.obj, memo:memo, email:isNew ? email : undefined, site:isNew ? String(q.site || '').trim().slice(0, 200) : undefined });
      if (answerJson.length > 45000) return page_('入力が長すぎます', '<p>前の画面に戻って、入力を短くしてからもう一度送ってください。</p>');
      var lock = LockService.getScriptLock();
      lock.waitLock(20000);
      try {
        var sh = ensureSheet_(SpreadsheetApp.getActive(), SHEET_PCONF, PCONF_HEADERS);
        sh.appendRow([submittedAt, id || '（新規）', coName, name, (isNew ? head : '・予約依頼の通知先メール：' + intakeEmail + '\n') + a.text + (memo ? '\n・ほかに伝えたいこと：' + memo : ''), ex, answerJson]);
        sh.getRange(sh.getLastRow(), 1).setNumberFormat('yyyy/MM/dd HH:mm:ss');
      } finally { lock.releaseLock(); }
      log_('提携の確認：' + (id || '新規') + ' ' + coName + ' ' + name);
      pconfReceipt_(isNew ? email : intakeEmail, coName, name, isNew && !id);
      notifyAdmin_((isNew ? '提携の申し込みが届きました：' : '提携の確認が届きました：') + coName, coName + (id ? '（' + id + '）' : '') + 'から、' + (isNew ? '提携の申し込み' : '公式サイトの内容の確認') + 'が届きました。\nご担当：' + name + '\n' + head + '\n■ 答え\n' + a.text +
        (memo ? '\n\n■ ほかに伝えたいこと\n' + memo : '') + (ex ? '\n\n■ 料金の例\n' + ex : '') + '\n\n記録：予約シートの「' + SHEET_PCONF + '」タブ\n受付を始めるのは、運営者が確かめてからです。');
      return page_('ありがとうございました', '<p>' + esc_(coName) + ' さま、お答えを受け付けました。</p><p>いただいた内容で登録し、料金の計算と、お送りするご依頼の条件をそろえます。わからないところがあれば、メールでおうかがいします。</p>');
    }
  }
  // 送信できなかったとき：不足・不備をフォームの表示順に並べ、先頭の一覧とログに使う
  var errList = [];
  if (q.go === '1' && (q.err || termsError || Object.keys(fieldErrors).length)) {
    if (isNew && fieldErrors.site) errList.push({ id: 'e_site', l: 'ホームページのURL', m: fieldErrors.site });
    c.sections.forEach(function(s) { s.items.forEach(function(it) { if (fieldErrors[it.k]) errList.push({ id: 'e_' + it.k, l: it.l, m: fieldErrors[it.k] }); }); });
    (c.examples || []).forEach(function(e, i) { if (fieldErrors['ex' + i]) errList.push({ id: 'e_ex' + i, l: '料金の例：' + e.l, m: fieldErrors['ex' + i] }); });
    if (q.err) errList.push({ id: 'e_name', l: (isNew ? '会社名・メールアドレス・' : '') + 'ご担当のお名前', m: '入れてください。' });
    if (fieldErrors.intake_email) errList.push({ id: 'e_intake', l: isNew ? 'メールアドレス' : '予約依頼の通知を受け取るメールアドレス', m: fieldErrors.intake_email });
    if (fieldErrors.details_reviewed) errList.push({ id: 'e_reviewed', l: '入力内容の確認', m: fieldErrors.details_reviewed });
    if (termsError) errList.push({ id: 'e_terms', l: '提携規約への同意', m: termsError });
    if (errList.length) log_('提携の確認：送信エラー ' + coName + '：' + errList.map(function(e) { return e.l; }).join('／'));
  }
  var html = pconfCss_(c) + '<p>' + esc_(coName) + ' さま</p>' + (c.auto && c.site ? '<p style="font-weight:800">ほとんどが、えらぶだけです（1分ほど）。</p>' : '') + (c.site
    ? '<p>公式サイト（<a href="' + esc_(c.site) + '" target="_blank">' + esc_(c.site.replace(/^https?:\/\//, '').replace(/\/$/, '')) + '</a>' + (c.read ? '、' + esc_(c.read) + '時点' : '') + '）の内容を、先に入れておきました。まちがいがあれば直して、「えらんでください」「入力してください」のところだけ答えてください。' + ((c.examples || []).length ? '最後に、この内容で計算した料金の例を確かめてください。' : '') + '</p>'
    : '<p>ご依頼をお送りする条件と、料金の計算に使う内容をうかがいます。ほとんどが、えらぶだけです（1分ほど）。</p>') +
    (errList.length ? '<div role="alert" style="border:2px solid #c0392b;border-radius:12px;padding:12px 14px;margin:12px 0"><p style="color:#c0392b;font-weight:700;margin:0 0 6px">まだ送信できていません。次の' + errList.length + '件を直して、もう一度送ってください。</p><ul style="margin:0;padding-left:1.2em">' + errList.map(function(e) { return '<li><a href="#' + e.id + '">' + esc_(e.l) + '</a>：' + esc_(e.m) + '</li>'; }).join('') + '</ul></div>' : '') +
    '<form method="post" action="' + esc_(webUrl_()) + '" target="_top">' + hidden_('kind', 'pconf') + (isNew ? hidden_('new', '1') + hidden_('step', '2') + hidden_('co', coName) + hidden_('email', email) : hidden_('t', q.t)) + hidden_('go', '1') +
    (isNew ? '<label id="e_site">ホームページのURL（あれば）<input name="site" maxlength="200" value="' + esc_(q.site || '') + '" placeholder="example.jp"></label>' +
      (fieldErrors.site ? '<p role="alert">' + esc_(fieldErrors.site) + '</p>' : '') : '');
  c.sections.forEach(function(s) { html += '<h2>' + esc_(s.h) + '</h2>' + s.items.map(function(it) { return pconfItem_(it, q, fieldErrors[it.k]); }).join(''); });
  if ((c.examples || []).length) html += '<h2>6. 料金の例</h2><p class="note">上の内容で計算しました。高速料金は含みません。</p>' + c.examples.map(function(e, i) {
    return '<div class="pt" id="e_ex' + i + '"><b>' + esc_(e.l) + '</b>' + (fieldErrors['ex' + i] ? '<p role="alert" style="color:#c0392b;font-weight:700">' + esc_(fieldErrors['ex' + i]) + '</p>' : '') + '<div style="font-size:1.1rem;font-weight:800;margin:4px 0">' + esc_(e.yen) + '</div><div class="note">' + esc_(e.d) + '</div>' +
      ['合っている', 'ちがう'].map(function(o) { return '<label style="font-weight:400;margin:6px 0;display:inline-block;margin-right:16px"><input type="radio" name="ex' + i + '" value="' + o + '"' + (q['ex' + i] === o ? ' checked' : '') + '>' + o + '</label>'; }).join('') +
      '<input name="ex' + i + '_fix" maxlength="200" value="' + esc_(q['ex' + i + '_fix'] || '') + '" placeholder="ちがうときは、正しい金額や理由"></div>';
  }).join('');
  html += '<label>ほかに伝えたいこと（あれば）<textarea name="memo" maxlength="2000">' + esc_(q.memo || '') + '</textarea></label>' +
    '<label id="e_name">ご担当のお名前（必須）<input name="name" required maxlength="60" value="' + esc_(q.name || '') + '"></label>' +
    (!isNew ? '<label id="e_intake">予約依頼の通知を受け取るメールアドレス（必須）<input name="intake_email" type="email" autocomplete="email" required maxlength="120" value="' + esc_(String(q.intake_email || '').slice(0, 120)) + '"></label>' +
      '<p class="note">このアドレスに、受付のメールをお送りします。ご依頼の通知先は、運営者が確かめてから設定します。</p>' +
      (fieldErrors.intake_email ? '<p role="alert">' + esc_(fieldErrors.intake_email) + '</p>' : '') :
      (fieldErrors.intake_email ? '<p role="alert" id="e_intake">' + esc_(fieldErrors.intake_email) + ' 最初の画面で連絡先をご確認ください。</p>' : '')) +
    (c.auto ? (fieldErrors.details_reviewed ? '<p role="alert" id="e_reviewed">' + esc_(fieldErrors.details_reviewed) + '</p>' : '') +
      '<label><input type="checkbox" name="details_reviewed" value="1" required> 入力内容（事前に入っている項目を含む）に間違いがないか確認しました。</label>' : '') +
    '<fieldset id="e_terms"><legend>提携規約への同意（必須）</legend>' +
    '<p><a href="' + esc_(pconfTermsUrl_()) + '" target="_blank" rel="noopener noreferrer">提携規約を読む（' + esc_(PTERMS_VER.revised) + '改定・版 ' + esc_(PTERMS_VER.hash) + '）</a></p>' +
    hidden_('terms_version', PTERMS_VER.hash) + hidden_('terms_proof', pconfTermsProof_(q, id)) +
    '<label><input type="checkbox" name="terms_accept" value="1" required> 提携規約を読み、その内容に同意してこの内容を送ります。</label>' +
    '<p class="note">同意した日時・ご担当のお名前・規約の版を記録します。これは本フォームの送信に必要な同意で、提携成立の手続きは別途ご案内します。</p></fieldset>' +
    '<button type="submit">この内容で送る</button></form><p class="note">送っただけでは、まだご依頼は届きません。内容を確かめてから、あらためてメールでご連絡します。</p>';
  if (errList.length) html += '<script>window.addEventListener("load",function(){var e=document.getElementById("' + errList[0].id + '");if(e)e.scrollIntoView();});</script>';
  return page_(isNew && !id ? '提携のお申し込み' : '公式サイトの内容のご確認', html);
}
// 新しい申し込みの最初の画面：会社名・メール・ホームページだけ
function pconfStart_(q, websiteError) {
  var html = '<p>まず、会社名・ご連絡先・ホームページを教えてください。当サイトで公式サイトの料金や条件を集めている会社さまは、次の画面にその内容を先に入れてお出しします。</p>' +
    (websiteError ? '<p role="alert">' + esc_(websiteError) + '</p>' : '') +
    '<form method="post" action="' + esc_(webUrl_()) + '" target="_top">' + hidden_('kind', 'pconf') + hidden_('new', '1') + hidden_('step', '2') +
    '<label>会社名・屋号（必須）<input name="co" required maxlength="80" value="' + esc_(q.co || '') + '"></label>' +
    '<label>予約依頼の通知を受け取るメールアドレス（必須）<input name="email" type="email" required maxlength="120" value="' + esc_(q.email || '') + '"></label>' +
    '<label>ホームページのURL（あれば）<input name="site" maxlength="200" placeholder="https://" value="' + esc_(q.site || '') + '"></label>' +
    '<button type="submit">次へ</button></form><p class="note">個人情報の取り扱いは <a href="' + esc_(CONFIG.SITE_URL) + '#privacy">こちら</a>。提携の内容は <a href="' + esc_(CONFIG.SITE_URL.replace(/\/$/, '') + '/partner/terms/') + '">提携規約</a> をご覧ください。</p>';
  return page_('提携のお申し込み', html);
}

/* ───────── 掲載情報の追加（a=pinfo。Nori 2026-11-15「事業者側に、情報を追加的に入れてもらえる画面」「なんでも載せられるようにはしない」） ─────────
   決まりは /partner/listing/（tools/partner_listing.py）。使えるのは提携している会社（OPEN_PARTNERS）で、PINFO_STOP に入れていない会社だけ。
   入るときは「メールでログイン」（Nori 2026-11-15「いっかいすすめてみて」）：提携先シートの登録メールに、24時間だけ使えるリンク（pinfoSession_）を送る。
   見本リンクと同じ合言葉（pinfoUrl_）は、ログインのメールを頼む画面を開くだけで、それだけでは中に入れない。
   送られたものは「掲載情報」タブに「確認待ち」で残し、運営者がメールのリンクで公開／直してください。受け付けたら会社の登録メールに受付のメールを送る。
   公開してよいのは「公開」の行だけ（サイトへの反映は運営者がタブから tools/partner_info.json に写す）。 */
var SHEET_PINFO = '掲載情報';
var PINFO_HEADERS = ['受け付けた日時', '提携先ID', '会社名', '種類', '内容', '自動チェック', '状態', '理由', 'データ'];
var PINFO_KINDS = { photo: '写真', offer: '特典', equip: '設備・できること', pay: 'お支払い方法', cred: '許可・資格・保険', note: 'ひとこと' };
var PINFO_PHOTO_KINDS = ['車の外', '車の中', 'ケージ・設備', '運転手', 'お店', 'ロゴ'];
var PINFO_LOGO = 'ロゴ'; // 会社のロゴ。白い正方形に収めて、カードでは社名の横に小さく出す。写真の枚数には数えない（COCOタク本部 2026-11-16 の打合せ「ロゴを載せたい」）
var PINFO_DRIVER = '運転手'; // 正方形・顔あり（ご本人の了解つき）。カードでは名前の横に丸く出す（Nori 2026-11-15「車の写真と運転手の写真も載せられるように」）
var PINFO_PHOTO_MAX = 5, PINFO_PHOTO_DAY = 10, PINFO_OFFER_MAX = 2, PINFO_NOTE_MAX = 60, PINFO_PHOTO_MIN_PX = 900, PINFO_SESSION_H = 24;
var PINFO_STOP = []; // 掲載情報のページを止めた会社（提携先ID）。提携をやめた会社などをここに入れる
// 特典の決まった形（{n} に数字。max は数字の上限）
// 特典の決まった形（Nori 2026-11-15「期間限定10％オフとか、早朝深夜増なしとか、500円OFFとか。わかりやすいカタチ」）。
// {n} に数字（min〜max）。どれも終わりの日つきで、カードには「期間限定・◯/◯まで」と出す
var PINFO_OFFERS = [
  { k: 'pct_off', t: '{n}%オフ', unit: '%', min: 5, max: 30 },
  { k: 'yen_off', t: '{n}円オフ', unit: '円', min: 100, max: 5000 },
  { k: 'night_free', t: '早朝・深夜の割増なし' },
  { k: 'pick_free', t: 'お迎え料金なし（{n}kmまで）', unit: 'km', min: 1, max: 50 },
  { k: 'wait_free', t: '待ち時間{n}分まで無料', unit: '分', min: 10, max: 120 },
  { k: 'round_yen', t: '往復で{n}円オフ', unit: '円', min: 100, max: 5000 },
  { k: 'first_pct', t: 'はじめての方は{n}%オフ', unit: '%', min: 5, max: 30 },
  { k: 'first_yen', t: 'はじめての方は{n}円オフ', unit: '円', min: 100, max: 5000 },
  { k: 'cage_free', t: 'ケージの貸し出し無料' },
  { k: 'cancel_free', t: '前日までのキャンセル無料' }
];
// 画面に出す特典（数字を入れるもの・印を付けるもの）。それぞれに期間を入れる
var PINFO_OFFER_FORM = ['pct_off', 'yen_off', 'night_free', 'cage_free', 'cancel_free'];
var PINFO_EQUIP = ['ケージの貸し出し', 'キャリーの貸し出し', 'スロープ', '担架', 'ペットシーツ', '車内の温度管理', '車いすの方の同乗'];
// 人数・頭数・範囲・時間のように候補選びに使うことはここでは受けない（提携の確認ページで直してもらう）
var PINFO_PAY = ['現金', 'クレジットカード', '電子マネー', 'QRコード決済', '銀行振込'];
var PINFO_CRED_NO = ['動物取扱業（保管）の登録', '動物取扱業（輸送）の登録', 'タクシー事業の許可（緑ナンバー）']; // 番号が要るもの。黒ナンバーの運送の届出は届出の制度で番号がないので、選ぶだけでよい（ふわふわ 2026-11-17、運輸支局の回答）
var PINFO_CRED = ['動物取扱業（保管）の登録', '動物取扱業（輸送）の登録', '運送の届出（黒ナンバー）', 'タクシー事業の許可（緑ナンバー）', '動物の賠償保険', '愛玩動物看護師', 'ペットシッター士', '動物介護士'];
// 番号が要るか（登録・届出・許可）。資格・保険は番号の欄なし。番号は項目ごとに1つずつ（Nori 2026-11-15「対になる番号の入力とかない場合ってパターンある？」）
function pinfoNeedNo_(c) { return PINFO_CRED_NO.indexOf(c) >= 0 || /の(登録|許可)/.test(c); }
// ほかの分野（ホテル・トリミング・トレーナーなど）にも同じページを広げる前提（Nori 2026-11-15「今後、ホテルやらトリミングやらトレーナーやらでも、どうようのやつやっていくつもり」）。
// 分野ごとに違うもの（設備・お支払い・資格・特典・カードの見本・決まりのページ）はここにまとめ、画面と受付はこの設定だけを見る。いまはペットタクシー（taxi）だけ。
// 掲載情報タブの「提携先ID」は分野をまたいで重ならないID：ペットタクシーは提携先シートの P…、ほかの分野は「hotel:◯◯」のように分野を前に付ける。
// 新しい分野を足すときは、ここに1つ足し、ログインの相手（いまは partners_() と OPEN_PARTNERS）と pinfoPublic_ を読むカードの側をその分野にもつなぐ。
var PINFO_CATS = {
  taxi: { name: 'ペットタクシー', equip: PINFO_EQUIP, pay: PINFO_PAY, cred: PINFO_CRED, offers: PINFO_OFFER_FORM, photoKinds: PINFO_PHOTO_KINDS, sample: '/img/partner/card-sample.jpg', rules: '/partner/listing/' }
};
function pinfoCat_(pid) { var m = String(pid || '').match(/^([a-z]+):/); return m && PINFO_CATS[m[1]] ? m[1] : 'taxi'; }
function pinfoConf_(pid) { return PINFO_CATS[pinfoCat_(pid)]; }
// すでに分かっていること（公式サイト・提携の申し込み）。掲載情報をまだ送っていない会社は、はじめからこれを入れておく。
// gen_areas.py が tools/licenses.json と display_companies.json の pay から、受付中の会社（OPEN_PARTNERS）の分だけ作る。キーは表示の会社のID（D…）
/*PINFO_KNOWN*/var PINFO_KNOWN = {"De308905": {"pay": {"list": ["現金", "クレジットカード", "電子マネー", "QRコード決済"]}, "cred": {"list": ["運送の届出（黒ナンバー）", "動物の賠償保険"], "nos": {}, "until": ""}}, "D3661eb1": {"pay": {"list": ["現金", "電子マネー", "QRコード決済"]}, "cred": {"list": ["動物取扱業（保管）の登録", "動物取扱業（訓練）の登録", "運送の届出（黒ナンバー）", "愛玩動物飼養管理士1級"], "nos": {"動物取扱業（保管）の登録": "18東京都保第006003号", "動物取扱業（訓練）の登録": "18東京都訓第006003号"}, "until": "2028-08-08"}}, "D13b7c6f": {"pay": {"list": ["現金", "クレジットカード", "QRコード決済"]}, "cred": {"list": ["運送の届出（黒ナンバー）", "動物の賠償保険"], "nos": {}, "until": ""}}, "Dd472236": {"pay": {"list": ["現金", "クレジットカード", "電子マネー", "QRコード決済"]}, "cred": {"list": ["運送の届出（黒ナンバー）", "動物の賠償保険"], "nos": {}, "until": ""}}, "D01478c8": {"cred": {"list": ["運送の届出（黒ナンバー）", "動物の賠償保険"], "nos": {}, "until": ""}}, "D225080e": {"pay": {"list": ["現金", "クレジットカード", "電子マネー", "QRコード決済"]}, "cred": {"list": ["運送の届出（黒ナンバー）"], "nos": {}, "until": ""}}, "D0ec95b6": {"pay": {"list": ["現金", "クレジットカード", "電子マネー", "QRコード決済"]}, "cred": {"list": ["運送の届出（黒ナンバー）", "動物の賠償保険", "ペットケアアドバイザー", "ペットケアセラピスト"], "nos": {}, "until": ""}}, "Dcb3b5a2": {"pay": {"list": ["現金", "クレジットカード"]}, "cred": {"list": ["運送の届出（黒ナンバー）"], "nos": {}, "until": ""}}, "D26c69f3": {"pay": {"list": ["現金", "クレジットカード", "電子マネー", "QRコード決済", "銀行振込"]}, "cred": {"list": ["動物取扱業（保管）の登録", "運送の届出（黒ナンバー）", "愛玩動物飼養管理士"], "nos": {"動物取扱業（保管）の登録": "広島市210032"}, "until": ""}}, "Dd2aef92": {"cred": {"list": ["運送の届出（黒ナンバー）"], "nos": {}, "until": ""}}, "D33912e1": {"pay": {"list": ["現金", "クレジットカード", "電子マネー", "QRコード決済", "銀行振込"]}, "cred": {"list": ["運送の届出（黒ナンバー）"], "nos": {}, "until": ""}}, "D6e81a18": {"pay": {"list": ["現金"]}, "cred": {"list": ["運送の届出（黒ナンバー）"], "nos": {}, "until": ""}}};/*/PINFO_KNOWN*/
function pinfoKnown_(pid) { var d = (CONFIG.OPEN_PARTNERS || {})[pid]; return (d && PINFO_KNOWN[d]) || null; }
// 載せられない言い方（docs/partner-info-rules.md の3）
var PINFO_NG = [
  [/0\d{1,4}[-‐ー−\s]?\d{1,4}[-‐ー−\s]?\d{3,4}|\d{10,11}/, '電話番号'], [/https?:\/\/|www\.|\.(com|jp|net)\b/i, 'URL'], [/@[a-z0-9_.]{3,}|[^@\s]+@[^@\s]+\.[a-z]/i, 'メール・SNSのID'],
  [/line|ライン|インスタ|instagram|tiktok|twitter|facebook/i, 'LINE・SNS'], [/最安|格安|No\.?1|ナンバーワン|日本一|業界一|地域一|一番|1位|唯一/i, 'くらべる言い方'],
  [/実績|件以上|24時間|年中無休|必ず|絶対|安全を保証|治る|治療/, '根拠のない数字・約束'], [/手配|取り次|代理|代わりに/, '使えない言葉'], [/から\s*$|円から|円まで|円〜/, '「◯円から」「◯円まで」'],
  [/まるっと|荷物|運搬/, 'ペットを荷物のように聞こえる言い方']
];
function pinfoCheck_(s) { s = String(s || ''); return PINFO_NG.filter(function(x) { return x[0].test(s); }).map(function(x) { return x[1]; }); }
// 合言葉 → 提携先ID（P…）。表示の会社のID（D…）の合言葉でも、提携していればその提携先にする
function pinfoPid_(t) {
  var id = demoId_(t), op = CONFIG.OPEN_PARTNERS || {};
  if (!id) return '';
  var pid = op[id] ? id : '';
  if (!pid) for (var p in op) if (op[p] === id) pid = p;
  return pid && pinfoOpen_(pid) ? pid : '';
}
function pinfoOpen_(pid) { return !!(CONFIG.OPEN_PARTNERS || {})[pid] && PINFO_STOP.indexOf(pid) < 0; }
// ログインのリンク（24時間）：提携先ID.期限.署名
function pinfoSession_(pid, now) { var exp = (now || Date.now()) + PINFO_SESSION_H * 3600000; return pid + '.' + exp + '.' + sign_('pinfo-s:' + pid + ':' + exp); }
function pinfoSessionPid_(s, now) {
  var m = String(s || '').match(/^([A-Za-z0-9]+)\.(\d+)\.(.+)$/);
  if (!m || Number(m[2]) < (now || Date.now()) || m[3] !== sign_('pinfo-s:' + m[1] + ':' + m[2])) return '';
  return pinfoOpen_(m[1]) ? m[1] : '';
}
var PINFO_PT_MEMO = null; // 1回の処理の中では提携先シートを1度だけ読む
function pinfoPartner_(pid) { PINFO_PT_MEMO = PINFO_PT_MEMO || partners_(); return PINFO_PT_MEMO.filter(function(x) { return x.id === pid; })[0] || null; }
// ログインのメールを頼む画面。登録のメールに届いたかどうかは、だれにも同じ文で答える（登録のアドレスを探られないように）
function pinfoLogin_(q, msg) {
  var pid = q.t ? pinfoPid_(q.t) : '', pt = pid ? pinfoPartner_(pid) : null;
  if (q.mail === '1') {
    if (!pid) {
      var em = String(q.email || '').trim().toLowerCase();
      if (em) partners_().some(function(x) { if (pinfoOpen_(x.id) && String(x.email || '').trim().toLowerCase() === em) { pid = x.id; pt = x; return true; } return false; });
    }
    if (pt && pt.email) {
      var props = PropertiesService.getScriptProperties(), key = 'PINFO_MAIL_' + pid, last = Number(props.getProperty(key)) || 0;
      if (Date.now() - last > 5 * 60000) {
        props.setProperty(key, String(Date.now()));
        mail_(pt.email, '【' + CONFIG.SERVICE_NAME + '】掲載情報のページのログイン', pt.name + ' さま\n\n掲載情報のページに入るリンクです。' + PINFO_SESSION_H + '時間だけ使えます。ほかの方には渡さないでください。\n\n' +
          linkBase_() + '?a=pinfo&s=' + encodeURIComponent(pinfoSession_(pid)) + '\n\nお心当たりがないときは、このメールは捨ててください。リンクを開かなければ何も変わりません。\n\n' + CONFIG.SERVICE_NAME);
        log_('掲載情報：ログインのメール ' + pid);
      }
    }
    return page_('メールを送りました', '<p>登録のメールアドレスに、ログインのリンクを送りました（登録のアドレスでないときは届きません）。リンクは' + PINFO_SESSION_H + '時間だけ使えます。</p><p class="note">届かないときは、迷惑メールのフォルダもご覧ください。続けて送れるのは5分に1回です。</p>');
  }
  var html = (msg ? '<div class="box">' + esc_(msg) + '</div>' : '') + '<p>提携している会社さまが、写真・特典・設備などを足せるページです。入るときは、登録のメールアドレスにログインのリンクをお送りします（パスワードはいりません）。</p>' +
    '<form method="get" action="' + esc_(linkBase_()) + '" target="_top">' + hidden_('a', 'pinfo') + hidden_('mail', '1') +
    (pt ? hidden_('t', q.t) + '<p><b>' + esc_(pt.name) + '</b> さまの登録のメールアドレスに送ります。</p>' : '<label>登録のメールアドレス<input name="email" type="email" required maxlength="120"></label>') +
    '<button type="submit">ログインのリンクをメールで受け取る</button></form><p class="note">載せられるものの決まりは <a href="' + esc_(CONFIG.SITE_URL.replace(/\/$/, '') + '/partner/listing/') + '">掲載の決まり</a> をご覧ください。</p>';
  return page_('掲載情報のページ', html);
}
// 受け付けたことを会社の登録メールに知らせる（身に覚えのない変更に気づけるように）
function pinfoReceipt_(pid, items) {
  var pt = pinfoPartner_(pid);
  if (!pt || !pt.email || !items.length) return;
  mail_(pt.email, '【' + CONFIG.SERVICE_NAME + '】掲載情報を受け付けました', pt.name + ' さま\n\n掲載情報のページで、次の内容を受け付けました。運営者が確かめてから、お客さまが見るカードに出します。\n\n' +
    items.map(function(x) { return '・' + x; }).join('\n') + '\n\nお心当たりがないときは、このメールにそのまま返信してください。\n\n' + CONFIG.SERVICE_NAME);
}
// 会社名は6時間の控えから（ページを開くたびに提携先シートを全部読まない。Nori 2026-11-15「サイトの読み込みが遅いので早くして」）
function pinfoName_(pid) {
  var c = null, k = 'PINFO_NAME_' + pid, hit = null;
  try { c = CacheService.getScriptCache(); hit = c.get(k); } catch (e) {}
  if (hit) return hit;
  var pt = pinfoPartner_(pid), n = pt ? pt.name : pid;
  try { if (c && pt) c.put(k, n, 21600); } catch (e) {}
  return n;
}
function pinfoUrl_(pid) { return linkBase_() + '?a=pinfo&t=' + encodeURIComponent(demoToken_(pid)); }
function pinfoRows_(pid) {
  var sh = sheet_(SHEET_PINFO);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, PINFO_HEADERS.length).getValues().map(function(v, i) { v.row = i + 2; return v; })
    .filter(function(v) { return !pid || String(v[1]) === String(pid); });
}
function pinfoAdd_(pid, kind, text, data, state) {
  var bad = pinfoCheck_(text), lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = ensureSheet_(SpreadsheetApp.getActive(), SHEET_PINFO, PINFO_HEADERS);
    sh.appendRow([new Date(), pid, pinfoName_(pid), PINFO_KINDS[kind] || kind, text, bad.length ? '× ' + bad.join('・') : '○', state || (bad.length ? '直してください' : '確認待ち'), bad.length ? bad.join('・') + 'が入っています' : '', JSON.stringify(data || {}).slice(0, 45000)]);
    sh.getRange(sh.getLastRow(), 1).setNumberFormat('yyyy/MM/dd HH:mm:ss');
    return sh.getLastRow();
  } finally { lock.releaseLock(); }
}
// 公開してよい掲載情報（候補カード用）。会社ごとに種類ごとの最新の「公開」の行だけ。特典は終わりの日を過ぎたら出さない
function pinfoPublic_() {
  var cache = null, hit = null;
  try { cache = CacheService.getScriptCache(); hit = cache.get('PINFO_PUBLIC'); } catch (e) {}
  if (hit) try { return JSON.parse(hit); } catch (e) {}
  var out = {}, today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
  pinfoRows_('').forEach(function(v) {
    if (v[6] !== '公開' || !pinfoOpen_(String(v[1]))) return;
    var d; try { d = JSON.parse(v[8] || '{}'); } catch (e) { return; }
    var o = out[v[1]] = out[v[1]] || { offers: [], tags: [], note: '', photos: [] };
    if (v[3] === PINFO_KINDS.offer) o.offers = (d.list || []).filter(function(x) { return x.until >= today && !(x.from && x.from > today); }).map(function(x) { return { k: x.k || '', n: x.n || null, t: x.label || String(x.text || '').replace(/（[\d/]+まで）$/, ''), until: Number(x.until.slice(5, 7)) + '/' + Number(x.until.slice(8, 10)) }; });
    else if (v[3] === PINFO_KINDS.equip) o.equip = d.list || [];
    else if (v[3] === PINFO_KINDS.note) o.note = d.text || '';
    else if (v[3] === PINFO_KINDS.photo && d.file && d.kind === PINFO_LOGO) o.logo = 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(d.file) + '&sz=w200';
    else if (v[3] === PINFO_KINDS.photo && d.file && d.kind === PINFO_DRIVER) o.driver = 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(d.file) + '&sz=w400';
    else if (v[3] === PINFO_KINDS.photo && d.file && d.w >= d.h) o.photos.push({ url: 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(d.file) + '&sz=w1200', kind: d.kind });
  });
  Object.keys(out).forEach(function(k) { var o = out[k]; o.tags = o.equip || []; delete o.equip; o.photos = o.photos.slice(-PINFO_PHOTO_MAX).sort(function(a, b) { return (a.kind === '車の外' ? 0 : 1) - (b.kind === '車の外' ? 0 : 1); }); });
  try { if (cache) cache.put('PINFO_PUBLIC', JSON.stringify(out), 600); } catch (e) {}
  return out;
}
function pinfoExtra_(pid) { try { return pinfoPublic_()[pid] || null; } catch (e) { return null; } }
function pinfoReviewUrl_(row, act) { return webUrl_() + '?a=pinfo_ok&r=' + row + '&do=' + act + '&k=' + sign_('pinfo:' + row + ':' + act); }
var PINFO_BACK = ['電話番号・連絡先が入っています', '使えない言い方が入っています', '写真の決まりに合いません', '内容を確かめられませんでした'];
function pinfoNotify_(pid, row, kind, text) {
  notifyAdmin_('掲載情報が届きました：' + pinfoName_(pid) + '（' + (PINFO_KINDS[kind] || kind) + '）',
    pinfoName_(pid) + '（' + pid + '）から掲載情報が届きました。\n\n種類：' + (PINFO_KINDS[kind] || kind) + '\n内容：' + text + '\n\n' +
    '■ 公開してよい → ' + pinfoReviewUrl_(row, 'ok') + '\n' + PINFO_BACK.map(function(b, i) { return '■ 直してください（' + b + '）→ ' + pinfoReviewUrl_(row, 'b' + i); }).join('\n') +
    '\n\n記録：予約シートの「' + SHEET_PINFO + '」タブ（' + row + '行め）');
}
// 運営者のOK／直してください（メールのリンク）
function pinfoReviewPage_(q) {
  var row = Number(q.r), act = String(q['do'] || '');
  if (!row || q.k !== sign_('pinfo:' + row + ':' + act)) return page_('リンクが正しくありません', '<p>運営者に届いたメールのリンクから開いてください。</p>');
  var sh = sheet_(SHEET_PINFO), v = sh.getRange(row, 1, 1, PINFO_HEADERS.length).getValues()[0];
  var ok = act === 'ok', why = ok ? '' : (PINFO_BACK[Number(act.slice(1))] || '');
  sh.getRange(row, 7, 1, 2).setValues([[ok ? '公開' : '直してください', why]]);
  // 写真は公開にしたときだけ、リンクを知っている人が見られるようにする（直してくださいにしたら戻す）
  if (v[3] === PINFO_KINDS.photo) try {
    var f = DriveApp.getFileById(JSON.parse(v[8] || '{}').file);
    if (ok) f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); else f.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  } catch (e) { log_('掲載情報の写真の共有：エラー ' + e); }
  try { CacheService.getScriptCache().remove('PINFO_PUBLIC'); } catch (e) {}
  log_('掲載情報の審査：' + row + '行め ' + v[1] + ' ' + (ok ? '公開' : why));
  return page_(ok ? '公開にしました' : '直してくださいにしました', '<p>' + esc_(v[2]) + '：' + esc_(v[3]) + '</p><p class="note">' + esc_(String(v[4]).slice(0, 200)) + '</p>' +
    (ok ? '<p>10分ほどで、お客さまが見る候補のカードに出ます。</p>' : '<p>会社のページの「審査の状況」に「' + esc_(why) + '」と出ます。</p>'));
}
// カードの見本の番号の印と、大事なところの強調（Nori 2026-11-15「大事なところはわかるように、もじを強調して」「カードのどこが今回の入力でかわるのかも印つけたりして」）
function pinfoMark_(n) { return '<span style="display:inline-flex;align-items:center;justify-content:center;width:1.6em;height:1.6em;border-radius:50%;background:#e2560a;color:#fff;font-size:.8em;font-weight:800;margin-right:6px;vertical-align:.12em">' + n + '</span>'; }
function pinfoEm_(t) { return '<b style="color:#c2410c">' + t + '</b>'; }
function pinfoWhere_(t) { return '<p style="margin:2px 0 8px;font-size:.88rem;color:#3c4043;background:#fff1e6;border-radius:8px;padding:6px 10px">カードの ' + t + '</p>'; }
function pinfoChips_(name, list, picked) {
  return '<div style="display:flex;flex-wrap:wrap;gap:6px 14px">' + list.map(function(x) {
    return '<label style="font-weight:400;margin:4px 0;display:inline-flex;gap:6px;align-items:center"><input type="checkbox" style="width:auto;display:inline;margin:0" name="' + name + '" value="' + esc_(x) + '"' + (picked.indexOf(x) >= 0 ? ' checked' : '') + '>' + esc_(x) + '</label>';
  }).join('') + '</div>';
}
// 反映のラグの説明（Nori 2026-11-15「各種反映は、リアルタイムではなくラグがあることも、書いておいて」）
var PINFO_LAG_HTML = '<b>送った内容は、すぐにはカードに出ません。</b>運営者が確かめてから出します（ふつうは数日のうち）。確かめたあとも、お客さまの画面に出るまで<b>10分ほど</b>かかります。いまの状況は、いちばん下の「審査の状況」で見られます。';
// 運営者の見本の画面で「入力済み」の見え方を見せるための例（実在の会社ではない）
var PINFO_VIEW_KNOWN = { pay: { list: ['現金', 'クレジットカード', 'QRコード決済'] }, cred: { list: ['運送の届出（黒ナンバー）', '動物の賠償保険'], nos: {} } };
function pinfoPre_(t) { return '<span style="display:inline-block;font-size:.78rem;font-weight:700;color:#1e6b34;background:#e6f4ea;border-radius:999px;padding:2px 10px;margin:0 0 6px">✓ ' + esc_(t) + '</span>'; }
function pinfoPick_(o, keys) { var r = {}; keys.forEach(function(k) { if (pinfoNeedNo_(k)) r[k] = String((o || {})[k] || ''); }); return r; }
// 許可・資格のデータをそろえる（前の形は番号が1つ（no）だけだったので、番号の要る最初の項目のものとして読む）
function pinfoCredNos_(c) {
  c = c || {}; var list = c.list || [], nos = {};
  Object.keys(c.nos || {}).forEach(function(k) { nos[k] = c.nos[k]; });
  if (c.no && !c.nos) { var f = list.filter(pinfoNeedNo_)[0]; if (f) nos[f] = c.no; }
  return { list: list, nos: nos, until: c.until || '' };
}
// 許可・資格の選ぶ欄。登録・届出・許可は、選ぶとすぐ下に番号の欄が出る（CSS の :has。古いブラウザでは欄がいつも見える）
function pinfoCredHtml_(list, cur) {
  return '<style>.pcr .pno{margin:2px 0 6px 26px}.pcr:not(:has(input[type=checkbox]:checked)) .pno{display:none}.pcr .pno input:placeholder-shown{border-color:#e2560a}</style><div>' + list.map(function(x) {
    var on = (cur.list || []).indexOf(x) >= 0;
    return '<div class="pcr"><label style="font-weight:400;margin:4px 0;display:inline-flex;gap:6px;align-items:center"><input type="checkbox" style="width:auto;display:inline;margin:0" name="cred" value="' + esc_(x) + '"' + (on ? ' checked' : '') + '>' + esc_(x) + '</label>' +
      (pinfoNeedNo_(x) ? '<div class="pno"><input name="no_' + esc_(x) + '" maxlength="60" placeholder="番号を入れてください" value="' + esc_((cur.nos || {})[x] || '') + '" aria-label="' + esc_(x) + 'の番号"></div>' : '') + '</div>';
  }).join('') + '</div>';
}
function pinfoLatest_(rows, kind) {
  var r = rows.filter(function(v) { return v[3] === PINFO_KINDS[kind] && v[6] !== '直してください'; }).pop();
  try { return r ? JSON.parse(r[8] || '{}') : {}; } catch (e) { return {}; }
}
// 運営者だけが見られる見本（ログインのあとの画面と同じ。何も保存しない・送らない。Nori 2026-11-15「僕だけがアクセスできるやつ」）
// リンクは ?a=pinfo_view&send=1 を開くと運営者のメールに届く（10分に1回まで）。リンクの k は sign_('pinfo-view')
function pinfoViewKey_() { return sign_('pinfo-view'); }
function pinfoViewLink() { Logger.log(linkBase_() + '?a=pinfo_view&k=' + pinfoViewKey_()); } // エディタから実行するとリンクが出る
function pinfoViewPage_(q) {
  if (q.k !== pinfoViewKey_()) {
    if (q.send === '1') {
      var props = PropertiesService.getScriptProperties(), last = Number(props.getProperty('PINFO_VIEW_SENT')) || 0;
      if (Date.now() - last > 10 * 60000) {
        props.setProperty('PINFO_VIEW_SENT', String(Date.now()));
        MailApp.sendEmail({ to: adminEmail_(), name: CONFIG.SERVICE_NAME, subject: '【社内用】事業者の掲載情報の画面（見本）のリンク',
          body: '事業者がログインしたあとの「掲載情報の追加・変更」の画面の見本です。運営者だけが開けます。ほかの人には送らないでください。\n見本なので、送っても何も保存されません。\n\n' + linkBase_() + '?a=pinfo_view&k=' + pinfoViewKey_() + '\n' });
      }
      return page_('リンクを送りました', '<p>運営者のメールに見本のリンクを送りました。</p>');
    }
    return page_('リンクが正しくありません', '<p>運営者に届いたリンクから開いてください。</p>');
  }
  return pinfoPage_(q, true);
}
function pinfoPage_(q, view) {
  var pid = view ? '' : pinfoSessionPid_(q.s);
  if (!view && !pid) return pinfoLogin_(q, q.s ? 'ログインのリンクの期限が切れたか、正しくありません。もう一度メールで受け取ってください。' : '');
  var name = view ? '見本ペットタクシー' : pinfoName_(pid), rows = view ? [] : pinfoRows_(pid), done = [], got = [], errs = [];
  var conf = pinfoConf_(pid), known = view ? PINFO_VIEW_KNOWN : (pinfoKnown_(pid) || {});
  // すでに分かっている内容：前に送っていただいた内容 → なければ公式サイト・提携の申し込みでうかがった内容（Nori 2026-11-15「すでに回答もらってるものは入力済みになってるんだよね？」）
  var base = function(kind) { var l = pinfoLatest_(rows, kind); if (l.list) return { v: l, src: 'sent' }; if (known[kind]) return { v: known[kind], src: 'known' }; return { v: {}, src: '' }; };
  if (q.go === '1' && !view) {
    var arr = function(k) { return [].concat(q[k] || []).map(String).filter(Boolean); };
    // 特典（同時に2つまで・終わりの日は必ず）
    // 特典は1つずつ、数字（%オフ・円オフ）か印（そのほか）と、それぞれの期間（いつから・いつまで）を入れる
    // （Nori 2026-11-15「何%オフの欄、何円オフの欄を作っておいて」「オフとか何円引きはそれぞれ期間入れられるようにして」）
    var offers = [], num = function(k) { return Number(String(q[k] || '').replace(/[^\d]/g, '')) || 0; };
    var today0 = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
    conf.offers.forEach(function(k) {
      var o = PINFO_OFFERS.filter(function(y) { return y.k === k; })[0], n = o.unit ? num(k) : 0, on = o.unit ? !!n : q[k] === '1';
      if (!on) return;
      if (o.unit && (n < o.min || n > o.max)) { errs.push(o.t.replace('{n}', '◯') + 'は' + o.min.toLocaleString() + '〜' + o.max.toLocaleString() + o.unit + 'で入れてください'); return; }
      var from = String(q[k + '_from'] || ''), until = String(q[k + '_until'] || ''), label = o.t.replace('{n}', n ? n.toLocaleString() : '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(until) || until < today0) { errs.push('「' + label + '」の「いつまで」を入れてください'); return; }
      if (from && (!/^\d{4}-\d{2}-\d{2}$/.test(from) || from > until)) { errs.push('「' + label + '」の「いつから」は「いつまで」より前の日にしてください'); return; }
      from = from > today0 ? from : '';
      offers.push({ k: k, n: n || null, from: from, until: until, label: label, text: label + '（' + (from ? from.replace(/-/g, '/') + '〜' : '') + until.replace(/-/g, '/') + 'まで）' });
    });
    var before = { offer: pinfoLatest_(rows, 'offer'), equip: pinfoLatest_(rows, 'equip'), pay: base('pay').v, cred: pinfoCredNos_(base('cred').v), note: pinfoLatest_(rows, 'note') };
    var add = function(kind, text, data) { var r = pinfoAdd_(pid, kind, text, data); pinfoNotify_(pid, r, kind, text); done.push(PINFO_KINDS[kind]); got.push(PINFO_KINDS[kind] + '：' + text); };
    var same = function(a, b) { return JSON.stringify(a || []) === JSON.stringify(b || []); };
    if (!same(offers.map(function(o) { return o.text; }), (before.offer.list || []).map(function(o) { return o.text; })) && (offers.length || (before.offer.list || []).length))
      add('offer', offers.length ? offers.map(function(o) { return o.text; }).join('／') : '（特典をやめる）', { list: offers });
    ['equip', 'pay'].forEach(function(k) { var v = arr(k); if (!same(v, before[k].list)) add(k, v.join('・') || '（なし）', { list: v }); });
    // 許可・資格：登録・届出・許可は、選んだ項目ごとに番号が要る（資格・保険は番号なし）
    var cred = arr('cred'), nos = {}, credUntil = String(q.cred_until || '');
    cred.forEach(function(c) { if (pinfoNeedNo_(c)) nos[c] = String(q['no_' + c] || '').trim().slice(0, 60); });
    var noMiss = cred.filter(function(c) { return pinfoNeedNo_(c) && !nos[c]; });
    if (!same(cred, before.cred.list) || JSON.stringify(nos) !== JSON.stringify(pinfoPick_(before.cred.nos, cred)) || credUntil !== (before.cred.until || ''))
      if (noMiss.length) errs.push(noMiss.map(function(c) { return '「' + c + '」の番号'; }).join('・') + 'を入れてください（許可・資格は、まだ受け付けていません）');
      else if (cred.length) add('cred', cred.map(function(c) { return c + (nos[c] ? '（' + nos[c] + '）' : ''); }).join('・') + (credUntil ? '／有効期限 ' + credUntil : ''), { list: cred, nos: nos, until: credUntil });
    var note = String(q.note || '').trim().slice(0, PINFO_NOTE_MAX);
    if (note !== (before.note.text || '')) add('note', note || '（ひとことを消す）', { text: note });
    pinfoReceipt_(pid, got);
    rows = pinfoRows_(pid);
  }
  var bPay = base('pay'), bCred = base('cred');
  var cur = { offer: pinfoLatest_(rows, 'offer').list || [], equip: pinfoLatest_(rows, 'equip').list || [], pay: bPay.v.list || [], cred: pinfoCredNos_(bCred.v), note: pinfoLatest_(rows, 'note').text || '' };
  // 送ったときに番号が足りなかった項目は、入れた番号を残して見せる
  if (errs.length && q.go === '1') { cur.cred = { list: [].concat(q.cred || []).map(String), nos: {}, until: String(q.cred_until || '') }; cur.cred.list.forEach(function(c) { cur.cred.nos[c] = String(q['no_' + c] || ''); }); }
  var credList = conf.cred.concat((cur.cred.list || []).filter(function(c) { return conf.cred.indexOf(c) < 0; }));
  var pre = function(b) { return b.src === 'known' ? pinfoPre_('入力済み（公式サイト・申し込みより）') : b.src === 'sent' ? pinfoPre_('入力済み（前に送っていただいた内容）') : ''; };
  var photos = rows.filter(function(v) { var d = {}; try { d = JSON.parse(v[8] || '{}'); } catch (e) {} return v[3] === PINFO_KINDS.photo && v[6] !== '直してください' && v[6] !== '取り下げ' && d.kind !== PINFO_LOGO; });
  var html = '<p>' + esc_(name) + ' さま</p><p>お客さまが見る候補のカードに、写真・特典・ひとことを足せます。<b>写真と特典がある会社は、お客さまに選ばれやすくなります。</b>受け付けた内容は、登録のメールアドレスにもお知らせします。載せられるものの決まりは <a href="' + esc_(CONFIG.SITE_URL.replace(/\/$/, '') + conf.rules) + '">掲載の決まり</a> をご覧ください。</p>' +
    '<div class="box" style="font-size:.92rem">' + PINFO_LAG_HTML + '</div>' +
    ((bPay.src || bCred.src || rows.length) ? '<div class="box" style="font-size:.92rem">' + pinfoPre_('入力済み') + ' の印がある項目は、' + (rows.length ? '前に送っていただいた内容' : '') + (rows.length && (bPay.src === 'known' || bCred.src === 'known') ? 'や、' : '') + ((bPay.src === 'known' || bCred.src === 'known') ? '公式サイト・提携の申し込みでうかがった内容' : '') + 'を、はじめから入れてあります。' + pinfoEm_('変わっていなければ、そのままで大丈夫です。') + '違うところだけ直してください。</div>' : '') +
    (view ? '<div class="box"><b>運営者だけが見られる見本です。</b>事業者がログインしたあとの画面と同じですが、送っても何も保存されず、どこにも届きません。</div>' : '') +
    (q.go === '1' && view ? '<div class="box">見本なので、保存していません。</div>' : '') +
    (q.go === '1' && !view && errs.length ? '<div class="box" style="border-color:#c5221f;color:#c5221f"><b>' + esc_(errs.join('。')) + '。</b></div>' : '') +
    (q.go === '1' && !view ? '<div class="box">' + (done.length ? esc_(done.join('、')) + ' を受け付けました。運営者が確かめてから、カードに出します（すぐには出ません）。' : errs.length ? 'ほかに変わったところはありませんでした。' : '変わったところはありませんでした。') + '</div>' : '');
  // カードの見え方の見本（写真・特典・運転手を入れたとき。画像は見本用に作ったもので、実在の会社・人ではない。Nori 2026-11-15）
  html +=
    '<h2>お客さまに見えるカード（見本）</h2><p class="note">この画面で入れたものは、カードの' + pinfoMark_('1') + '〜' + pinfoMark_('5') + 'の場所に出ます（見本の会社です）。下の項目にも同じ番号を付けています。</p>' +
    '<img src="' + esc_(CONFIG.SITE_URL.replace(/\/$/, '') + conf.sample) + '" decoding="async" alt=""写真・特典・運転手の写真が入った候補のカードの見本。1が写真、2が運転手の写真、3が特典、4が設備、5がひとこと" width="390" style="display:block;width:100%;max-width:390px;height:auto;margin:8px 0 16px;border-radius:14px;box-shadow:0 1px 6px rgba(0,0,0,.12)">';
  // 写真（/go/ のページが data-pinfo-up を見て、縮めてから送る）
  html += '<h2>' + pinfoMark_('1') + '写真（' + photos.length + '／' + PINFO_PHOTO_MAX + '枚）・' + pinfoMark_('2') + '運転手</h2>' + pinfoWhere_(pinfoMark_('1') + '料金の右の写真（横にスワイプで次の写真）と、' + pinfoMark_('2') + '社名の横の丸（「写真の種類」で「運転手」を選んだ写真）が変わります。「ロゴ」を選ぶと、社名の横に会社のロゴが小さく出ます。') +
    '<p class="note">' + pinfoEm_('スマホで撮った写真を、そのまま選んでください。') + '大きさや形はこちらで合わせます。選ぶと、カードに出る形の見本が出るので、つまみで位置を直してから送れます。</p>' +
    '<div class="box" style="font-size:.9rem"><b>スマホでの撮り方</b><ul style="margin:6px 0 0;padding-left:1.2em">' +
    '<li>車・車の中・お店は、<b>スマホを横向き</b>にして撮る。車は全体が入るように少し離れて。</li>' +
    '<li>1枚めは「車の外」がおすすめ（カードの最初に出ます）。</li>' +
    '<li>昼の明るい場所で。うしろにほかの車・人・看板が入らないように。</li>' +
    // ナンバーは写ってよい（ふわふわ 2026-11-15 の提案。黒・緑ナンバーが信頼の印になる）
    '<li>車の外の写真は、ナンバープレートが写っていてかまいません（黒・緑のナンバーは、きちんと届け出た車だと伝わります）。' + pinfoEm_('電話番号は写らないように。') + '文字やスタンプは入れない。</li>' +
    '<li>「運転手」は<b>スマホは縦のまま</b>、顔が真ん中、胸から上。明るい場所で（会社名の横に丸く出ます。' + pinfoEm_('写っている方ご本人の了解が必要です') + '）。</li>' +
    '<li>「ロゴ」は会社のロゴの画像（ホームページや名刺に使っているもの）。白い四角の中に収めて、社名の横に小さく出ます。写真の枚数には数えません。</li>' +
    '<li>運転手のほかは、人の顔が写らないように。' + pinfoEm_('ご自身で撮った実際の写真だけ') + 'にしてください。</li></ul></div>' +
    (photos.length < PINFO_PHOTO_MAX ? '<div data-pinfo-up data-t="' + esc_(view ? '' : q.s) + '"' + (view ? ' data-view="1"' : '') + ' class="box"><label>写真の種類<select data-kind>' + conf.photoKinds.map(function(k) { return '<option>' + esc_(k) + '</option>'; }).join('') + '</select></label>' +
      '<label>写真を選ぶ<input type="file" accept="image/jpeg,image/png,image/heic,image/webp"></label>' +
      '<label style="font-weight:400;display:flex;gap:6px;align-items:center"><input type="checkbox" data-rights style="width:auto;display:inline;margin:0">自分（自社）で撮った写真で、載せる権利があります</label>' +
      '<button type="button" class="gray">この写真を送る</button><p class="note up-msg"></p></div>' : '<p class="note">いまは5枚そろっています。</p>');
  // そのほかの項目（ボタンで選ぶ）
  html += '<form method="get" action="' + esc_(linkBase_()) + '" target="_top">' + (view ? hidden_('a', 'pinfo_view') + hidden_('k', q.k) : hidden_('a', 'pinfo') + hidden_('s', q.s)) + hidden_('go', '1') +
    '<h2>' + pinfoMark_('3') + '特典</h2>' + pinfoWhere_(pinfoMark_('3') + 'もとの料金に線が引かれて割引後の料金が並び、その下に「10%オフ　11/30まで」のように出ます。') +
    '<p class="note">' + pinfoEm_('このサイトから問い合わせたお客さまだけ') + 'の特典です。' + pinfoEm_('お返事の確定料金に特典を入れてから') + 'お送りください。使う特典に数字を入れるか印を付けて、' + pinfoEm_('それぞれ期間') + 'を入れてください。「いつまで」を過ぎると自動で消えます。</p>';
  var curK = function(k) { return cur.offer.filter(function(o) { return o.k === k; })[0] || {}; };
  html += conf.offers.map(function(k) {
    var o = PINFO_OFFERS.filter(function(y) { return y.k === k; })[0], c = curK(k);
    var head = o.unit
      ? '<div style="display:flex;align-items:center;gap:8px"><input name="' + k + '" inputmode="numeric" placeholder="' + (o.unit === '%' ? '10' : '500') + '" value="' + esc_(c.n || '') + '" style="width:6.5em;display:inline-block;margin:0"><b style="white-space:nowrap">' + esc_(o.t.replace('{n}', '')) + '</b><span class="note" style="white-space:nowrap">（' + o.min.toLocaleString() + '〜' + o.max.toLocaleString() + o.unit + '）</span></div>'
      : '<label style="margin:0;display:flex;gap:8px;align-items:center"><input type="checkbox" name="' + k + '" value="1"' + (c.k ? ' checked' : '') + ' style="width:auto;display:inline;margin:0"><b>' + esc_(o.t) + '</b></label>';
    return '<div class="pt">' + head + '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:6px"><label style="font-weight:400;flex:1;min-width:8.5em;margin:0;font-size:.9rem">いつから（空ならすぐ）<input type="date" name="' + k + '_from" value="' + esc_(c.from || '') + '"></label>' +
      '<label style="font-weight:400;flex:1;min-width:8.5em;margin:0;font-size:.9rem">いつまで<input type="date" name="' + k + '_until" value="' + esc_(c.until || '') + '"></label></div></div>';
  }).join('');
  html += '<h2>' + pinfoMark_('4') + '設備・できること</h2>' + pinfoWhere_(pinfoMark_('4') + '特長のタグ（小さな札）に出ます。') + pinfoChips_('equip', conf.equip, cur.equip) +
    '<h2>' + pinfoMark_('5') + 'ひとこと（' + PINFO_NOTE_MAX + '字まで）</h2>' + pinfoWhere_(pinfoMark_('5') + 'いちばん下に「会社から：…」で出ます。') + '<p class="note">' + pinfoEm_('電話番号・URL・SNS・「最安」「No.1」などは載せられません。') + '</p><input name="note" maxlength="' + PINFO_NOTE_MAX + '" value="' + esc_(cur.note) + '">' +
    '<h2 style="margin-top:28px">運営者へのお知らせ</h2><p class="note">' + pinfoEm_('ここはカードに自動では出ません。') + '運営者が確かめてから、表示を直します（数日かかることがあります）。一緒に乗れる人数・頭数・お迎えの範囲・営業時間が変わったときは、運営者にメールでお知らせください。</p>' +
    '<h3>お支払い方法</h3>' + pre(bPay) + pinfoChips_('pay', conf.pay, cur.pay) +
    '<h3>許可・資格・保険</h3>' + pre(bCred) + '<p class="note">' + pinfoEm_('動物取扱業の登録とタクシー事業の許可は、選ぶと番号の欄が出ます。それぞれの番号を入れてください。') + '黒ナンバーの運送の届出・資格・保険は番号はいりません。</p>' + pinfoCredHtml_(credList, cur.cred) +
    '<label style="font-weight:400">動物取扱業の登録の有効期限（あれば）<input type="date" name="cred_until" value="' + esc_(cur.cred.until || '') + '"></label>' +
    '<button type="submit">確認して送る</button></form>';
  // 審査の状況
  html += '<h2>審査の状況</h2>' + (rows.length ? '<div class="box">' + rows.slice(-12).reverse().map(function(v) {
    var c = v[6] === '公開' ? '#1e8e3e' : v[6] === '直してください' ? '#c5221f' : '#b06000';
    return '<div style="border-bottom:1px solid #eee5dc;padding:6px 0"><div>' + esc_(v[3]) + '：' + esc_(String(v[4]).slice(0, 40)) + '</div><div style="color:' + c + ';font-weight:700;font-size:.9rem">' + esc_(v[6]) + (v[7] ? '（' + esc_(v[7]) + '）' : '') + '</div></div>';
  }).join('') + '</div>' : '<p class="note">まだ何も送られていません。</p>');
  return page_('掲載情報の追加・変更', html);
}
// 写真を受け取る（/go/ のページから POST kind=pinfo_photo。縮めてJPEGにしたもの＝位置の情報などは消えている）
function pinfoPhoto_(p) {
  var pid = pinfoSessionPid_(p.t);
  if (!pid) return { ok: false, error: 'ログインの期限が切れました。もう一度メールで受け取ってください' };
  if (p.rights !== '1') return { ok: false, error: '「載せる権利があります」にチェックしてください' };
  var kind = PINFO_PHOTO_KINDS.indexOf(p.photo_kind) >= 0 ? p.photo_kind : PINFO_PHOTO_KINDS[0];
  var w = Number(p.w) || 0, h = Number(p.h) || 0;
  if (kind === PINFO_LOGO) {
    // ロゴはページが白い正方形（600×600）に収めて送る
    if (Math.abs(w / h - 1) > 0.02) return { ok: false, error: 'ロゴの形が合いません。ページを開き直してから、もう一度お送りください' };
  } else if (kind === PINFO_DRIVER) {
    // 運転手は正方形（ページが切り抜く）。写っている方ご本人の了解が要る
    if (p.consent !== '1') return { ok: false, error: '「写っている方ご本人の了解があります」にチェックしてください' };
    if (Math.abs(w / h - 1) > 0.02) return { ok: false, error: '運転手の写真は正方形にしてお送りください。ページを開き直してから、もう一度お送りください' };
    if (w < PINFO_PHOTO_MIN_PX / 2) return { ok: false, error: '写真が小さいので使えません。スマホのカメラで撮った元の写真を選んでください' };
  } else
  // ページが横3：縦2に切り抜いて送る（カードの枠と同じ）。w・h は切り抜いた大きさ
  if (w < PINFO_PHOTO_MIN_PX || h < PINFO_PHOTO_MIN_PX * 2 / 3) return { ok: false, error: '写真が小さいので使えません。スマホのカメラで撮った元の写真を選んでください' };
  if (Math.abs(w / h - 1.5) > 0.02) return { ok: false, error: '写真の形が合いません。ページを開き直してから、もう一度お送りください' };
  var mine = pinfoRows_(pid).filter(function(v) { return v[3] === PINFO_KINDS.photo; });
  var n = mine.filter(function(v) { var d = {}; try { d = JSON.parse(v[8] || '{}'); } catch (e) {} return v[6] !== '直してください' && v[6] !== '取り下げ' && d.kind !== PINFO_LOGO; }).length;
  if (kind === PINFO_LOGO) n = 0;
  if (n >= PINFO_PHOTO_MAX) return { ok: false, error: '写真は' + PINFO_PHOTO_MAX + '枚までです' };
  var today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
  if (mine.filter(function(v) { return new Date(new Date(v[0]).getTime() + 9 * 3600000).toISOString().slice(0, 10) === today; }).length >= PINFO_PHOTO_DAY)
    return { ok: false, error: '写真を送れるのは1日' + PINFO_PHOTO_DAY + '枚までです。あしたもう一度お試しください' };
  var m = String(p.data || '').match(/^data:image\/jpeg;base64,(.+)$/);
  if (!m || m[1].length > 4 * 1024 * 1024) return { ok: false, error: '写真を読み込めませんでした' };
  var props = PropertiesService.getScriptProperties(), fid = props.getProperty('PINFO_FOLDER'), folder;
  try { folder = fid ? DriveApp.getFolderById(fid) : null; } catch (e) { folder = null; }
  if (!folder) { folder = DriveApp.createFolder('掲載情報の写真（会社から）'); props.setProperty('PINFO_FOLDER', folder.getId()); }
  var file = folder.createFile(Utilities.newBlob(Utilities.base64Decode(m[1]), 'image/jpeg', pid + '-' + Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyyMMdd-HHmmss') + '.jpg'));
  var text = kind + '（' + w + '×' + h + '） ' + file.getUrl();
  var row = pinfoAdd_(pid, 'photo', kind + '（' + w + '×' + h + '）', { kind: kind, file: file.getId(), w: w, h: h, horiz: w >= h });
  pinfoNotify_(pid, row, 'photo', text + (w < h ? '\n※縦長の写真です（横長をお願いしています）' : ''));
  pinfoReceipt_(pid, ['写真：' + kind]);
  return { ok: true, n: n + 1 };
}

/* ───────── 提携規約への同意（a=agree。Nori 2026-11-09「サイト上でクリックして」「logをちゃんと取っておいて」） ───────── */
// 提携規約の版（gen_areas.py が partner_terms.py から書き込む。改定日と本文の指紋）
/*PTERMS_VER*/var PTERMS_VER = {"revised": "2026年11月16日", "hash": "c205cf6587c7"};/*/PTERMS_VER*/
var AGREE_HEADERS = ['同意した日時', '提携先ID', '会社名', '同意した方のお名前', '役職・担当', '規約の改定日', '規約の版の番号', '規約のURL', '受け付けた画面'];
function agreeUrl_(pid) { return linkBase_() + '?a=agree&p=' + encodeURIComponent(pid) + '&k=' + sign_('agree:' + pid); }
function agreeRows_(pid) {
  var sh = sheet_(SHEET_AGREE);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, AGREE_HEADERS.length).getValues().filter(function(v) { return String(v[1]) === String(pid); });
}
function agreePage_(q) {
  if (!q.p || q.k !== sign_('agree:' + q.p)) return page_('リンクが正しくありません', '<p>お手数ですが、届いたメールのリンクからもう一度開いてください。</p>');
  var pt = partnerById_(q.p);
  if (!pt) return page_('見つかりません', '<p>このリンクの会社が見つかりませんでした。お手数ですが、メールでお知らせください。</p>');
  var termsUrl = CONFIG.SITE_URL.replace(/\/$/, '') + '/partner/terms/';
  var ver = PTERMS_VER.revised + ' 改定（版の番号 ' + PTERMS_VER.hash + '）';
  var done = agreeRows_(q.p).filter(function(v) { return String(v[6]) === PTERMS_VER.hash; })[0];
  var when = function(d) { return Utilities.formatDate(new Date(d), TZ, 'yyyy年M月d日 H:mm'); };
  if (done) return page_('提携規約に同意済みです', '<p>' + esc_(pt.name) + ' さまは、この版の提携規約に同意いただいています。</p>' +
    '<div class="box">同意した日時：' + esc_(when(done[0])) + '<br>同意した方：' + esc_(done[3]) + '<br>規約：' + esc_(ver) + '</div>' +
    '<p><a href="' + esc_(termsUrl) + '" target="_blank">提携規約を見る</a></p>');
  if (q.go === '1') {
    var name = String(q.name || '').trim().slice(0, 60), role = String(q.role || '').trim().slice(0, 60);
    if (!name || q.ok !== '1' || q.v !== PTERMS_VER.hash) {
      if (q.v && q.v !== PTERMS_VER.hash) return page_('規約が新しくなりました', '<p>ページを開いたあとに提携規約が改定されました。お手数ですが、もう一度このリンクを開いて、新しい規約をご確認ください。</p>');
      q.err = 1;
    } else {
      var lock = LockService.getScriptLock();
      lock.waitLock(20000);
      try {
        var sh = ensureSheet_(SpreadsheetApp.getActive(), SHEET_AGREE, AGREE_HEADERS);
        var now = new Date();
        sh.appendRow([now, pt.id, pt.name, name, role, PTERMS_VER.revised, PTERMS_VER.hash, termsUrl, JSON_PAGE ? 'サイトの画面' : '直接のリンク']);
        sh.getRange(sh.getLastRow(), 1).setNumberFormat('yyyy/MM/dd HH:mm:ss');
      } finally { lock.releaseLock(); }
      log_('規約の同意：' + pt.id + ' ' + pt.name + ' ' + name + ' 版 ' + PTERMS_VER.hash);
      notifyAdmin_('提携規約に同意がありました：' + pt.name, pt.name + '（' + pt.id + '）が提携規約に同意しました。\n同意した方：' + name + (role ? '（' + role + '）' : '') +
        '\n規約：' + ver + '\n記録：予約シートの「' + SHEET_AGREE + '」タブ' + (isOpen_(pt.id) ? '' : '\n\n問い合わせの受け付けを始めるのは、運営者が確かめてからです。'));
      return page_('提携規約への同意を受け付けました', '<p>' + esc_(pt.name) + ' さま、ありがとうございます。提携規約への同意を記録しました。</p>' +
        '<div class="box">同意した日時：' + esc_(when(now)) + '<br>同意した方：' + esc_(name) + (role ? '（' + esc_(role) + '）' : '') + '<br>規約：' + esc_(ver) + '</div>' +
        '<p>このページは控えとして保存しておいてください。規約はいつでも <a href="' + esc_(termsUrl) + '" target="_blank">提携規約のページ</a> で見られます。</p>');
    }
  }
  var old = agreeRows_(q.p).slice(-1)[0];
  return page_('提携規約への同意', '<p>' + esc_(pt.name) + ' さま、提携のお申し込みありがとうございます。<br>次の提携規約をお読みいただき、内容に同意いただける場合は、下の「提携規約に同意する」を押してください。</p>' +
    '<div class="box"><b>提携規約</b>（' + esc_(ver) + '）<br><a href="' + esc_(termsUrl) + '" target="_blank">提携規約の全文を開く ↗</a></div>' +
    (old ? '<p class="note">前の版（' + esc_(old[5]) + ' 改定）には ' + esc_(when(old[0])) + ' に同意いただいています。規約が改定されたので、新しい版をご確認ください。</p>' : '') +
    (q.err ? '<p style="color:#c0392b;font-weight:700">お名前を入れて、「同意します」にチェックしてください。</p>' : '') +
    '<form method="get" action="' + esc_(linkBase_()) + '" target="_top">' + hidden_('a', 'agree') + hidden_('p', q.p) + hidden_('k', q.k) + hidden_('go', '1') + hidden_('v', PTERMS_VER.hash) +
    '<label>同意される方のお名前（必須）<input name="name" required maxlength="60" value="' + esc_(q.name || '') + '"></label>' +
    '<label>役職・担当（任意）<input name="role" maxlength="60" value="' + esc_(q.role || '') + '"></label>' +
    '<label style="display:flex;gap:8px;align-items:flex-start;font-weight:600"><input type="checkbox" name="ok" value="1" required style="width:auto;margin-top:6px">' +
    '<span>' + esc_(pt.name) + ' として、提携規約（' + esc_(ver) + '）を読み、同意します。</span></label>' +
    '<button type="submit">提携規約に同意する</button></form>' +
    '<p class="note">押すと、同意した日時・お名前・規約の版を当サイトの記録に残します。' + (isOpen_(pt.id) ? 'お問い合わせの受け付けはすでに始まっています。' : '同意しただけでは、まだお問い合わせは届きません。受け付けの開始は、あらためてメールでお知らせします。') + '</p>');
}
// 同意のページのリンクを「同意のリンク」タブに書き出す（スクリプトの画面で1回動かす。何も送らない）
function makeAgreeLinks() {
  var sh = ensureSheet_(SpreadsheetApp.getActive(), '同意のリンク', ['提携先ID', '会社名', '同意のページのリンク', '同意した版']);
  var rows = partners_().filter(function(pt) { return pt.id; }).map(function(pt) {
    var last = agreeRows_(pt.id).slice(-1)[0];
    return [pt.id, pt.name, agreeUrl_(pt.id), last ? last[5] + '（' + last[6] + '）' : ''];
  });
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 4).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, 4).setValues(rows);
  return rows.length;
}

/* ───────── 社内用：全国の事業者一覧（a=dash） ───────── */
// 各社の公式サイトで調べた一覧を表で見せる。リンク（k=sign_('dash')）を知っている人だけが開ける。
// 口コミの星と件数は規約で保存できないので、押したときだけ地図サービスから取り寄せる（場所のIDだけ覚える）

function dashKey_() { return sign_('dash'); }
function dashLink() { Logger.log(CONFIG.WEB_APP_URL + '?a=dash&k=' + dashKey_()); } // エディタから実行するとリンクが出る

// 一覧のデータは別のファイル DashData.gs の DASH_DATA（公開リポジトリには置かない。Noriさんの Mac の ~/pet-taxi-gas にだけある）
function dashRows_() { return typeof DASH_DATA === 'undefined' ? [] : DASH_DATA; }

function dashPage_(q) {
  if (q.k !== dashKey_()) {
    if (q.send === '1') {
      var props = PropertiesService.getScriptProperties(), last = Number(props.getProperty('DASH_LINK_SENT')) || 0;
      if (Date.now() - last > 10 * 60000) {
        props.setProperty('DASH_LINK_SENT', String(Date.now()));
        var link = CONFIG.WEB_APP_URL + '?a=dash&k=' + dashKey_();
        [adminEmail_(), Session.getEffectiveUser().getEmail()].filter(function(m, i, a) { return m && a.indexOf(m) === i; }).forEach(function(m) {
          MailApp.sendEmail({ to: m, name: CONFIG.SERVICE_NAME, subject: '【社内用】全国の事業者一覧のリンク',
            body: '社内用の事業者一覧のリンクです。ほかの人には送らないでください。\n\n' + link + '\n' });
        });
      }
      return page_('リンクを送りました', '<p>運営者のメールに一覧のリンクを送りました。</p>');
    }
    return page_('リンクが正しくありません', '<p>運営者に届いたリンクから開いてください。</p>');
  }
  var data = JSON.stringify(dashRows_()).replace(/</g, '\\u003c');
  var html = '<!doctype html><html><head><meta charset="utf-8"><base target="_blank"><style>' + DASH_CSS + '</style></head><body>' +
    DASH_BODY + '<script>var DASH=' + data + ',DASH_KEY=' + JSON.stringify(q.k) + ';' + DASH_JS + '</script></body></html>';
  return HtmlService.createHtmlOutput(html).setTitle('全国ペットタクシー事業者一覧（社内用）')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// 一覧の「星を見る」から呼ばれる（google.script.run）。ids は最大20社
function dashScores(k, ids) {
  if (k !== dashKey_()) return { ok: false, error: 'key' };
  var rows = dashRows_(), out = {};
  [].concat(ids || []).slice(0, 20).forEach(function(id) {
    var r = rows.filter(function(x) { return x.id === id; })[0];
    if (!r) return;
    try { out[id] = dashPlace_(r); } catch (e) { log_('一覧の口コミ：エラー ' + id + ' ' + e); out[id] = { error: 'failed' }; }
  });
  return { ok: true, scores: out };
}

function dashPlace_(r) {
  var props = PropertiesService.getScriptProperties(), apiKey = props.getProperty('PLACES_API_KEY');
  var query = r.review_q || r.name;
  if (!apiKey || !query) return { error: 'unavailable' };
  var idKey = 'PLACE_ID_D_' + r.id + '_' + query, placeId = props.getProperty(idKey);
  if (placeId === '-') return { error: 'notfound' };
  if (!placeId) {
    var found = JSON.parse(UrlFetchApp.fetch('https://places.googleapis.com/v1/places:searchText', {
      method:'post', contentType:'application/json', muteHttpExceptions:true,
      headers:{'X-Goog-Api-Key':apiKey,'X-Goog-FieldMask':'places.id,places.displayName'},
      payload:JSON.stringify({textQuery:query,languageCode:'ja',regionCode:'JP'})
    }).getContentText());
    var norm = function(t) { return String(t).normalize('NFKC').replace(/\s/g, '').toLowerCase(); };
    var words = String(r.review_name || '').split(/[\s、,]+/).filter(String);
    var hit = (found.places || []).filter(function(x) {
      var n = norm((x.displayName || {}).text || '');
      return words.length > 0 && words.every(function(w) { return n.indexOf(norm(w)) >= 0; });
    })[0];
    placeId = hit ? hit.id : '-';
    props.setProperty(idKey, placeId);
    if (placeId === '-') return { error: 'notfound' };
  }
  var ym = Utilities.formatDate(new Date(), TZ, 'yyyyMM');
  var month = 'REVIEW_COUNT_' + ym, used = Number(props.getProperty(month)) || 0;
  var dashMonth = 'REVIEW_DASH_COUNT_' + ym, dashUsed = Number(props.getProperty(dashMonth)) || 0;
  if (used >= CONFIG.REVIEW_MONTHLY_LIMIT || dashUsed >= CONFIG.REVIEW_DASH_MONTHLY_LIMIT) return { error: 'limit' };
  props.setProperty(month, String(used + 1));
  props.setProperty(dashMonth, String(dashUsed + 1));
  var res = UrlFetchApp.fetch('https://places.googleapis.com/v1/places/' + encodeURIComponent(placeId) + '?languageCode=ja', {
    muteHttpExceptions:true, headers:{'X-Goog-Api-Key':apiKey,'X-Goog-FieldMask':'displayName,rating,userRatingCount,googleMapsUri'}
  });
  if (res.getResponseCode() !== 200) return { error: 'failed' };
  var v = JSON.parse(res.getContentText());
  return { rating: v.rating || 0, count: Number(v.userRatingCount) || 0, place: (v.displayName || {}).text || '', url: v.googleMapsUri || '' };
}

var DASH_CSS = 'body{font-family:-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;background:#f6f4f1;color:#1d1b19;margin:0;padding:20px 16px;line-height:1.5;font-size:14px}' +
  'h1{font-size:1.35rem;margin:0 0 4px;font-weight:600}.lede{color:#5f5a54;margin:0 0 14px;max-width:72ch}' +
  '.ctl{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin:0 0 10px}.ctl label{font-size:.85rem;color:#5f5a54;display:inline-flex;gap:6px;align-items:center}' +
  'select,input[type=search]{font:inherit;padding:6px 8px;border:1px solid #d9d2c9;border-radius:8px;background:#fff}' +
  'button{font:inherit;font-size:.85rem;padding:6px 12px;border:1px solid #d9d2c9;border-radius:999px;background:#fff;cursor:pointer}button.on{background:#1d1b19;color:#fff;border-color:#1d1b19}button:disabled{opacity:.5;cursor:default}' +
  '.wrap{overflow:auto;max-height:78vh;border:1px solid #e3ddd5;border-radius:10px;background:#fff}' +
  'table{border-collapse:separate;border-spacing:0;font-size:.82rem}th,td{text-align:left;vertical-align:top;padding:6px 8px;border-bottom:1px solid #eee8e1;min-width:9rem;max-width:18rem}' +
  'th{position:sticky;top:0;background:#fbf9f7;z-index:2;white-space:nowrap;font-weight:600}th:nth-child(2),td:nth-child(2){position:sticky;left:0;background:#fff;z-index:1;border-right:1px solid #eee8e1}th:nth-child(2){z-index:3;background:#fbf9f7}' +
  'td:first-child,th:first-child{min-width:5rem}a{color:inherit}.unk{color:#9a938b}.star{color:#b86e00;font-weight:600}.src{font-size:.75rem;color:#7a736b}' +
  '.hide-fare .g-fare,.hide-service .g-service,.hide-company .g-company{display:none}.note{font-size:.78rem;color:#6f6862;max-width:80ch;margin:10px 0 0}.msg{font-size:.82rem;color:#6f6862}';

var DASH_BODY = '<h1>全国ペットタクシー事業者一覧</h1><p class="lede">社内用です。各社の公式サイトに書いてあることだけを載せ、書いていないことは「不明」にしています。料金は各社サイトの表示どおりで、確定料金ではありません。</p>' +
  '<div class="ctl"><label>都道府県 <select id="pref"></select></label><label>さがす <input id="q" type="search" placeholder="名前・地域・メモ"></label>' +
  '<label>並び順 <select id="sort"><option value="pref">都道府県順</option><option value="fare">5kmの料金が安い順</option><option value="trust">信頼度が高い順</option></select></label>' +
  '<label><input id="emg" type="checkbox"> 緊急に対応だけ</label><label><input id="fare" type="checkbox"> 5kmの料金がわかる会社だけ</label></div>' +
  '<div class="ctl"><span class="msg">表示する列：</span><button class="on" data-g="fare">料金</button><button class="on" data-g="service">サービス</button><button class="on" data-g="company">会社・許可・出典</button>' +
  '<button id="bulk">表示中の会社の星をまとめて見る（最大20社）</button><span class="msg" id="count"></span></div>' +
  '<div class="wrap" id="wrap"><table><thead><tr id="head"></tr></thead><tbody id="body"></tbody></table></div>' +
  '<p class="note">口コミの星と件数は、押したときに地図サービスから取り寄せます（規約で保存できないため、ページを開き直すと消えます）。月' + CONFIG.REVIEW_DASH_MONTHLY_LIMIT + '回まで。違う場所を拾わないよう、地図での名前が会社名と合うときだけ出し、地図での名前も一緒に表示します。信頼度は提携先シートの5点採点（緑4〜5・黄2〜3・赤は閉鎖や停止、「—」は未採点）です。</p>';

var DASH_JS = String(function() {
  var COLS = [['pref','都道府県'],['name','名前（公式サイト）'],['area','対応エリア'],['ch','受付方法'],['gbp','口コミ（Google Maps）'],
    ['km5','5kmの料金','fare'],['perkm','1kmあたり','fare'],['pick','迎車・送迎代','fare'],['wait','待機代','fare'],['cancel','キャンセルポリシー','fare'],['rt_cancel','往復の帰りだけキャンセル','fare'],['night','夜間・早朝の割増','fare'],['night_span','割増のまたぎ方','fare'],['toll','高速・駐車場','fare'],['extra_fees','書いていない料金','fare'],['pay','お支払い','fare'],['pay_timing','支払いの時期','fare'],['rt_fare','往復の料金（待つ／迎え直し）','fare'],['rt_pay','往復の支払い','fare'],
    ['hours','営業時間','service'],['emg','緊急搬送','service'],['hotel','ホテル・サロン送迎だけか','service'],['care','介護サポート','service'],['cage','ケージ','service'],['cap','乗車キャパ','service'],['large_dog','大型犬（kg・頭数）','service'],['pet_only','ペットだけの乗車','service'],['ride','飼い主の同乗','service'],['animals','乗せられる動物','service'],['lead','予約の期限','service'],
    ['staff','従業員数','company'],['cars','車両（台数・車種）','company'],['op','運営会社・所在地','company'],['lic','許可・ナンバー','company'],['ins','保険','company'],['trust','信頼度（5点）','company'],['partner','うちとの関係','company'],['reply','返事の速さ（問い合わせ）','company'],['note','メモ','company'],['src','出典','company'],['checked','確認日','company']];
  var ORDER = ['東京都','神奈川県','埼玉県','千葉県','茨城県','栃木県','群馬県','北海道','青森県','岩手県','宮城県','秋田県','山形県','福島県','新潟県','富山県','石川県','福井県','山梨県','長野県','岐阜県','静岡県','愛知県','三重県','滋賀県','京都府','大阪府','兵庫県','奈良県','和歌山県','鳥取県','島根県','岡山県','広島県','山口県','徳島県','香川県','愛媛県','高知県','福岡県','佐賀県','長崎県','熊本県','大分県','宮崎県','鹿児島県','沖縄県','全国'];
  var scores = {}, st = { pref: '', q: '', sort: 'pref', emg: false, fare: false };
  var $ = function(id) { return document.getElementById(id); };
  var el = function(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var pidx = function(p) { var i = ORDER.indexOf(p); return i < 0 ? 99 : i; };
  var trust = function(t) { t = String(t || ''); var n = parseInt(t.replace(/\D/g, ''), 10) || 0; return (t.charAt(0) === '緑' ? 30 : t.charAt(0) === '黄' ? 20 : t.charAt(0) === '赤' ? 10 : 0) + n; };
  var prefs = DASH.map(function(r) { return r.pref; }).filter(function(p, i, a) { return a.indexOf(p) === i; }).sort(function(a, b) { return pidx(a) - pidx(b); });
  $('pref').appendChild(new Option('すべて（' + DASH.length + '社）', ''));
  prefs.forEach(function(p) { $('pref').appendChild(new Option(p + '（' + DASH.filter(function(r) { return r.pref === p; }).length + '）', p)); });
  COLS.forEach(function(c) { $('head').appendChild(el('th', c[2] ? 'g-' + c[2] : '', c[1])); });
  function shown() {
    var q = st.q.trim().toLowerCase();
    var rows = DASH.filter(function(r) {
      return (!st.pref || r.pref === st.pref) && (!st.emg || r.emg_yes === 'はい') && (!st.fare || r.km5_yen !== '') &&
        (!q || [r.name, r.area, r.note, r.op, r.ch].join(' ').toLowerCase().indexOf(q) >= 0);
    });
    if (st.sort === 'fare') rows.sort(function(a, b) { return (Number(a.km5_yen) || 1e9) - (Number(b.km5_yen) || 1e9); });
    else if (st.sort === 'trust') rows.sort(function(a, b) { return trust(b.trust) - trust(a.trust); });
    else rows.sort(function(a, b) { return pidx(a.pref) - pidx(b.pref) || a.name.localeCompare(b.name, 'ja'); });
    return rows;
  }
  function gbpCell(td, r) {
    var s = scores[r.id];
    if (s === 'loading') { td.appendChild(el('span', 'msg', '取り寄せ中…')); return; }
    if (s && s.rating > 0) {
      var a = el('a', 'star', '★' + s.rating.toFixed(1) + '（' + s.count + '件）'); a.href = s.url || '#'; td.appendChild(a);
      td.appendChild(el('div', 'src', 'Google Maps：' + s.place)); return;
    }
    if (s && s.error) {
      td.appendChild(el('div', 'msg', { notfound: '地図で見つかりませんでした', limit: '今月の上限に届きました', key: 'リンクが古くなっています' }[s.error] || '取り寄せできませんでした'));
    } else if (s && s.rating === 0) td.appendChild(el('div', 'msg', '口コミはまだありません'));
    var b = el('button', '', '星を見る'); b.onclick = function() { fetchScores([r.id]); }; td.appendChild(b);
  }
  function draw() {
    var rows = shown(), body = $('body');
    body.innerHTML = '';
    rows.forEach(function(r) {
      var tr = el('tr');
      COLS.forEach(function(c) {
        var td = el('td', c[2] ? 'g-' + c[2] : ''), v = r[c[0]];
        if (c[0] === 'gbp') gbpCell(td, r);
        else if (c[0] === 'name' && /^https?:\/\//.test(r.url)) { var a = el('a', '', v); a.href = r.url; td.appendChild(a); }
        else { td.textContent = v; if (!v || v === '不明' || v === '未問い合わせ') td.classList.add('unk'); }
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
    $('count').textContent = rows.length + '社を表示中';
  }
  function fetchScores(ids) {
    ids = ids.filter(function(id) { return !scores[id] || scores[id].error; }).slice(0, 20);
    if (!ids.length) return;
    ids.forEach(function(id) { scores[id] = 'loading'; }); draw();
    google.script.run.withSuccessHandler(function(res) {
      ids.forEach(function(id) { scores[id] = res && res.ok && res.scores[id] ? res.scores[id] : { error: res && res.error || 'failed' }; }); draw();
    }).withFailureHandler(function() { ids.forEach(function(id) { scores[id] = { error: 'failed' }; }); draw(); }).dashScores(DASH_KEY, ids);
  }
  $('pref').onchange = function() { st.pref = this.value; draw(); };
  $('q').oninput = function() { st.q = this.value; draw(); };
  $('sort').onchange = function() { st.sort = this.value; draw(); };
  $('emg').onchange = function() { st.emg = this.checked; draw(); };
  $('fare').onchange = function() { st.fare = this.checked; draw(); };
  $('bulk').onclick = function() { fetchScores(shown().map(function(r) { return r.id; })); };
  Array.prototype.forEach.call(document.querySelectorAll('[data-g]'), function(b) {
    b.onclick = function() { b.classList.toggle('on'); $('wrap').classList.toggle('hide-' + b.getAttribute('data-g'), !b.classList.contains('on')); };
  });
  draw();
}).replace(/^function\s*\(\)\s*\{|\}$/g, '');

/* ───────── テスト用（エディタから実行） ───────── */

// LPを使わずに、テストの依頼を1件流します。届いたメールのリンクで引き受け→お客さまメールまで確認できます
function testRequest() {
  var d = new Date(Date.now() + 26 * 3600000);
  var res = receive_({
    pref: '東京', pickup: '世田谷区三軒茶屋2丁目', dropoff: 'テスト動物病院（目黒区）',
    datetime: Utilities.formatDate(d, TZ, "yyyy-MM-dd'T'HH:00"), trip: '片道', species: '犬', breed: '柴犬', weight: '8', age: '12', sex: 'オス',
    cage: '持っている', care: '不要', riders: '1人', name: 'テスト 花子', tel: '09000000000', email: adminEmail_(), contact: 'メール', notes: 'これはテストです'
  });
  Logger.log(JSON.stringify(res));
}

/*SELECTION_FARES*/var SELECTION_FARES = {"petexpress": {"名前": "ペットエクスプレス（世田谷）", "出典": "https://pettaxi.tokyo/ 2026-10-27", "base_km": 5, "base": 2200, "tiers": [[100, 220], [200, 165], [null, 110]], "pick": 330, "back": 330, "night": 1.2, "round_flat": null, "note": "東京・世田谷の会社は、乗車料金が5kmまで2,200円、その先は1kmごとに220円（101km〜は165円、201km〜は110円）。お迎え料金と帰りの回送料金がそれぞれ3kmまで330円かかり、お店から遠いと増えます。夕方18時〜朝8時は乗車料金が2割増し、往復は乗車料金が2倍です。病院での待ち時間は10分まで無料、30分まで660円、その後10分ごとに220円です。長い待ち時間の往復や遠くへの移動は、半日貸切（6時間・70kmまで13,200円）や1日貸切（12時間・160kmまで26,400円）のほうが安ければ、そちらで計算します。", "wait": {"30": 660, "60": 1320, "120": 2640}, "pay": "東京・世田谷の会社は、現金で降りるときにお支払いです。", "shop": [35.6339, 139.6697], "pick_free_km": 3, "pick_over": 220, "_迎車メモ": "迎車・回送の3km超の単価は非公開。候補カードでは仮の単価で足さず「330円〜（追加分は要確認）」と出す。pick_over は旧フォーム概算用の仮の値（お店：世田谷区上馬1丁目）", "label": "東京・世田谷の会社", "night_hours": [18, 8], "partner_id": "P002", "review_query": "ペットエクスプレス 世田谷区上馬", "charter": [{"name": "半日貸切", "hours": 6, "km": 70, "price": 13200, "over30": 1100}, {"name": "1日貸切", "hours": 12, "km": 160, "price": 26400, "over30": 880}], "_貸切メモ": "https://pettaxi.tokyo/ 2026-10-31：半日（6時間・70kmまで）13,200円、全日（12時間・160kmまで）26,400円、超過は30分ごと1,100円／880円、有料道路は別。表は税込だが『別途消費税を加算』の記載もあり、迎車・待機・夜間の扱いは書いていない（問い合わせで確かめる）。距離・時間はお店からの行き帰りも含めて計算する"}, "kuriki": {"名前": "くりき（松戸）", "出典": "https://pet-kuriki.com/taxi 2026-10-27", "base_km": 4, "base": 1800, "tiers": [[100, 200], [200, 150], [null, 100]], "pick": 0, "back": 0, "night": 1.0, "round_flat": [10, 3300], "note": "千葉・松戸の会社は、乗車料金が5km未満1,800円、5km以上は1kmごとに200円（101km〜は150円、201km〜は100円）。往復は10kmまで3,300円（病院での待ち時間30分込み）で、その後の待ち時間は30分ごとに500円です。長い距離や長い待ち時間は、その会社のお見積りになります。", "wait": {"30": 0, "60": 500, "120": 1500}, "pay": "千葉・松戸の会社は、お支払い方法を決まったときのメールでご案内します。", "label": "千葉・松戸の会社", "night_hours": null, "partner_id": "P003", "review_query": "ペットタクシー くりき 松戸"}};/*/SELECTION_FARES*/
/* 事業者の検索は予約の保存・メール送信をしない。料金は上の生成データを使う。 */
var QUOTE_FIELDS = ['leg', 'pref', 'pickup', 'via', 'dropoff', 'datetime', 'trip', 'riders', 'luggage', 'species', 'weight', 'cage', 'care', 'pet_count', 'pets_json', 'return_datetime', 'return_pickup', 'return_dropoff', 'route_details'];

function selectionRide_(p) {
  return {
    '都府県': shortPref_(p.pref), '希望日時': parseJst_(p.datetime), '片道・往復': String(p.trip || ''),
    'お迎えの場所': String(p.pickup || ''), '種類': String(p.species || ''), '日付のみ': p.date ? '○' : '',
    '待ち時間（分）': String(p.wait_time || ''), '区間': p.leg || '',
    '体重kg': Number(p.weight), '同乗人数': String(p.riders || ''), 'ペット数': Number(p.pet_count),
    'キャリー': String(p.cage || ''), '介助': String(p.care || ''), '荷物': String(p.luggage || ''),
    'ペットJSON': String(p.pets_json || ''), '帰りの日時': p.trip === '往復' ? parseJst_(p.return_datetime) : '',
    '経由地': String(p.via || ''), '行き先': String(p.dropoff || ''),
    '_route': (function() { try { return JSON.parse(p.route_details || '{}') || {}; } catch (e) { return {}; } })()
  };
}
// 受け付けを始めた会社のうち、お店の位置が分かる会社は、お迎えか行き先がお店の近く（CONFIG.DISPLAY_MAX_KM 以内）のときだけ候補にする
// （ペッタクの申し込み 2026-11-08「広島周辺から全国へ、全国から広島周辺へ」。対応エリアは全国でも、遠い所どうしの送迎には出さない）
function openNear_(pt, r) {
  var od = openDisplay_(pt.id), d = (r || {})._route || {};
  if (!od || !od.shop) return true;
  if (od.anywhere) return reachOk_(od, (r || {})['都府県'], r);
  var shop = {lat:od.shop[0], lng:od.shop[1]}, ok = function(v) { return v && isFinite(v.lat) && isFinite(v.lng); };
  // 申し込みで答えてもらったお迎えの範囲（お迎えの範囲km）が80kmより広い会社は、その範囲まで出す（2026-11-14 点検：CoCoタク静岡は100kmまでと答えているのに80kmで切っていた）
  var lim = Math.max(CONFIG.DISPLAY_MAX_KM, Number(pt.radiusKm) || 0);
  var near = function(v) { return ok(v) && kmBetween_(shop, v) <= lim; };
  if (!ok(d.from) && !ok(d.to)) return true;
  return near(d.from) || near(d.to);
}

function selectionValid_(p) {
  var at = parseJst_(p.datetime), ret = parseJst_(p.return_datetime);
  if (PREFS.indexOf(shortPref_(p.pref)) < 0 && !CONFIG.SHOW_ALL_CANDIDATES) return 'area'; // 全社準備中のあいだは全国のお迎えでも候補を出す（Nori「全国にして」）。依頼は validateSelection_ で断る
  if (!at || !isFinite(at.getTime()) || at.getTime() < Date.now() + CONFIG.MIN_LEAD_HOURS * 3600000 ||
      (p.trip === '往復' && (!ret || !(ret > at)))) return 'datetime';
  if (['片道', '往復'].indexOf(p.trip) < 0 || !String(p.pickup || '').trim() || !String(p.dropoff || '').trim()) return 'missing';
  if (!(Number(p.weight) > 0) || !(Number(p.pet_count) >= 1 && Number(p.pet_count) <= 5) || !p.cage || !p.care || !p.riders) return 'missing';
  return '';
}

// 春日部の受付：照合済みの店舗メールへ、利用者が選んだ依頼だけを送る。
// 結合テスト用の未公開実装。通知先の確認なしで、本番の設定から開けないようにする。
var COCOTAKU_INTAKE_INTEGRATION_READY = false; // オフラインテストだけが切り替える
var COCO_INTAKE_SHEET_VALUES_;
function cocoIntakeSetting_(branch) {
  if (COCO_INTAKE_SHEET_VALUES_ === undefined) {
    COCO_INTAKE_SHEET_VALUES_ = {};
    try {
      var tab = sheet_('設定'), rows = tab ? tab.getRange(2, 1, 9, 2).getValues() : [];
      rows.forEach(function(r) {
        var k = String(r[0]).trim();
        if (k !== 'COCOタク春日部受付メール' && k !== 'COCOタク京都受付メール') return;
        // 同じキーが複数行にあれば、どれが正しいか分からないため受付を閉じる。
        COCO_INTAKE_SHEET_VALUES_[k] = Object.prototype.hasOwnProperty.call(COCO_INTAKE_SHEET_VALUES_, k) ?
          '' : String(r[1] || '').trim().toLowerCase();
      });
    } catch (e) {}
  }
  return COCO_INTAKE_SHEET_VALUES_['COCOタク'+branch+'受付メール'] || '';
}
var KASUKABE_INTAKE_ID = 'P014', KASUKABE_DISPLAY_ID = 'D853ae97';
function kasukabeIntakeMailbox_() {
  var email = cocoIntakeSetting_('春日部');
  if (COCOTAKU_INTAKE_INTEGRATION_READY && !email) {
    try {
      var ps = PropertiesService.getScriptProperties();
      if (ps.getProperty('KASUKABE_INTAKE_ENABLED') === '1') email = String(ps.getProperty('KASUKABE_INTAKE_VERIFIED_EMAIL') || '').trim().toLowerCase();
    } catch (e) {}
  }
  return /^[^@\s]+@pet-taxi-kasukabe\.com$/.test(email) ? email : '';
}
function kasukabeIntakeFits_(pt, r) {
  var email = kasukabeIntakeMailbox_();
  if (!email || pt.id !== KASUKABE_INTAKE_ID || !pt.active || pt.lineId ||
      String(pt.email || '').trim().toLowerCase() !== email) return false;
  var pets;
  try { pets = petsOf_(r); } catch (e) { return false; }
  if (pets.length !== Number(r['ペット数']) || !pets.length || pets.some(function(p) {
    return !p.sp || !(p.kg > 0 && p.kg <= 50) || (p.sp === '犬' && (!p.vac || !p.rabies));
  })) return false;
  var riders = needs_(r).riders;
  var bigs = pets.filter(function(p) { return p.sp === '犬' && p.kg >= 30; }).length;
  return riders <= (bigs >= 3 ? 1 : 2);
}
// 公開の店舗カードと、通知先として審査済みの提携行を明示的に結ぶ。設定なし・行の差し替えでは閉じる。
var KYOTO_DISPLAY_ID = 'D7f0d2a2';
function kyotoIntakeBinding_() {
  var pilotMail = cocoIntakeSetting_('京都');
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(pilotMail)) return {id:'P067',email:pilotMail,enabled:true};
  if (!COCOTAKU_INTAKE_INTEGRATION_READY) return null;
  try {
    var ps = PropertiesService.getScriptProperties();
    var id = String(ps.getProperty('KYOTO_INTAKE_PARTNER_ID') || '').trim();
    var email = String(ps.getProperty('KYOTO_INTAKE_VERIFIED_EMAIL') || '').trim().toLowerCase();
    return /^P[0-9]{3}$/.test(id) && id !== KASUKABE_INTAKE_ID && !(CONFIG.OPEN_PARTNERS || {})[id] &&
      /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ?
      {id:id,email:email,enabled:COCOTAKU_INTAKE_INTEGRATION_READY && ps.getProperty('KYOTO_INTAKE_ENABLED') === '1'} : null;
  } catch (e) { return null; }
}
function kyotoIntakeName_(pt) {
  return /^COCOタク京都(?:店)?$/.test(String(pt.name || '').normalize('NFKC').replace(/\s/g, '').toUpperCase());
}
function kyotoIntakeRow_(binding, pt) {
  return kyotoIntakeName_(pt) || !!(binding && pt.id === binding.id);
}
function kyotoIntakeFits_(binding, pt, r) {
  if (!binding || !binding.enabled || pt.id !== binding.id || !pt.active ||
      pt.lineId || pt.oaId || pt.lineUrl || pt.petOnly !== false ||
      String(pt.email || '').trim().toLowerCase() !== binding.email ||
      !kyotoIntakeName_(pt)) return false;
  return /^[123]人$/.test(String(r['同乗人数'] || ''));
}

function selectionCandidates_(r) {
  // 同じ都県、または全国対応の会社。近隣都県だけの会社には依頼しない。
  var kyoto = kyotoIntakeBinding_();
  return partners_().filter(function(pt) {
    return !publicPaused_(pt.id) && pt.active && reachable_(pt) &&
      (!kyotoIntakeRow_(kyoto, pt) || kyotoIntakeFits_(kyoto, pt, r)) &&
      (pt.id !== KASUKABE_INTAKE_ID || kasukabeIntakeFits_(pt, r)) && (pt.areas.indexOf(r['都府県']) >= 0 || pt.areas.indexOf('全国') >= 0) &&
      fitsCar_(pt, r) && fitsCage_(pt, r) && inTime_(pt, r) && (r['介助'] !== '必要' || pt.careOk) && !checks_(pt, r).ng.length && openNear_(pt, r);
  });
}

function quoteSignature_(p, id, expires, price) {
  return sign_('selection:' + JSON.stringify(QUOTE_FIELDS.map(function(k) { return String(p[k] || ''); })) + ':' + id + ':' + expires + ':' + JSON.stringify(price));
}

// 表示用の概算を申込にも引き継ぐ。確定額は店舗が返信し、飼い主さんが承認する。
function pinnedIntakePrice_(displayId, p) {
  var c = DISPLAY_COMPANIES.filter(function(x) { return x.id === displayId; })[0], d;
  try { d = JSON.parse(p.route_details || '{}'); } catch (e) { return null; }
  if (!c || !c.shop || !c.fare || !d || d.routeEstimated || d.localEstimated || !d.from || !d.to) return null;
  var points = p.trip === '往復' ? [d.from, d.to, d.backFrom, d.backTo] : [d.from, d.to];
  if (!points.every(function(x) {
    return x && typeof x.lat === 'number' && typeof x.lng === 'number' && x.lat >= 20 && x.lat <= 46 && x.lng >= 122 && x.lng <= 154;
  })) return null;
  var shop = {lat:c.shop[0], lng:c.shop[1]};
  loadRoadKm_([shop], points);
  if (roadKm_(shop, d.from) == null ||
      (p.trip === '往復' && !c.fare.pickOnce && roadKm_(shop, d.backFrom) == null)) return null;
  var price = displayPrice_(c, p);
  if (!price || !isFinite(price.amount) || price.amount <= 0) return null;
  if (displayId === KASUKABE_DISPLAY_ID &&
      (d.km >= 50 || d.highKm >= 50 || (p.trip === '往復' && (d.backKm >= 50 || d.highBackKm >= 50)))) {
    price.planNote = (price.planNote || '') + '片道50km以上は店舗が個別に確定料金をお知らせします。';
  }
  return price;
}

function selectionPrice_(pt, p) {
  if (pt.id === KASUKABE_INTAKE_ID) {
    if (!kasukabeIntakeFits_(pt, selectionRide_(p))) return null;
    var automatic = !!cocoIntakeSetting_('春日部');
    try { automatic = automatic || COCOTAKU_INTAKE_INTEGRATION_READY && PropertiesService.getScriptProperties().getProperty('KASUKABE_AUTOMATIC_QUOTE_ENABLED') === '1'; } catch (e) {}
    if (automatic) return pinnedIntakePrice_(KASUKABE_DISPLAY_ID, p);
    return {amount:null,text:'料金は未確定です。会社が空き状況と確定料金をお返事します',night:''};
  }
  var kyoto = kyotoIntakeBinding_();
  if (kyotoIntakeRow_(kyoto, pt)) return kyotoIntakeFits_(kyoto, pt, selectionRide_(p)) ? pinnedIntakePrice_(KYOTO_DISPLAY_ID, p) : null;
  var od = openDisplay_(pt.id);
  if (od) { // 受け付けを始めた会社は、表示だけの会社と同じ公式サイトの料金表で計算する（お店からの道のりも同じく調べる）
    var rd = {}; try { rd = JSON.parse(p.route_details || '{}') || {}; } catch (e) {}
    if (od.shop && od.fare) {
      loadRoadKm_([{lat:od.shop[0], lng:od.shop[1]}], [rd.from, rd.to, rd.backFrom, rd.backTo]);
      loadGmapKm_({lat:od.shop[0], lng:od.shop[1]}, [rd.from, rd.to, rd.backFrom, rd.backTo]);
    }
    return displayPrice_(od, p) || {amount:null,text:'料金はお見積もり',night:''};
  }
  var key = Object.keys(SELECTION_FARES).filter(function(k) { return SELECTION_FARES[k].partner_id === pt.id; })[0];
  if (!key) return { amount:null,text:'料金はお見積もり',night:'' };
  var c = SELECTION_FARES[key], d;
  try { d = JSON.parse(p.route_details); } catch (e) { return null; }
  function validKm(v) { return typeof v === 'number' && isFinite(v) && v >= 1 && v <= 250; }
  if (!d || !validKm(d.km) || !validKm(d.backKm)) return null;
  if (!['from','to','backFrom','backTo'].every(function(k) {
    return d[k] && isFinite(d[k].lat) && isFinite(d[k].lng) && d[k].lat>=20 && d[k].lat<=46 && d[k].lng>=122 && d[k].lng<=154;
  })) return null;
  function distance(a,b) {
    var t=Math.PI/180, h=Math.pow(Math.sin((b.lat-a.lat)*t/2),2)+Math.cos(a.lat*t)*Math.cos(b.lat*t)*Math.pow(Math.sin((b.lng-a.lng)*t/2),2);
    return 6371*2*Math.asin(Math.sqrt(Math.min(1,h)));
  }
  function fee(base,at) {
    return base; // 公開されている基本額だけ。3km超の非公開単価は仮置きしない。
  }
  function feeUnknown(at){return !c.shop || distance({lat:c.shop[0],lng:c.shop[1]},at)*1.5>c.pick_free_km;}
  function night(at) {
    var dt=parseJst_(at),h=dt?(dt.getUTCHours()+9)%24:0;
    return !!(c.night_hours && c.night>1 && (h>=c.night_hours[0] || h<c.night_hours[1]));
  }
  function ride(km) {
    var amount=c.base,start=c.base_km;
    c.tiers.forEach(function(t){var end=t[0]==null?Infinity:t[0];if(km>start)amount+=t[1]*(Math.min(km,end)-start);start=end;});
    return amount;
  }
  var nt=night(p.datetime),nt2=night(p.return_datetime),round=p.trip==='往復';
  function nightFee(amount,on){return on?Math.ceil(amount*c.night/10)*10-amount:0;}
  function total(km,backKm) {
    var r1=ride(km),r2=round?ride(backKm):0;
    var separate={ride:r1+r2,pickup:fee(c.pick,d.from)+(round?fee(c.pick,d.backFrom):0),
      returnFee:fee(c.back,d.to)+(round?fee(c.back,d.backTo):0),nightExtra:nightFee(r1,nt)+(round?nightFee(r2,nt2):0),wait:0,pickupUnknown:feeUnknown(d.from)||(round&&feeUnknown(d.backFrom)),returnUnknown:feeUnknown(d.to)||(round&&feeUnknown(d.backTo)),method:round?'帰りにあらためてお迎え':'片道'};
    function sum(x){return x.ride+x.pickup+x.returnFee+x.nightExtra+x.wait;}
    var chosen=separate;
    if(round && p.return_pickup===p.dropoff && p.return_dropoff===p.pickup && c.wait){
      var gap=(parseJst_(p.return_datetime)-parseJst_(p.datetime))/60000-km*3;
      var wk=gap<=30?'30':gap<=60?'60':gap<=120?'120':'';
      if(wk){
        var waiting={ride:r1+r2,pickup:fee(c.pick,d.from),returnFee:fee(c.back,d.backTo),
          nightExtra:nightFee(r1,nt)+nightFee(r2,nt2),wait:Number(c.wait[wk])||0,pickupUnknown:feeUnknown(d.from),returnUnknown:feeUnknown(d.backTo),method:'待っていてもらう往復'};
        if(c.round_flat && km+backKm<=c.round_flat[0]){waiting.ride=c.round_flat[1];waiting.nightExtra=0;}
        if(sum(waiting)<=sum(separate))chosen=waiting;
      }
    }
    // 貸切プラン（半日・1日）のほうが安ければ使う。お店からの行き帰りも距離と時間に入れる。1kmを3分で走るとみる（Nori 2026-10-31「貸し切りのプラン、安いよ」）
    if(c.charter&&c.shop){
      var shop={lat:c.shop[0],lng:c.shop[1]},last=round?d.backTo:d.to;
      var legKm=Math.ceil(distance(shop,d.from)*1.5)+Math.ceil(distance(shop,last)*1.5),allKm=km+(round?backKm:0)+legKm;
      var hours=(round?(parseJst_(p.return_datetime)-parseJst_(p.datetime))/3600000+backKm*3/60:km*3/60)+legKm*3/60;
      c.charter.forEach(function(pl){
        if(allKm>pl.km)return;
        var over=Math.max(0,Math.ceil((hours-pl.hours)*2))*pl.over30;
        var ch={ride:pl.price+over,pickup:0,returnFee:0,nightExtra:0,wait:0,method:pl.name+'（'+pl.hours+'時間・'+pl.km+'kmまで'+(over?'、超過'+yen_(over)+'を含む':'')+'）'};
        if(sum(ch)<sum(chosen))chosen=ch;
      });
    }
    var raw=sum(chosen);chosen.amount=Math.ceil(raw/100)*100;chosen.rounding=chosen.amount-raw;
    return chosen;
  }
  var local=total(d.km,d.backKm),highway=validKm(d.highKm)&&validKm(d.highBackKm)?total(d.highKm,d.highBackKm):null;
  var feePoints=round?[d.from,d.to,d.backFrom,d.backTo]:[d.from,d.to];
  var pickupExtra=c.shop && feePoints.some(function(at){return distance({lat:c.shop[0],lng:c.shop[1]},at)*1.5>c.pick_free_km;});
  return {amount:local.amount,text:yen_(local.amount)+(local.pickupUnknown||local.returnUnknown?'〜':''),local:local,highway:highway,incompleteFees:local.pickupUnknown||local.returnUnknown,
    night:nt || (round&&nt2)?'夜間・早朝の割増 '+yen_(local.nightExtra)+'を含みます':c.night_hours?'指定時刻は夜間・早朝の割増対象外です':'料金表に夜間・早朝の割増はありません',
    pickupNote:pickupExtra?'迎車・回送はそれぞれ'+c.pick_free_km+'kmまで'+yen_(c.pick)+'を含みます。3km超は単価が非公開のため追加分を含めず、事業者のお見積もりで確認します。':!c.shop&&c.pick===0&&c.back===0?'迎車・回送は料金表に別記がないため、この概算では0円で計算しています。無料の確約ではありません。':'迎車・回送の距離は営業所からの概算です。',
    planNote:/貸切/.test(local.method)?local.method+'で計算しています（通常の料金より安いため）。お迎え・回送・待ち時間・夜間の扱いと税は、事業者が確認します。':'',
    routeNote:d.routeEstimated?'道のりを取得できなかったため、距離は直線距離からの概算です。':d.localEstimated?'一般道の距離は、高速区間から長めに推定しています。':''};
}

function selectionQuotes_(p) {
  var error = selectionValid_(p);
  if (error) return {ok:false,error:error};
  p.demo_id = demoId_(p.demo); // ページから来た demo_id は使わず、署名を確かめて決める
  // scores：口コミの星を kind=scores でまとめて取り寄せられる版（ページはこれが来たときだけ取り寄せる）
  var out = {ok:true,selection_version:1,scores:1,cards:quoteCards_(p)};
  try { if (!p.demo_id) demandLog_(p, out.cards); } catch (e) {} // 記録に失敗しても検索は止めない
  // 往復は、行きと帰りをそれぞれ別の会社に頼めるように、片道ずつの候補も返す（Nori 2026-10-31）。全社準備中のあいだは出さない
  if (p.trip === '往復' && !CONFIG.SHOW_ALL_CANDIDATES) out.legs = {go:quoteCards_(legParams_(p,'go')), back:quoteCards_(legParams_(p,'back'))};
  return out;
}

// 需要の記録（Nori 2026-11-08「すすめていいよ」）：どの地域で検索があり、どの会社が候補に出たかだけを残す。
// 提携していない会社に「この地域でお客さまからの検索がありました」とお伝えして、提携にお誘いするため。
// お名前・連絡先・番地・ペットの詳しい内容は残さない（市区町村まで）。同じ条件の検索は30分に1回だけ数える。
function cityOf_(s) {
  var t = String(s || '').replace(/\s/g, ''), par = t.match(/[（(]([^）)]*[市区町村])[）)]/);
  if (par) t = par[1]; // 「渋谷駅 南口（渋谷区）」のような候補の書き方
  var m = t.match(/^(?:.{2,3}?[都道府県])?(.+?郡.+?[町村]|.+?市.+?区|.+?[市区町村])/);
  return m && m[1].length <= 12 ? m[1] : '';
}
function demandLog_(p, cards) {
  var key = 'dm:' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, [p.pref, p.pickup, p.dropoff, String(p.datetime).slice(0, 10)].join('|')));
  var cache = CacheService.getScriptCache();
  if (cache.get(key)) return;
  cache.put(key, '1', 1800);
  var ids = (cards || []).map(function(c) { return c.id; });
  var open = (cards || []).filter(function(c) { return c.listed && c.token; }).length;
  var sh = ensureSheet_(SpreadsheetApp.getActive(), '需要の記録', DEMAND_HEAD_);
  if (sh.getRange(1, 9).getValue() !== '運営者') sh.getRange(1, 9).setValue('運営者').setFontWeight('bold').setBackground('#fff1e6');
  sh.appendRow([new Date(), shortPref_(p.pref), cityOf_(p.pickup), cityOf_(p.dropoff), String(p.datetime || '').slice(0, 10), String(p.trip || ''), ids.join(','), open, p.staff === '1' ? '運営者' : '']);
}
// 9列目「運営者」：運営者の動作確認の検索（その端末で一度 https://pet.shiokonbu.com/?staff=1 を開くと、ページが staff=1 を付けて送る。?staff=0 で解除）。
// お誘いのメールの数字は、ここが空の行だけで数える（2026-11-10 戦略担当・提携担当）。
var DEMAND_HEAD_ = ['日時', 'お迎えの都道府県', 'お迎えの市区町村', '行き先の市区町村', 'お迎えの日', '片道・往復', '候補に出た会社', '問い合わせできた会社の数', '運営者'];

// 前の記録に、あとから運営者の印を付ける（何も送らない）。from・to は '2026-11-08 10:00' の形、
// pref を渡すとその都道府県（「東京」のように都道府県の字なし）だけ。印を付けた行の数を返す。
// 例：markDemandStaff('2026-11-08 00:00', '2026-11-08 23:59')
function markDemandStaff(from, to, pref) {
  var sh = SpreadsheetApp.getActive().getSheetByName('需要の記録');
  if (!sh || sh.getLastRow() < 2) return 0;
  var a = new Date(String(from).replace(/-/g, '/')), b = new Date(String(to).replace(/-/g, '/'));
  sh.getRange(1, 9).setValue('運営者');
  var v = sh.getRange(2, 1, sh.getLastRow() - 1, 9).getValues(), n = 0;
  var col = v.map(function(r) {
    var t = r[0] instanceof Date ? r[0] : new Date(r[0]), hit = t >= a && t <= b && (!pref || r[1] === pref);
    if (hit && r[8] !== '運営者') n++;
    return [hit ? '運営者' : r[8]];
  });
  sh.getRange(2, 9, col.length, 1).setValues(col);
  return n;
}

// 往復の片方を片道の依頼として見たときの入力（go＝行き、back＝帰り）。料金・署名・候補の判定はこれで片道として計算する
function legParams_(p, leg) {
  var q = {}, d = {};
  Object.keys(p).forEach(function(k) { q[k] = p[k]; });
  try { d = JSON.parse(p.route_details) || {}; } catch (e) {}
  var b = leg === 'back';
  var km = b ? d.backKm : d.km, high = b ? d.highBackKm : d.highKm, from = b ? d.backFrom : d.from, to = b ? d.backTo : d.to;
  q.route_details = JSON.stringify({km:km, backKm:km, highKm:high, highBackKm:high, from:from, to:to, backFrom:from, backTo:to,
    routeEstimated:d.routeEstimated, localEstimated:d.localEstimated});
  q.trip = '片道';
  if (b) {
    q.datetime = p.return_datetime; q.pickup = p.return_pickup || p.dropoff; q.dropoff = p.return_dropoff || p.pickup; q.via = '';
  }
  q.return_datetime = ''; q.return_pickup = ''; q.return_dropoff = '';
  q.leg = leg;
  return q;
}

function quoteCards_(p) {
  var expires = Date.now()+15*60000, r = selectionRide_(p);
  var selectable = selectionCandidates_(r).filter(function(pt) { return !isDisplayOnly_(pt.id); }).map(function(pt) {
    var price = selectionPrice_(pt,p);
    if (!price) return null;
    // 全社準備中のあいだは、提携先の会社も表示だけ（トークンを出さない＝依頼できない）
    var od = openDisplay_(pt.id);
    // 車：申し込みで車種（エブリイなど）が分かる会社は車種を出す。キャンセル料がかからない会社はそれもアピールに（Nori 2026-11-12「キャンセル無料とか、車も車種がわかるやつはそれも出して」）
    if (od) return { id:pt.id, label:pt.name, listed:true, car:(/[ァ-ヴー]{3,}|N-?VAN/.test(pt.car || '') && !/^軽バン$/.test(pt.car) ? '車：' + pt.car : od.car_type ? '車：' + od.car_type + '（公式サイトの記載）' : pt.car || '車の詳細は引き受け時に確認'),
      points:od.points || [], limits:od.limits || [], shop:od.shop || null, cancelFree:cancelFree_(pt.cancelRule),
      payment:od.pay ? 'お支払い：' + od.pay + '（公式サイトの記載）' : [pt.payMethod,pt.payWhen].filter(String).join('・') || 'お支払い方法は引き受け時にご案内',
      price:price, review:null, check:checks_(pt, r).ask, expires:expires, token:quoteSignature_(p,pt.id,expires,price), extra:pinfoExtra_(pt.id) };
    if (CONFIG.SHOW_ALL_CANDIDATES) return anonCard_({ id:pt.id, label:pt.name, display_only:true, car:pt.car || '車の詳細は確認中です',
      payment:[pt.payMethod,pt.payWhen].filter(String).join('・') || 'お支払い方法は確認中です',
      price:price, review:null, check:[], points:PARTNER_POINTS[pt.id] || [], limits:PARTNER_LIMITS[pt.id] || [], shop:partnerShop_(pt.id) }, r['都府県'], '', p.demo_id);
    return { id:pt.id, label:pt.name, car:pt.car || '車の詳細は引き受け時に確認', points:PARTNER_POINTS[pt.id] || [], limits:PARTNER_LIMITS[pt.id] || [], shop:partnerShop_(pt.id),
      payment:[pt.payMethod,pt.payWhen].filter(String).join('・') || 'お支払い方法は引き受け時にご案内',
      price:price, review:null, check:checks_(pt, r).ask, expires:expires, token:quoteSignature_(p,pt.id,expires,price) };
  }).filter(Boolean);
  // Intentionally separate the listing from verified intake: a displayed estimate cannot be selected or sent.
  var kasukabePreview = !p.leg && !selectable.some(function(card) { return card.id === KASUKABE_INTAKE_ID && card.token; }) &&
    kasukabePreviewPending_(r, p);
  return selectable.concat(p.leg ? [] : displayCards_(r, p, kasukabePreview)).filter(function(card, _, cards) {
    if (card.id !== KYOTO_DISPLAY_ID) return true;
    var kyoto = kyotoIntakeBinding_();
    return !kyoto || !cards.some(function(x) { return x.id === kyoto.id && x.token; });
  });
}

// 日本時間で同じ日か
function isSameDay_(at, now) {
  if (!at) return false;
  var f = function(d) { return new Date(d.getTime() + 9 * 3600000).toISOString().slice(0, 10); };
  return f(at) === f(now);
}
// 表示だけの会社を、営業時間と当日予約でしぼる（Nori 2026-10-31「当日対応店は空いていて間に合えば可。翌日以降対応や営業時間が終わっている会社は候補に出さない」）
// 営業時間が分からないことでは外さない。当日予約だけは、はっきり受けると書いてある会社に限る（2026-11-02）
function displayInTime_(c, at, now) {
  if (!at || !isFinite(at.getTime())) return true;
  var j = new Date(at.getTime() + 9 * 3600000), hr = j.getUTCHours() + j.getUTCMinutes() / 60;
  if ((c.closed || []).indexOf(j.getUTCDay()) >= 0) return false; // 定休日
  if (c.hours && !c.flex && !inHours_(hr, hoursOf_(c.hours))) return false; // お迎えが営業時間の外
  var n = new Date(now.getTime() + 9 * 3600000);
  var days = Math.round((Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate()) - Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate())) / 86400000);
  if (c.lead_days != null && days < c.lead_days) return false; // 前日まで・3日前までの会社
  if (days === 0) {
    // 当日は、公式サイトか会社の返事に「当日も受ける」とはっきり書いてある会社（lead_days=0）だけを出す。分からない会社は出さない（Nori 2026-11-02「東京めっちゃ出てくる」）
    if (c.lead_days !== 0) return false;
    if (c.cut != null && n.getUTCHours() >= c.cut) return false; // 当日予約の締め切りを過ぎた
    // 今日の営業時間が終わっていて、お迎えまでに開かない会社は出さない。開いてからお迎えまで準備の時間があること
    if (c.hours && at.getTime() - nextOpen_(now, c.hours).getTime() < CONFIG.DEFAULT_LEAD_HOURS * 3600000) return false;
  }
  return true;
}

/*DISPLAY_COMPANIES*/var DISPLAY_COMPANIES = [{"id": "De5faaf3", "name": "COCOタク 杉並店", "pref": "東京都", "areas": ["埼玉", "千葉", "東京", "神奈川"], "area_text": "杉並区・中野区・世田谷区・練馬区・新宿区・渋谷区・武蔵野市・三鷹市を中心に東京・神奈川・千葉・埼玉", "shop": [35.705, 139.636], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://pet-taxi-tokyo-suginami.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード・QRコード決済", "url": "https://pet-taxi-tokyo-suginami.com/", "review_q": "COCOタク 杉並店 東京", "review_name": "COCOタク 杉並店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "カード払い可"]}, {"id": "De33f4b4", "name": "COCOタク 東京世田谷店", "pref": "東京都", "areas": ["東京"], "area_text": "世田谷区を中心に東京23区・調布・狛江・三鷹・西東京・新座", "shop": [35.648, 139.663], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://petcocotaxi-setagaya.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金のみ", "url": "https://petcocotaxi-setagaya.com/", "review_q": "COCOタク 東京世田谷店 東京", "review_name": "COCOタク 東京世田谷店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "limits": ["現金のみ"], "points": ["24時間受付"]}, {"id": "D2644ea0", "name": "COCOタク 東京中央店", "pref": "東京都", "areas": ["東京"], "area_text": "東京（文京区湯島）", "shop": [35.707, 139.77], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "pick": {"per": 165}, "night": {"from": 21, "to": 8, "flat": 3300}, "tax": "税込", "src": "https://tc-cocotaxi.com/"}, "pay": "現金・PayPay（送迎後）", "url": "https://tc-cocotaxi.com/", "review_q": "COCOタク 東京中央店 東京", "review_name": "COCOタク 東京中央店", "hours": "", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["渋滞でも追加料金なし", "PayPay可"]}, {"id": "Ddc3e31e", "name": "COCOタク 東京墨田店", "pref": "東京都", "areas": ["東京"], "area_text": "墨田・江東・江戸川・台東・葛飾、その他23区は相談", "shop": [35.705, 139.818], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://cocotaxi-pet-tokyo-sumida.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金", "url": "https://cocotaxi-pet-tokyo-sumida.com/", "review_q": "COCOタク 東京墨田店 東京", "review_name": "COCOタク 東京墨田店", "hours": "10-22", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "points": ["24時間受付"]}, {"id": "Df5f495f", "name": "COCOタク 東京多摩店", "pref": "東京都", "areas": ["東京"], "area_text": "多摩市", "shop": [35.654, 139.452], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}, "tax": "税込", "src": "https://coco-pet-taxi-tokyo-tama.com/"}, "pay": "", "url": "https://coco-pet-taxi-tokyo-tama.com/", "review_q": "COCOタク 東京多摩店 東京", "review_name": "COCOタク 東京多摩店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["24時間受付"]}, {"id": "D400f012", "name": "COCOタク 東京小平店", "pref": "東京都", "areas": ["埼玉", "東京"], "area_text": "小平・東村山・立川・国分寺・府中・八王子など多摩一帯、所沢・朝霞・和光など埼玉の一部", "shop": [35.735, 139.475], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://www.cocotaxi-sawan.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード・電子マネー", "url": "https://www.cocotaxi-sawan.com/", "review_q": "COCOタク 東京小平店 東京", "review_name": "COCOタク 東京小平店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": ["small"], "no": []}, "car_type": "軽自動車", "limits": ["車：軽自動車"], "points": ["24時間受付", "深夜・早朝も相談可", "カード払い可", "追加料金なし"]}, {"id": "D3f74ac5", "name": "COCOタク 東京荒川店", "pref": "東京都", "areas": ["東京"], "area_text": "荒川区を中心に足立区・葛飾区・江戸川区", "shop": [35.737, 139.783], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://pet-taxi-adachi.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード・QRコード決済", "url": "https://pet-taxi-adachi.com/", "review_q": "COCOタク 東京荒川店 東京", "review_name": "COCOタク 東京荒川店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "カード払い可"]}, {"id": "D0e1ab9c", "name": "COCOタク 東京足立店", "pref": "東京都", "areas": ["埼玉", "東京"], "area_text": "足立区・北区・板橋区・荒川区・豊島区・文京区・台東区・葛飾区・墨田区・江戸川区・川口市・草加市", "shop": [35.768, 139.77], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://cocotaxiadachi.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード", "url": "https://cocotaxiadachi.com/", "review_q": "COCOタク 東京足立店 東京", "review_name": "COCOタク 東京足立店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "カード払い可"]}, {"id": "D57763aa", "name": "COCOタク 武蔵野店", "pref": "東京都", "areas": ["東京"], "area_text": "武蔵野市を中心に三鷹市・西東京市・東久留米市・小金井市・国分寺市・調布市", "shop": [35.705, 139.58], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://coco-taxi-musashino.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード・QRコード決済", "url": "https://coco-taxi-musashino.com/", "review_q": "COCOタク 武蔵野店 東京", "review_name": "COCOタク 武蔵野店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "カード払い可"]}, {"id": "D98b1024", "name": "COCOタク 渋谷店", "pref": "東京都", "areas": ["東京"], "area_text": "渋谷区を拠点に東京都内全域", "shop": [35.658, 139.698], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}, "tax": "税込", "src": "https://cocotaku-shibuya.com/"}, "pay": "", "url": "https://cocotaku-shibuya.com/", "review_q": "COCOタク 渋谷店 東京", "review_name": "COCOタク 渋谷店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "追加料金なし"]}, {"id": "De308905", "name": "COCOタク 練馬杉並店", "pref": "東京都", "areas": ["東京"], "area_text": "練馬区・杉並区を中心に中野区・板橋区・豊島区・新宿区・渋谷区・目黒区・世田谷区・武蔵野市・西東京市・三鷹市・調布市・小金井市など東京都全域", "shop": [35.737, 139.652], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://cocotaku-nerima-suginami.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300, "by": "start"}}, "pay": "現金・カード・電子マネー・QRコード決済", "url": "https://cocotaku-nerima-suginami.com/", "review_q": "COCOタク 練馬杉並店 東京", "review_name": "COCOタク 練馬杉並店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": ["small", "bird", "reptile"], "no": []}, "points": ["24時間受付", "カード払い可"], "limits": ["同乗は3人まで"]}, {"id": "D45d6d56", "name": "COCOタク 西東京店", "pref": "東京都", "areas": ["東京"], "area_text": "武蔵野市・三鷹市・西東京市・小金井市・東村山市・東久留米市・清瀬市・小平市・国分寺市・立川市", "shop": [35.733, 139.548], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://cocotaxi.tokyo/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード（事前申告）・銀行振込", "url": "https://cocotaxi.tokyo/", "review_q": "COCOタク 西東京店 東京", "review_name": "COCOタク 西東京店", "hours": "", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["カード払い可"]}, {"id": "Db508c4d", "name": "COCOタク 足立中央本町店", "pref": "東京都", "areas": ["埼玉", "千葉", "東京"], "area_text": "葛飾区・足立区・江戸川区など東京東部、千葉・埼玉", "shop": [35.781, 139.8], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}, "tax": "税込", "src": "https://pet-cocotaxi-katusika.com/content3.html"}, "pay": "", "url": "https://pet-cocotaxi-katusika.com/", "review_q": "COCOタク 足立中央本町店 東京", "review_name": "COCOタク 足立中央本町店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "追加料金なし"]}, {"id": "Dbcd4199", "name": "COCOタク 青山店", "pref": "東京都", "areas": ["東京"], "area_text": "港区・渋谷区など都心部", "shop": [35.67, 139.719], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}, "tax": "", "src": "https://cocotaku.com/料金表/"}, "pay": "", "url": "https://cocotaku.com/", "review_q": "COCOタク 青山店 東京", "review_name": "COCOタク 青山店", "hours": "9-21", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}}, {"id": "D3661eb1", "name": "PETTA東京（ペッタ）", "pref": "東京都", "areas": ["埼玉", "千葉", "東京", "神奈川"], "area_text": "東京・埼玉・千葉・神奈川、長距離", "shop": [35.694, 139.819], "fare": {"base": [2200, 5], "tiers": [[6, 100, 220], [101, 200, 150], [201, null, 110]], "tax": "税込", "src": "https://www.petta-tokyo.com/cont2/main.html", "pick": {"per": 110}, "wait": {"free": 0, "unit": 10, "yen": 250}, "back": {"per": 110}}, "pay": "現金・電子マネー・QRコード決済", "url": "https://www.petta-tokyo.com/", "long": true, "review_q": "PETTA東京 東京", "review_name": "PETTA東京", "hours": "6-22", "flex": true, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "car_type": "軽自動車またはミニバン", "limits": ["車：軽自動車またはミニバン", "同乗は2人まで", "2〜3頭OK", "大型犬2頭OK"], "points": ["当日予約可", "深夜・早朝も相談可", "深夜・早朝の割増なし", "前日までキャンセル無料"]}, {"id": "D1e44e13", "name": "cocoタク 大田・田園調布店", "pref": "東京都", "areas": ["東京"], "area_text": "大田・世田谷・品川・港・目黒・渋谷", "shop": [35.588, 139.672], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://coco-taxi.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード・交通系IC・PayPay・iD・QUICPay・Apple Pay", "url": "https://coco-taxi.com/", "review_q": "cocoタク 大田・田園調布店 東京", "review_name": "cocoタク 大田・田園調布店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "car_type": "軽自動車", "limits": ["車：軽自動車", "2〜3頭OK", "同乗は3人まで"], "points": ["24時間受付", "深夜・早朝も相談可", "前日までキャンセル無料", "カード払い可"]}, {"id": "D355c31f", "name": "サポっ人 中目黒店", "pref": "東京都", "areas": ["東京"], "area_text": "目黒・大田・世田谷・渋谷・港・品川・杉並・中野・新宿", "shop": [35.643, 139.698], "fare": {"base": [2750, 5], "tiers": [[6, 100, 198], [101, 200, 165], [201, null, 132]], "tax": "税込", "src": "https://seikatsunosupport.com/pettaxi/", "pick": {"per": 198, "freeWithin": 3}, "kmMode": "exact", "night": {"from": 22, "to": 8, "rate": 0.5, "onAll": true}}, "pay": "", "url": "https://seikatsunosupport.com/pettaxi/", "review_q": "サポっ人 中目黒店 東京", "review_name": "サポっ人 中目黒店", "hours": "0-24", "flex": false, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "car_type": "軽バン", "limits": ["車：軽バン", "2〜3頭OK", "同乗は3人まで"], "points": ["当日予約可", "24時間受付", "前日までキャンセル無料"]}, {"id": "D7c32399", "name": "ペットタクシー こうのとり（AirLine Haneda）", "pref": "東京都", "areas": ["東京", "神奈川"], "area_text": "大田区中心、23区・川崎の一部（外は予約で相談）", "shop": [35.548, 139.753], "fare": {"base": [2500, 5], "tiers": [[6, null, 250]], "tax": "税込", "src": "https://airline-haneda.com/taxi/", "pick": {"km": 5, "yen": 1500, "per": 150}, "wait": {"free": 0, "first": [30, 1100], "unit": 10, "yen": 550}}, "pay": "現金のみ・降りるとき", "url": "https://airline-haneda.com/taxi/", "review_q": "ペットタクシー こうのとり 東京", "review_name": "こうのとり", "hours": "", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "limits": ["カード払い不可"]}, {"id": "D0d1c8b4", "name": "ペットタクシー ワンネス", "pref": "東京都", "areas": ["埼玉", "千葉", "東京"], "area_text": "東京23区・埼玉・千葉が中心", "shop": [35.775, 139.804], "fare": {"base": [2200, 5], "tiers": [[6, 100, 220], [101, 200, 165], [201, null, 110]], "tax": "税込", "src": "https://oneness-taxi.com/service.html", "pick": {"yen": 1000, "unsure": true}, "wait": {"free": 10, "unit": 10, "yen": 250}}, "pay": "カード・交通系IC・QR", "url": "https://oneness-taxi.com/", "review_q": "ペットタクシー ワンネス 東京", "review_name": "ワンネス", "hours": "8-20", "flex": false, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": false, "only": false, "ok": ["small", "bird"], "no": []}, "car_type": "軽自動車", "limits": ["車：軽自動車"], "points": ["当日予約可", "カード払い可"]}, {"id": "D692c9a6", "name": "ペットタクシー ワンハウス", "pref": "東京都", "areas": ["埼玉", "千葉", "東京"], "area_text": "東京23区、埼玉9市、千葉7市（当日対応）。ほかは相談", "shop": [35.802, 139.808], "fare": {"base": [2200, 5], "tiers": [[6, 100, 220], [101, 200, 165], [201, null, 110]], "tax": "税込", "src": "https://onehouse.jp/free/pricelist", "pick": {"yen": 770, "unsure": true}, "wait": {"free": 0, "unit": 10, "yen": 220}}, "pay": "", "url": "https://onehouse.jp/", "review_q": "ペットタクシー ワンハウス 東京", "review_name": "ワンハウス", "hours": "8-20", "flex": true, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}}, {"id": "D7922e74", "name": "ペトタクファインド", "pref": "東京都", "areas": ["埼玉", "千葉", "東京", "神奈川"], "area_text": "千葉県全域ほか首都圏・全国に拡大中。長距離は相談", "shop": [35.69, 139.692], "fare": {"base": [3500, 0], "tiers": [[1, 100, 220], [101, 300, 190], [301, null, 170]], "tax": "税込", "src": "https://pettaxi-find.com/chiba/", "pick": {"per": 120}, "wait": {"free": 10, "unit": 10, "yen": 500}, "night": {"from": 21, "to": 7, "flat": 3000}}, "pay": "現金・カード・電子マネー・QR／到着後", "url": "https://pettaxi-find.com/chiba/", "long": true, "review_q": "ペトタクファインド 東京", "review_name": "ペトタクファインド", "hours": "", "flex": false, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "car_type": "軽自動車", "limits": ["車：軽自動車", "頭数で料金は変わらない", "同乗は2人まで"], "points": ["当日予約可", "大型犬OK", "前日までキャンセル無料"]}, {"id": "D72ab934", "name": "COCOタク 川崎店", "pref": "神奈川県", "areas": ["東京", "神奈川"], "area_text": "川崎市・横浜市、東京の大田区・世田谷区・目黒区・杉並区", "shop": [35.519, 139.712], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://www.growing-group.co.jp/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード・交通系電子マネー・PayPayなど", "url": "https://www.growing-group.co.jp/", "review_q": "COCOタク 川崎店 神奈川", "review_name": "COCOタク 川崎店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "カード払い可", "PayPay可"]}, {"id": "D789b979", "name": "COCOタク 横浜店", "pref": "神奈川県", "areas": ["東京", "神奈川"], "area_text": "横浜市中区・西区・南区・保土ケ谷区・港南区・磯子区、神奈川全域・23区も相談", "shop": [35.443, 139.63], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://cocotaxi-yokohama.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金", "url": "https://cocotaxi-yokohama.com/", "review_q": "COCOタク 横浜店 神奈川", "review_name": "COCOタク 横浜店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "points": ["24時間受付"]}, {"id": "Dfc12ca3", "name": "COCOタク 横浜港北店", "pref": "神奈川県", "areas": ["神奈川"], "area_text": "横浜市（港北区・神奈川区・西区・中区・都筑区・鶴見区）を中心に神奈川県全域", "shop": [35.493, 139.627], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://cocotaxi-yokohama-kouhoku.com/", "pick": {"yen": 0, "unsure": false}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード・交通系電子マネー・QRコード決済（送迎後）", "url": "https://cocotaxi-yokohama-kouhoku.com/", "review_q": "COCOタク 横浜港北店 神奈川", "review_name": "COCOタク 横浜港北店", "hours": "0-24", "flex": false, "closed": [3], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "カード払い可"]}, {"id": "Da1ed552", "name": "COCOタク 横浜磯子店", "pref": "神奈川県", "areas": ["東京", "神奈川"], "area_text": "磯子区を中心に、事前予約で神奈川全域・状況により東京も", "shop": [35.395, 139.618], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://pet-taxi-yokohama-isogo.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード・QRコード決済", "url": "https://pet-taxi-yokohama-isogo.com/", "review_q": "COCOタク 横浜磯子店 神奈川", "review_name": "COCOタク 横浜磯子店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "カード払い可"]}, {"id": "Dbf4a40c", "name": "COCOタク 湘南平塚店", "pref": "神奈川県", "areas": ["神奈川"], "area_text": "平塚市と近隣市町村、小田原市", "shop": [35.345, 139.358], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}, "tax": "税込", "src": "https://coco-taxi-shonan-hiratuka.com/"}, "pay": "", "url": "https://coco-taxi-shonan-hiratuka.com/", "review_q": "COCOタク 湘南平塚店 神奈川", "review_name": "COCOタク 湘南平塚店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["24時間受付"]}, {"id": "D0d611b0", "name": "COCOタク 湘南店", "pref": "神奈川県", "areas": ["神奈川"], "area_text": "藤沢・茅ヶ崎・鎌倉・大和・綾瀬・海老名・寒川・横浜など", "shop": [35.352, 139.497], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "pick": {"per": 165}, "back": {}, "roundContinuous": true, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 22, "to": 8, "flat": 3300}, "tax": "", "src": "https://www.cocotaku-shonan.com/料金プラン"}, "pay": "", "url": "https://www.cocotaku-shonan.com/", "review_q": "COCOタク 湘南店 神奈川", "review_name": "COCOタク 湘南店", "hours": "0-24", "flex": false, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "car_type": "軽バン", "limits": ["車：軽バン", "大型犬2頭OK", "2頭OK", "同乗は2人まで"], "points": ["当日予約可", "24時間受付", "前日までキャンセル無料"]}, {"id": "Dd6859ef", "name": "COCOタク 神奈川中央店", "pref": "神奈川県", "areas": ["東京", "神奈川", "静岡"], "area_text": "神奈川県全域、東京都多摩地区、静岡県東部（海老名・座間・大和・綾瀬が中心）", "shop": [35.446, 139.391], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://coco-pettaxi-kanagawa-chuo.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード・QRコード決済", "url": "https://coco-pettaxi-kanagawa-chuo.com/", "review_q": "COCOタク 神奈川中央店 神奈川", "review_name": "COCOタク 神奈川中央店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "カード払い可"]}, {"id": "D3cc975b", "name": "COCOタク 神奈川北店", "pref": "神奈川県", "areas": ["神奈川"], "area_text": "川崎市全区、横浜市（港北・鶴見・都筑・青葉・神奈川・保土ケ谷・緑・旭）、近隣も相談", "shop": [35.59, 139.6], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://cocotaxi-wans.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード・QRコード決済", "url": "https://cocotaxi-wans.com/", "review_q": "COCOタク 神奈川北店 神奈川", "review_name": "COCOタク 神奈川北店", "hours": "8-20", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "カード払い可"]}, {"id": "D227d031", "name": "COCOタク 西湘秦野店", "pref": "神奈川県", "areas": ["神奈川"], "area_text": "秦野・伊勢原・厚木・小田原・平塚を中心に長距離も相談", "shop": [35.375, 139.2], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://pet-taxi-cocotaku-hadano.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード", "url": "https://pet-taxi-cocotaku-hadano.com/", "long": true, "review_q": "COCOタク 西湘秦野店 神奈川", "review_name": "COCOタク 西湘秦野店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "カード払い可"]}, {"id": "De65cb2d", "name": "Legolas House（レゴラスハウス）", "pref": "神奈川県", "areas": ["神奈川"], "area_text": "", "shop": [35.513, 139.433], "fare": {"kind": "table", "table": [[5, 3850], [10, 4950], [15, 6050], [20, 7150], [25, 8250], [30, 9350], [35, 10450], [40, 11550], [45, 12650], [50, 13750]], "roundTable": [[5, 6160], [10, 7920], [15, 9680], [20, 11440], [25, 13200], [30, 14960], [35, 16720], [40, 18480], [45, 20240], [50, 22000]], "wait": {"free": 0, "unit": 30, "yen": 550}, "tax": "", "src": "https://www.legolashouse.com/price"}, "pay": "", "url": "https://www.legolashouse.com/", "review_q": "Legolas House 神奈川", "review_name": "Legolas House", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "car_type": "軽自動車", "limits": ["車：軽自動車", "同乗は1人まで"], "points": ["24時間受付"]}, {"id": "D945f580", "name": "ikimono care（イキモノケア）", "pref": "神奈川県", "areas": ["東京", "神奈川"], "area_text": "東京・神奈川（ほかは相談）", "shop": [35.42, 139.66], "fare": {"kind": "time", "time": {"first": [90, 5720], "unit": [15, 1430], "discount": {"min": 120, "rate": 0.05}}, "pick": {"km": 10, "yen": 0, "per": 825, "unit": 10}, "back": {"km": 10, "yen": 0, "per": 825, "unit": 10}, "tax": "税込", "src": "https://www.ikimonocare.com/"}, "pay": "", "url": "https://www.ikimonocare.com/", "review_q": "ikimono care 神奈川", "review_name": "ikimono care", "hours": "8-20", "flex": false, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "car_type": "大きめのワゴン（ハイエース）", "limits": ["車：大きめのワゴン（ハイエース）"], "points": ["当日予約可"]}, {"id": "D5604536", "name": "やこうDogはうす", "pref": "神奈川県", "areas": ["埼玉", "千葉", "東京", "神奈川"], "area_text": "横浜・川崎・東京中心。神奈川・千葉・埼玉、長距離も", "shop": [35.508, 139.676], "fare": {"base": [300, 1], "tiers": [[2, 50, 300], [51, 100, 250], [101, null, 200]], "tax": "税別", "src": "https://yakodoghouse.com/pet-taxi-price/", "pick": {"per": 150}, "back": {}, "wait": {"free": 30, "unit": 10, "yen": 300}, "night": {"from": 21, "to": 7, "rate": 0.2}, "fixed": [{"a": "羽田空港|東京国際空港", "b": "成田空港|成田国際空港", "yen": 28000, "toll": true, "label": "羽田空港⇔成田空港の固定料金、高速道路料金込み"}, {"a": "羽田空港|東京国際空港", "b": "横須賀基地|米海軍横須賀|Navy Lodge|ネイビーロッジ|横須賀市本町|横須賀市稲岡町|横須賀市楠ケ浦町|横須賀市楠ヶ浦町", "yen": 25000, "toll": true, "label": "羽田空港⇔横須賀（基地周辺）の固定料金、高速道路料金込み"}, {"a": "成田空港|成田国際空港", "b": "横須賀基地|米海軍横須賀|Navy Lodge|ネイビーロッジ|横須賀市本町|横須賀市稲岡町|横須賀市楠ケ浦町|横須賀市楠ヶ浦町", "yen": 38000, "toll": true, "label": "成田空港⇔横須賀（基地周辺）の固定料金、高速道路料金込み"}, {"a": "羽田空港|東京国際空港", "b": "横田基地", "yen": 26000, "toll": true, "label": "羽田空港⇔横田基地の固定料金、高速道路料金込み"}, {"a": "成田空港|成田国際空港", "b": "横田基地", "yen": 36000, "toll": true, "label": "成田空港⇔横田基地の固定料金、高速道路料金込み"}]}, "pay": "", "url": "https://yakodoghouse.com/", "long": true, "review_q": "やこうDogはうす 神奈川", "review_name": "やこうDogはうす", "hours": "", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": ["small"], "no": []}, "car_type": "軽自動車", "limits": ["車：軽自動車", "頭数で料金は変わらない", "現金のみ"], "points": ["大型犬OK", "往復の割引あり"]}, {"id": "Dc7b4703", "name": "わんにゃんハイヤー Angel Buggy", "pref": "神奈川県", "areas": ["神奈川"], "area_text": "", "shop": [35.568, 139.655], "fare": {"base": [800, 2], "tiers": [[3, null, 400]], "tax": "", "src": "https://www.angel-buggy.com/ryoukin.html", "pick": {"yen": 1300, "unsure": false}}, "pay": "", "url": "https://www.angel-buggy.com/", "review_q": "わんにゃんハイヤー Angel Buggy 神奈川", "review_name": "わんにゃんハイヤー Angel", "hours": "8-19", "flex": false, "closed": [], "lead_days": 0, "cut": 16, "animals": {"all": false, "only": false, "ok": [], "no": []}, "car_type": "軽自動車", "limits": ["車：軽自動車"], "points": ["当日予約可"]}, {"id": "D68f9d95", "name": "ペットタクシー Animals", "pref": "神奈川県", "areas": ["神奈川"], "area_text": "神奈川発、全国", "shop": [35.4, 139.591], "fare": {"base": [2500, 5], "tiers": [[6, 100, 300], [101, 200, 250], [201, null, 200]], "tax": "税込", "src": "https://h12150825.wixsite.com/taxi-animals", "pick": {"km": 3, "yen": 0, "per": 400, "unit": 2}, "back": {}, "wait": {"free": 15, "unit": 15, "yen": 300}, "night": {"from": 20, "to": 8, "rate": 0.2}}, "pay": "", "url": "https://h12150825.wixsite.com/taxi-animals", "long": true, "review_q": "ペットタクシー Animals 神奈川", "review_name": "Animals", "hours": "8-20", "flex": true, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": ["small", "bird", "fish"], "no": []}, "car_type": "ミニバン・ワゴン", "limits": ["車：ミニバン・ワゴン"], "points": ["飼い主さんの同乗無料"]}, {"id": "D8da1ced", "name": "ペットタクシー わんだにゃー", "pref": "神奈川県", "areas": ["東京", "神奈川"], "area_text": "神奈川・東京中心に全国", "shop": [35.339, 139.49], "fare": null, "pay": "JCBタクシーチケット取扱", "url": "https://wan.da-nya.com/", "long": true, "review_q": "ペットタクシー わんだにゃー 神奈川", "review_name": "わんだにゃー", "hours": "", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": true, "ok": [], "no": []}, "car_type": "軽自動車", "limits": ["車：軽自動車"]}, {"id": "Daed391e", "name": "ペットタクシー シアンシャ 厚木店", "pref": "神奈川県", "areas": ["神奈川"], "area_text": "厚木・伊勢原・海老名・愛甲郡", "shop": [35.441, 139.364], "fare": {"base": [660, 0], "tiers": [[1, null, 330]], "tax": "", "src": "https://chienchat.jp/atsugi/", "pick": {"per": 330}, "wait": {"free": 30, "unit": 30, "yen": 550}}, "pay": "現金・カード／終わったあと", "url": "https://chienchat.jp/atsugi/", "review_q": "ペットタクシー シアンシャ 厚木店 神奈川", "review_name": "シアンシャ 厚木店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "car_type": "軽バン", "limits": ["車：軽バン"], "points": ["24時間受付", "ケージを無料で使える", "前日までキャンセル無料", "カード払い可"]}, {"id": "D0437ae3", "name": "ペットタクシー シアンシャ 鎌倉店", "pref": "神奈川県", "areas": ["神奈川"], "area_text": "鎌倉・逗子・葉山中心、藤沢・茅ヶ崎など", "shop": [35.319, 139.551], "fare": {"base": [660, 0], "tiers": [[1, null, 330]], "tax": "", "src": "https://chienchat.jp/kamakura/", "pick": {"per": 330}, "wait": {"free": 30, "unit": 30, "yen": 550}}, "pay": "現金・カード／終わったあと", "url": "https://chienchat.jp/kamakura/", "review_q": "ペットタクシー シアンシャ 鎌倉店 神奈川", "review_name": "シアンシャ 鎌倉店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "car_type": "軽バン", "limits": ["車：軽バン"], "points": ["24時間受付", "大型犬OK", "ケージを無料で使える", "前日までキャンセル無料"]}, {"id": "D5f32b1e", "name": "三和交通 ペットタクシー", "pref": "神奈川県", "areas": ["埼玉", "東京", "神奈川"], "area_text": "横浜市北部、東京の多摩の一部、埼玉の和光・朝霞・志木など（23区・武蔵野・三鷹は不可）", "shop": null, "fare": null, "pay": "", "url": "https://www.sanwakoutsu.co.jp/special/pet/", "review_q": "三和交通 ペットタクシー 神奈川", "review_name": "三和交通", "hours": "", "flex": false, "closed": [], "lead_days": 1, "cut": null, "animals": {"all": false, "only": false, "ok": ["small"], "no": []}, "car_type": "セダン・ワゴン", "limits": ["車：セダン・ワゴン", "同乗は4人まで"], "points": ["大型犬OK"]}, {"id": "Daf1e25b", "name": "湘南Dog Life College（ペットタクシー）", "pref": "神奈川県", "areas": ["神奈川"], "area_text": "", "shop": [35.264, 139.152], "fare": {"base": [2000, 5], "tiers": [[6, null, 200]], "tax": "税抜", "src": "https://www.shonan-dog-college.jp/taxi", "wait": {"free": 0, "unit": 10, "yen": 200}}, "pay": "", "url": "https://www.shonan-dog-college.jp/taxi", "review_q": "湘南Dog Life College 神奈川", "review_name": "湘南Dog Life", "hours": "9-18", "flex": false, "closed": [0, 6], "lead_days": 3, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}}, {"id": "D0b50c1a", "name": "湘南ペットハイヤー", "pref": "神奈川県", "areas": ["埼玉", "千葉", "東京", "神奈川"], "area_text": "神奈川・関東近県中心、全国（島しょ除く）", "shop": [35.335, 139.349], "fare": null, "pay": "", "url": "https://www.shonan-web.com/sub6.html", "long": true, "review_q": "湘南ペットハイヤー 神奈川", "review_name": "湘南ペットハイヤー", "hours": "", "flex": false, "closed": [], "lead_days": 3, "cut": null, "animals": {"all": false, "only": false, "ok": ["bird", "reptile", "fish"], "no": []}, "car_type": "軽自動車", "limits": ["車：軽自動車", "大型犬2頭OK"]}, {"id": "D06b72ea", "name": "鎌倉ペットタクシー", "pref": "神奈川県", "areas": ["神奈川"], "area_text": "", "shop": [35.354, 139.531], "fare": {"base": [660, 0], "tiers": [[1, null, 300]], "perkmFromStart": true, "pick": {"per": 300}, "night": {"from": 21, "to": 9, "unknown": true}, "tax": "", "src": "https://pets-taxi.net/ja/kamakurapettaxi"}, "pay": "", "url": "https://pets-taxi.net/ja/kamakurapettaxi", "review_q": "鎌倉ペットタクシー 神奈川", "review_name": "鎌倉ペットタクシー", "hours": "", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "car_type": "軽バン", "limits": ["車：軽バン"]}, {"id": "D40a4aa0", "name": "COCOタク さいたま南店", "pref": "埼玉県", "areas": ["埼玉", "東京"], "area_text": "さいたま市中心に県南部、東京の一部", "shop": [35.846, 139.66], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "pick": {"per": 165, "rate": 0.5}, "wait": {"free": 10, "unit": 10, "yen": 220}, "tax": "税込", "src": "https://cocotaxi-saitama.com/"}, "pay": "現金・カード・PayPay等", "url": "https://cocotaxi-saitama.com/", "review_q": "COCOタク さいたま南店 埼玉", "review_name": "COCOタク さいたま南店", "hours": "0-24", "flex": false, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "car_type": "軽バン", "limits": ["車：軽バン", "2〜3頭OK", "同乗は3人まで"], "points": ["当日予約可", "24時間受付", "大型犬OK", "スロープつき"]}, {"id": "Dfcb8480", "name": "COCOタク 埼玉川越店", "pref": "埼玉県", "areas": ["埼玉"], "area_text": "川越中心に所沢・入間・狭山・飯能・熊谷など。隣県・全国も", "shop": [35.981, 139.479], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "pick": {"per": 165}, "tax": "", "src": "https://pet-taxi-saitama-kawagoe.jp/"}, "pay": "現金・カード・QR", "url": "https://pet-taxi-saitama-kawagoe.jp/", "long": true, "review_q": "COCOタク 埼玉川越店 埼玉", "review_name": "COCOタク 埼玉川越店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "limits": ["同乗は3人まで"], "points": ["24時間受付", "カード払い可"]}, {"id": "D853ae97", "name": "COCOタク 埼玉春日部店", "pref": "埼玉県", "areas": ["茨城", "栃木", "群馬", "埼玉", "千葉"], "area_text": "春日部中心、埼玉東部、茨城（古河・五霞・坂東）、千葉（野田・柏・流山）、栃木（小山・野木）、群馬（館林・邑楽）の一部", "shop": [35.96, 139.77], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://pet-taxi-kasukabe.com/", "pick": {"per": 165, "kmMode": "nearest"}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}, "notes": ["高速料金は料金に含まれます。"]}, "pay": "現金・カード・QR", "url": "https://pet-taxi-kasukabe.com/", "review_q": "COCOタク 埼玉春日部店 埼玉", "review_name": "COCOタク 埼玉春日部店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "car_type": "軽自動車", "limits": ["同乗は2人まで", "50kgまで", "大型犬3頭以上OK"], "points": ["24時間受付", "前日までキャンセル無料"], "anywhere": true, "ng_prefs": ["沖縄"], "long": true, "far": ["北海道", "青森", "岩手", "宮城", "秋田", "山形", "福島", "東京", "神奈川", "新潟", "富山", "石川", "福井", "山梨", "長野", "岐阜", "静岡", "愛知", "三重", "滋賀", "京都", "大阪", "兵庫", "奈良", "和歌山", "鳥取", "島根", "岡山", "広島", "山口", "徳島", "香川", "愛媛", "高知", "福岡", "佐賀", "長崎", "熊本", "大分", "宮崎", "鹿児島"]}, {"id": "D83f23cc", "name": "COCOタク 川口店", "pref": "埼玉県", "areas": ["埼玉", "東京"], "area_text": "川口市を中心に東京・埼玉", "shop": [35.836, 139.738], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://cocokawaguchi.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード", "url": "https://cocokawaguchi.com/", "review_q": "COCOタク 川口店 埼玉", "review_name": "COCOタク 川口店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "カード払い可"]}, {"id": "D2a4caa6", "name": "COCOタク 練馬店", "pref": "埼玉県", "areas": ["埼玉", "東京"], "area_text": "新座市を中心に東京の練馬区・杉並区・世田谷区・板橋区、埼玉の和光・朝霞・志木・所沢・富士見・三芳", "shop": [35.778, 139.569], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://pet-taxi-nerima.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード・QRコード決済", "url": "https://pet-taxi-nerima.com/", "review_q": "COCOタク 練馬店 埼玉", "review_name": "COCOタク 練馬店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "カード払い可"]}, {"id": "D3cc1cce", "name": "ペットケア151A", "pref": "埼玉県", "areas": ["埼玉", "東京"], "area_text": "川口・蕨・草加・戸田、東京の北区・足立・板橋。緊急は全国", "shop": [35.808, 139.724], "fare": {"base": [3000, 15], "tiers": [[16, 25, 280], [26, 50, 230], [51, 100, 180], [101, null, 150]], "tax": "税抜", "src": "https://petcare-151a.com/price.html", "wait": {"free": 30, "unit": 30, "yen": 1000}, "night": {"from": 22, "to": 5, "rate": 0.2}}, "pay": "", "url": "https://petcare-151a.com/pettaxi.html", "review_q": "ペットケア151A 埼玉", "review_name": "ペットケア151A", "hours": "", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": ["small", "reptile", "fish"], "no": []}, "car_type": "軽バン", "limits": ["車：軽バン"]}, {"id": "Dcfbfbf2", "name": "COCOタク 船橋店", "pref": "千葉県", "areas": ["千葉"], "area_text": "船橋市・鎌ケ谷市・習志野市・浦安市・千葉市・江戸川区・葛飾区・成田空港・羽田空港など", "shop": [35.68, 139.987], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://cocotaku-funabashi.moe/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード", "url": "https://cocotaku-funabashi.moe/", "review_q": "COCOタク 船橋店 千葉", "review_name": "COCOタク 船橋店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "カード払い可"]}, {"id": "De3f35f2", "name": "コインペットタクシー シエロ", "pref": "千葉県", "areas": ["埼玉", "千葉", "東京"], "area_text": "東京23区・都下、千葉、埼玉の一部", "shop": [35.787, 139.903], "fare": {"base": [550, 3], "tiers": [[4, null, 110]], "pick": {"km": 3, "yen": 550, "per": 110}, "back": {"bands": [[4, 0], [10, 550]], "halfRide": true}, "wait": {"first": [20, 550], "free": 0, "unit": 10, "yen": 110, "after": [60, 220]}, "night": {"bands": [[20, 22, 1100], [22, 24, 2200], [0, 5, 3300], [5, 7, 2200], [7, 8, 1100]], "by": "start"}, "tax": "税込", "src": "https://pettaxi.jp/", "fixed": [{"a": "市川市|松戸市|船橋市", "b": "羽田空港|東京国際空港", "yen": 10000, "toll": true, "label": "羽田空港送迎 市川市・松戸市・船橋市から、高速道路料金込み"}, {"a": "市川市|松戸市|船橋市", "b": "成田空港|成田国際空港", "yen": 15000, "toll": true, "label": "成田空港送迎 市川市・松戸市・船橋市から、高速道路料金込み"}]}, "pay": "", "url": "https://pettaxi.jp/", "review_q": "コインペットタクシー シエロ 千葉", "review_name": "コインペットタクシー シエロ", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": ["small", "bird", "reptile"], "no": []}, "car_type": "軽自動車", "limits": ["車：軽自動車", "大型犬2頭OK", "同乗は2人まで", "現金のみ"]}, {"id": "D3c85024", "name": "ペットタクシー パールのしっぽ", "pref": "千葉県", "areas": ["千葉"], "area_text": "千葉市中心、県内外の遠方も（事前予約）", "shop": [35.607, 140.106], "fare": {"base": [1500, 5], "tiers": [[6, null, 200]], "pick": {"km": 5, "yen": 0, "per": 100}, "tax": "", "src": "https://pearlno-shippo.com/"}, "pay": "", "url": "https://pearlno-shippo.com/", "review_q": "ペットタクシー パールのしっぽ 千葉", "review_name": "パールのしっぽ", "hours": "9-21", "flex": false, "closed": [4], "lead_days": 0, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["当日予約可", "大型犬OK"]}, {"id": "Dedcfcd2", "name": "動物苑（ペット送迎）", "pref": "千葉県", "areas": ["茨城", "千葉"], "area_text": "千葉・茨城中心（松戸・柏・牛久）", "shop": null, "fare": {"base": [2500, 5], "tiers": [[6, null, 250]], "tax": "", "src": "https://www.pet594.com/pet-transport/", "pick": {"per": 250}, "wait": {"free": 0, "unit": 10, "yen": 350}}, "pay": "", "url": "https://www.pet594.com/pet-transport/", "review_q": "動物苑 千葉", "review_name": "動物苑", "hours": "", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}}, {"id": "Dc28c19e", "name": "ワンワンハウス（ペットタクシー）", "pref": "群馬県", "areas": ["群馬"], "area_text": "", "shop": [36.4, 139.06], "fare": {"base": [5800, 10], "tiers": [[11, 100, 330], [101, 200, 300], [201, null, 270]], "tax": "税別", "src": "https://wan-wan-house.com/pet-taxi/", "pick": {"km": 5, "yen": 1600, "per": 260}, "back": {"km": 5, "yen": 1600, "per": 260}, "wait": {"free": 0, "unit": 30, "yen": 2500}, "night": {"from": 22, "to": 5, "rate": 0.3}}, "pay": "現金・カード・電子マネー・交通系IC・QR", "url": "https://wan-wan-house.com/pet-taxi/", "review_q": "ワンワンハウス 群馬", "review_name": "ワンワンハウス", "hours": "9-19", "flex": false, "closed": [4], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "car_type": "軽バン", "limits": ["車：軽バン", "同乗は2人まで"], "points": ["飼い主さんの同乗無料", "介助のサポートあり", "カード払い可"]}, {"id": "Dc05105b", "name": "COCOタク 新札幌店", "pref": "北海道", "areas": ["北海道"], "area_text": "札幌市と北海道全域", "shop": [43.03, 141.47], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://pet-taxi-sc.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード（送迎後）", "url": "https://pet-taxi-sc.com/", "review_q": "COCOタク 新札幌店 北海道", "review_name": "COCOタク 新札幌店", "hours": "0-24", "flex": true, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "深夜・早朝も相談可", "カード払い可"]}, {"id": "Db405639", "name": "D-RIDE（ペットタクシー）", "pref": "北海道", "areas": ["北海道"], "area_text": "札幌・北広島・江別と近郊（北海道全域も相談）", "shop": [42.99, 141.45], "fare": {"base": [2980, 7], "tiers": [[8, null, 150]], "tax": "税込", "src": "https://d-ride.jp/pettaxi.html", "pick": {"yen": 0}, "wait": {"free": 30, "unit": 10, "yen": 200}, "night": {"from": 22, "to": 7, "rate": 0.2}, "round": 10}, "pay": "現金・カード・電子決済", "url": "https://d-ride.jp/pettaxi.html", "review_q": "D-RIDE 北海道", "review_name": "D-RIDE", "hours": "8-18", "flex": true, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "car_type": "軽バン", "limits": ["車：軽バン", "大型犬3頭まで", "同乗は3人まで"], "points": ["当日予約可", "カード払い可"]}, {"id": "D44948b6", "name": "ぺトタク（札幌・小樽）", "pref": "北海道", "areas": ["北海道"], "area_text": "札幌・小樽近郊", "shop": null, "fare": {"base": [3300, 5], "tiers": [[6, 200, 150], [201, null, 120]], "tax": "税込", "src": "https://pet-tax.com/price", "pick": {"yen": 900, "unsure": false}, "wait": {"free": 10, "unit": 10, "yen": 200}}, "pay": "カード・現金・コンビニ後払い", "url": "https://pet-tax.com/", "review_q": "ぺトタク 北海道", "review_name": "ぺトタク", "hours": "8-20", "flex": true, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "car_type": "軽自動車", "limits": ["車：軽自動車", "同乗は1人まで"], "points": ["当日予約可", "カード払い可"]}, {"id": "D13b7c6f", "name": "ペット専用タクシー aiai", "pref": "北海道", "areas": ["北海道"], "area_text": "札幌・北海道全域（新千歳空港の送迎パックも）", "shop": [43.05, 141.405], "fare": {"base": [3300, 0], "tiers": [[1, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://pet-taxi-aiai.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 0, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 9, "flat": 3300, "by": "start"}, "fixed": [{"a": "札幌市", "b": "新千歳空港|千歳空港", "yen": 20000, "cap": true, "label": "千歳空港⇔札幌市内の送迎パック便"}]}, "pay": "現金・PayPay（カード・QRの記載も）／送迎後", "url": "https://pet-taxi-aiai.com/", "review_q": "ペットタクシー aiai 札幌", "review_name": "aiai", "hours": "0-24", "flex": false, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "car_type": "軽バン", "limits": ["車：軽バン", "大型犬2頭OK", "2〜3頭OK", "同乗は2人まで"], "points": ["当日予約可", "24時間受付", "往復の割引あり"]}, {"id": "D1f53c72", "name": "COCOタク岩手盛岡店", "pref": "岩手県", "areas": ["岩手"], "area_text": "盛岡市・隣接エリア（県内のほかは相談）", "shop": [39.667, 141.142], "fare": {"base": [3300, 10], "tiers": [[11, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://cocomorioka.iwate.jp/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}}, "pay": "現金のみ（キャッシュレスは順次）", "url": "https://cocomorioka.iwate.jp/", "review_q": "COCOタク岩手盛岡店 岩手", "review_name": "COCOタク岩手盛岡店", "hours": "9-19", "flex": false, "closed": [0, 6], "lead_days": 0, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "car_type": "軽自動車", "limits": ["車：軽自動車", "2〜3頭OK", "同乗は3人まで", "現金のみ"], "points": ["当日予約可", "深夜・早朝の割増なし", "追加料金なし"]}, {"id": "D18363bd", "name": "COCOタク 仙台店", "pref": "宮城県", "areas": ["宮城"], "area_text": "仙台市を中心に近郊市町村", "shop": [38.33, 140.86], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://pet-taxi-sendai.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード・QRコード決済", "url": "https://pet-taxi-sendai.com/", "review_q": "COCOタク 仙台店 宮城", "review_name": "COCOタク 仙台店", "hours": "8-18", "flex": true, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "カード払い可"]}, {"id": "D4adf70b", "name": "PETRIP", "pref": "宮城県", "areas": ["宮城"], "area_text": "仙台・名取・利府・多賀城・塩竈・富谷（ほかもできる限り）", "shop": null, "fare": {"base": [2900, 5], "tiers": [[6, 50, 160], [51, null, 140]], "pick": {"yen": 1000, "unknownOver": 10}, "pickEachLeg": true, "wait": {"free": 100000, "unit": 10, "yen": 0}, "night": {"from": 20, "to": 8, "flat": 3000}, "tax": "", "src": "https://petrip.co.jp/"}, "pay": "現金・PayPay", "url": "https://petrip.co.jp/", "review_q": "PETRIP 宮城", "review_name": "PETRIP", "hours": "6-23", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "car_type": "軽自動車", "limits": ["車：軽自動車", "多頭OK"], "points": ["飼い主さんの同乗無料", "介助のサポートあり", "大型犬OK"]}, {"id": "D30e1838", "name": "ニャンワンクラブ（ペットタクシー）", "pref": "宮城県", "areas": ["宮城"], "area_text": "", "shop": [38.27, 140.85], "fare": null, "pay": "", "url": "https://nyanwan.jp/", "long": true, "review_q": "ニャンワンクラブ 宮城", "review_name": "ニャンワンクラブ", "hours": "9-18", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": ["small", "bird"], "no": []}, "car_type": "軽バン", "limits": ["車：軽バン"], "points": ["多頭OK", "カード払い可"]}, {"id": "D1132ff9", "name": "冨士タクシー（ペットタクシー）", "pref": "石川県", "areas": ["石川"], "area_text": "金沢・白山・野々市・内灘", "shop": null, "fare": null, "pay": "", "url": "https://www.fuji-taxinet.jp/service/pet-taxi.php", "review_q": "冨士タクシー 石川", "review_name": "冨士タクシー", "hours": "", "flex": false, "closed": [], "lead_days": 1, "cut": null, "animals": {"all": false, "only": false, "ok": ["small", "bird", "reptile"], "no": []}, "car_type": "セダン・ワゴン", "limits": ["車：セダン・ワゴン", "同乗は4人まで"]}, {"id": "Da40f372", "name": "ペットタクシー With☆（ウィズ）", "pref": "山梨県", "areas": ["山梨"], "area_text": "全国（長距離の直行便が中心）", "shop": [35.62, 138.555], "fare": null, "pay": "前払い（振込・メールで届くカード決済）", "url": "https://pet-taxi.sakura.ne.jp/", "long": true, "review_q": "ペットタクシー With☆ 山梨", "review_name": "With☆", "hours": "", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "limits": ["頭数で料金は変わらない"], "points": ["大型犬OK", "カード払い可"]}, {"id": "Dd472236", "name": "ペットタクシー COCOタク静岡", "pref": "静岡県", "areas": ["静岡"], "area_text": "静岡市・隣接エリア（県内のほかもできる限り）", "shop": [34.993, 138.385], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://cocotaxi-shizuoka.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}, "roundContinuous": true}, "pay": "現金・カード・電子マネー・QRコード決済", "url": "https://cocotaxi-shizuoka.com/", "review_q": "ペットタクシー COCOタク静岡 静岡", "review_name": "COCOタク静岡", "hours": "0-24", "flex": true, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": ["small"], "no": []}, "car_type": "軽自動車", "limits": ["車：軽自動車", "2〜3頭OK", "同乗は3人まで", "大型犬3頭まで"], "points": ["深夜・早朝も相談可", "前日までキャンセル無料", "カード払い可"]}, {"id": "Dc2d8672", "name": "COCOタク 三河豊田店", "pref": "愛知県", "areas": ["愛知"], "area_text": "豊田市を中心に岡崎・刈谷・安城・西尾・豊橋・豊川・蒲郡・新城・田原など三河地方", "shop": [35.03, 137.15], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://pet-taxi-aichi-mikawa.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金のみ", "url": "https://pet-taxi-aichi-mikawa.com/", "review_q": "COCOタク 三河豊田店 愛知", "review_name": "COCOタク 三河豊田店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "limits": ["現金のみ"], "points": ["24時間受付"]}, {"id": "D7d26cb4", "name": "COCOタク 名古屋尾張店", "pref": "愛知県", "areas": ["岐阜", "愛知"], "area_text": "江南市を拠点に愛知県・岐阜県の全域（名古屋市・尾張が中心）", "shop": [35.33, 136.87], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://pet-taxi-nagoya-owari.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード・電子マネー・QRコード決済", "url": "https://pet-taxi-nagoya-owari.com/", "review_q": "COCOタク 名古屋尾張店 愛知", "review_name": "COCOタク 名古屋尾張店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "深夜・早朝も相談可", "カード払い可", "追加料金なし"]}, {"id": "D6c3b09b", "name": "COCOタク 愛知稲沢店", "pref": "愛知県", "areas": ["岐阜", "愛知", "三重"], "area_text": "愛知県全域、三重県（桑名・いなべ・四日市など）、岐阜県（海津・羽島・岐阜など）", "shop": [35.23, 136.76], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://cocotaku-inazawa-aichi.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード・電子マネー・QRコード決済", "url": "https://cocotaku-inazawa-aichi.com/", "review_q": "COCOタク 愛知稲沢店 愛知", "review_name": "COCOタク 愛知稲沢店", "hours": "0-24", "flex": true, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": ["small", "bird", "reptile"], "no": []}, "points": ["24時間受付", "カード払い可"]}, {"id": "D611ee5f", "name": "COCOタク 知多武豊店", "pref": "愛知県", "areas": ["愛知"], "area_text": "知多・三河が中心に愛知県全域（名古屋・豊橋・豊田など）", "shop": [34.85, 136.91], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://pet-taxi-aichi-chita-taketoyo.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・QRコード決済・カード", "url": "https://pet-taxi-aichi-chita-taketoyo.com/", "review_q": "COCOタク 知多武豊店 愛知", "review_name": "COCOタク 知多武豊店", "hours": "8-20", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "points": ["カード払い可"]}, {"id": "Df997a81", "name": "COCOタク 穂の国店", "pref": "愛知県", "areas": ["静岡", "愛知"], "area_text": "豊橋・東三河、西三河、静岡県の一部（湖西市・浜松市）、愛知県全域", "shop": [34.74, 137.42], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://pet-taxi-aicih-toyohashi-honokuni.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "", "url": "https://pet-taxi-aicih-toyohashi-honokuni.com/", "review_q": "COCOタク 穂の国店 愛知", "review_name": "COCOタク 穂の国店", "hours": "0-24", "flex": false, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": false, "only": false, "ok": ["small"], "no": []}, "points": ["当日予約可", "24時間受付", "深夜・早朝も相談可"]}, {"id": "D44cfd16", "name": "HAPPY WITH（ペットタクシー）", "pref": "愛知県", "areas": ["愛知"], "area_text": "", "shop": [35.135, 136.84], "fare": {"kind": "time", "time": {"first": [20, 4400], "unit": [10, 550], "maxKm": 20, "maxTotalKm": 20}, "off": {"from": 9, "to": 18, "perHour": 1650}, "pick": {"km": 3, "yen": 0, "per": 280}, "tax": "税込", "src": "https://happywith.pet/price/"}, "pay": "現金（降りるとき）・事前の振込。カード・QRは不可", "url": "https://happywith.pet/pettaxi/", "review_q": "HAPPY WITH 愛知", "review_name": "HAPPY WITH", "hours": "8-20", "flex": false, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": false, "only": false, "ok": ["small"], "no": []}, "car_type": "軽バン", "limits": ["車：軽バン"], "points": ["当日予約可"]}, {"id": "D1834601", "name": "ZEROペットタクシー", "pref": "滋賀県", "areas": ["滋賀"], "area_text": "滋賀県（栗東・守山・草津など）", "shop": [35.03, 135.995], "fare": null, "pay": "現金・カード・交通系IC・QR", "url": "https://zero808.co.jp/pettaxi/", "review_q": "ZEROペットタクシー 滋賀", "review_name": "ZEROペットタクシー", "hours": "", "flex": false, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": false, "only": false, "ok": ["small", "bird"], "no": []}, "points": ["当日予約可", "24時間受付", "カード払い可"]}, {"id": "D7f0d2a2", "name": "COCOタク 京都店", "pref": "京都府", "areas": ["滋賀", "京都"], "area_text": "京都・滋賀", "shop": [34.98, 135.775], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}, "tax": "税込", "src": "https://pet-taxi-kyoto.com/", "pickOnce": true}, "pay": "", "url": "https://pet-taxi-kyoto.com/", "review_q": "COCOタク 京都店 京", "review_name": "COCOタク 京都店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["24時間受付"]}, {"id": "Dc9d8a2b", "name": "PetTAXI24", "pref": "京都府", "areas": ["京都"], "area_text": "京都・木津川", "shop": [34.737, 135.82], "fare": {"base": [3300, 20], "tiers": [[21, null, 110, 10]], "tax": "税込", "night": {"from": 21, "to": 6, "flat": 3300}, "src": "https://j-pettaxi.com/"}, "pay": "", "url": "https://j-pettaxi.com/", "review_q": "PetTAXI24 京", "review_name": "PetTAXI24", "hours": "", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": ["small"], "no": ["bird", "reptile"]}, "limits": ["同乗は2人まで"], "points": ["24時間受付", "深夜・早朝も相談可", "大型犬OK", "カード払い可"]}, {"id": "D25bac67", "name": "ペットサポート てんりん", "pref": "京都府", "areas": ["京都"], "area_text": "京都中心、全国も", "shop": [34.985, 135.759], "fare": {"base": [3000, 10], "tiers": [[11, 100, 200], [101, 200, 120], [201, null, 100]], "pick": {"km": 10, "yen": 0, "per": 100}, "wait": {"free": 20, "unit": 10, "yen": 300}, "night": {"from": 21, "to": 9, "rate": 0.25}, "tax": "税別", "src": "https://ten-rin.jp/taxi/", "fixed": [{"pref": ["京都", "滋賀", "大阪"], "b": "伊丹空港|大阪国際空港", "yen": 12000, "round": 21000, "tax": true, "label": "京都府・滋賀県・大阪府から伊丹空港の空港送迎"}, {"pref": ["京都", "滋賀", "大阪"], "b": "関西国際空港|関西空港|関空", "yen": 21000, "round": 37000, "tax": true, "label": "京都府・滋賀県・大阪府から関西国際空港の空港送迎"}, {"pref": ["京都", "滋賀", "大阪"], "b": "中部国際空港|セントレア", "yen": 40000, "round": 72000, "tax": true, "label": "京都府・滋賀県・大阪府から中部空港の空港送迎"}]}, "pay": "", "url": "https://ten-rin.jp/", "long": true, "review_q": "ペットサポート てんりん 京", "review_name": "ペットサポート てんりん", "hours": "9-21", "flex": true, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "car_type": "軽自動車", "limits": ["車：軽自動車"], "points": ["当日予約可", "24時間受付", "深夜・早朝の割増なし", "前日までキャンセル無料"]}, {"id": "Dfc6c94f", "name": "木谷わんわんタクシー", "pref": "京都府", "areas": ["京都"], "area_text": "京都中心（乗るか降りるかが営業エリア内なら他府県も）", "shop": [35.03, 135.75], "fare": {"kind": "time", "time": {"first": [60, 6280], "unit": [30, 3140]}, "tax": "税込", "src": "https://kitani11taxi.com/"}, "pay": "", "url": "https://kitani11taxi.com/", "review_q": "木谷わんわんタクシー 京", "review_name": "木谷わんわんタクシー", "hours": "", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["大型犬OK"]}, {"id": "D7d574bf", "name": "ARC（アルク）Pet Taxi & Pet Sitter", "pref": "大阪府", "areas": ["滋賀", "京都", "大阪", "兵庫", "奈良", "和歌山"], "area_text": "関西全域（大阪・兵庫・京都・奈良）", "shop": [34.762, 135.516], "fare": {"base": [3300, 10], "tiers": [[11, 100, 220], [101, null, 110]], "tax": "", "src": "https://pet-arc.com/price/", "pick": {"km": 10, "yen": 0, "per": 110}, "wait": {"free": 20, "unit": 10, "yen": 330}}, "pay": "", "url": "https://pet-arc.com/", "review_q": "ARCPet Taxi & Pet Sitter 大阪", "review_name": "ARCPet Taxi", "hours": "", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": ["small", "bird"], "no": []}, "limits": ["頭数で料金は変わらない"]}, {"id": "D436a86d", "name": "COCOタク 南大阪店", "pref": "大阪府", "areas": ["滋賀", "京都", "大阪", "兵庫", "奈良", "和歌山"], "area_text": "富田林市を拠点に堺市・大阪狭山市・河内長野市、大阪・奈良・和歌山など近畿一円", "shop": [34.49, 135.59], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://coco-taxi-minami-osaka.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード", "url": "https://coco-taxi-minami-osaka.com/", "review_q": "COCOタク 南大阪店 大阪", "review_name": "COCOタク 南大阪店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "カード払い可"]}, {"id": "D7d5e5d1", "name": "COCOタク 大阪・東住吉店", "pref": "大阪府", "areas": ["大阪"], "area_text": "大阪市", "shop": [34.61, 135.53], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}, "tax": "税込", "src": "https://pet-cocotaku-higashi-sumiyoshi.com/"}, "pay": "", "url": "https://pet-cocotaku-higashi-sumiyoshi.com/", "review_q": "COCOタク 大阪・東住吉店 大阪", "review_name": "COCOタク 大阪・東住吉店", "hours": "0-24", "flex": true, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "追加料金なし"]}, {"id": "D9895b9b", "name": "COCOタク 大阪柏原店", "pref": "大阪府", "areas": ["滋賀", "京都", "大阪", "兵庫", "奈良", "和歌山"], "area_text": "柏原市・八尾市・藤井寺市・羽曳野市・松原市・堺市・大阪市（天王寺・阿倍野・中央・平野）、関西全域", "shop": [34.58, 135.63], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}, "tax": "", "src": "https://cocotaxi-kashiwara.com/price/"}, "pay": "現金・キャッシュレス決済", "url": "https://cocotaxi-kashiwara.com/", "review_q": "COCOタク 大阪柏原店 大阪", "review_name": "COCOタク 大阪柏原店", "hours": "0-24", "flex": false, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["当日予約可", "24時間受付"]}, {"id": "D3413153", "name": "COCOタク 守口店", "pref": "大阪府", "areas": ["大阪"], "area_text": "守口市を拠点に門真・枚方・高槻・茨木・吹田など北河内・三島", "shop": [34.73, 135.57], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}, "tax": "税込", "src": "https://coco-taxi-osaka-moriguchi.com/"}, "pay": "", "url": "https://coco-taxi-osaka-moriguchi.com/", "review_q": "COCOタク 守口店 大阪", "review_name": "COCOタク 守口店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["24時間受付"]}, {"id": "D713b363", "name": "COCOタク 新大阪店", "pref": "大阪府", "areas": ["滋賀", "京都", "大阪", "兵庫", "奈良", "和歌山"], "area_text": "大阪市内と近隣市町、兵庫県の一部、伊丹・関西空港", "shop": [34.74, 135.5], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3000}, "tax": "税込", "src": "https://pet-taxi-coco-taku-shin-osaka.com/#section-109"}, "pay": "現金・カード・各種ペイ（送迎後）", "url": "https://pet-taxi-coco-taku-shin-osaka.com/", "review_q": "COCOタク 新大阪店 大阪", "review_name": "COCOタク 新大阪店", "hours": "", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["カード払い可", "追加料金なし"]}, {"id": "D91cc62f", "name": "COCOタク 東大阪店", "pref": "大阪府", "areas": ["大阪"], "area_text": "東大阪市を拠点に大阪東部", "shop": [34.68, 135.62], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}, "tax": "税込", "src": "https://cocotaku-higashiosaka.com/price/"}, "pay": "現金・カード・QRコード決済", "url": "https://cocotaku-higashiosaka.com/", "review_q": "COCOタク 東大阪店 大阪", "review_name": "COCOタク 東大阪店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "カード払い可"]}, {"id": "Db8bafea", "name": "Comasuke（コマスケ）", "pref": "大阪府", "areas": ["滋賀", "京都", "大阪", "兵庫", "奈良", "和歌山"], "area_text": "茨木・高槻・豊中など、京都市・亀岡・宇治など。近畿一円・全国", "shop": [34.857, 135.548], "fare": {"base": [3000, 5], "tiers": [[6, null, 180]], "pick": {"per": 180}, "back": {}, "wait": {"free": 0, "unit": 10, "yen": 300}, "night": {"from": 21, "to": 7, "flat": 4500}, "tax": "税抜", "src": "https://comasuke.com/", "round": 10}, "pay": "現金・カード・電子マネー・QR", "url": "https://comasuke.com/", "long": true, "review_q": "Comasuke 大阪", "review_name": "Comasuke", "hours": "0-24", "flex": false, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "car_type": "軽自動車", "limits": ["車：軽自動車", "2頭OK", "同乗は2人まで"], "points": ["当日予約可", "24時間受付", "大型犬OK", "前日までキャンセル無料"]}, {"id": "D6125f28", "name": "DOG HAIR STUDIO KEN（ペットタクシー）", "pref": "大阪府", "areas": ["大阪"], "area_text": "豊中周辺・伊丹空港。輸送は提携会社で全国", "shop": [34.794, 135.452], "fare": {"base": [4000, 10], "tiers": [[11, null, 200]], "pick": {"yen": 0, "unknownOver": 5}, "wait": {"free": 0, "unit": 10, "yen": 300}, "tax": "税込", "src": "https://doghairstudioken.jp/"}, "pay": "カード・電子マネー・交通系IC", "url": "https://doghairstudioken.jp/", "review_q": "DOG HAIR STUDIO KEN 大阪", "review_name": "DOG HAIR", "hours": "10-18", "flex": false, "closed": [3], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": ["small"], "no": []}}, {"id": "D01478c8", "name": "アイアールサービス（ペットタクシー）", "pref": "大阪府", "areas": ["大阪"], "area_text": "大阪市内（北区）", "shop": [34.705, 135.498], "fare": {"base": [3000, 10], "tiers": [[11, null, 190]], "tax": "税込", "src": "https://www.i-and-r.com/pettaxi.html", "pick": {"km": 10, "yen": 0, "per": 100, "unsure": true}}, "pay": "", "url": "https://www.i-and-r.com/pettaxi.html", "review_q": "アイアールサービス 大阪", "review_name": "アイアールサービス", "hours": "", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": ["small", "bird", "reptile", "fish"], "no": []}, "car_type": "軽自動車", "limits": ["車：軽自動車"], "points": ["大型犬OK"]}, {"id": "Da9518d0", "name": "キャリーワン", "pref": "大阪府", "areas": ["大阪"], "area_text": "全国（集荷・お届け）", "shop": [34.814, 135.651], "fare": {"kind": "zones", "zones": [{"label": "枚方市〜枚方市", "a": "枚方市", "b": "枚方市", "one": 3300, "round": 5500}, {"label": "枚方市〜寝屋川市・交野市・八幡市", "a": "枚方市", "b": "寝屋川市|交野市|八幡市", "one": 4400, "round": 6600}, {"label": "枚方市〜高槻市・茨木市・門真市", "a": "枚方市", "b": "高槻市|茨木市|門真市", "one": 5500, "round": 8800}, {"label": "枚方市〜京都市", "a": "枚方市", "b": "京都市", "one": 7700, "round": 11000}, {"label": "枚方市〜大阪市内", "a": "枚方市", "b": "大阪市", "one": 8800, "round": 11000}, {"label": "寝屋川市〜交野市・門真市・茨木市", "a": "寝屋川市", "b": "交野市|門真市|茨木市", "one": 6600, "round": 8800}, {"label": "寝屋川市・交野市・高槻市〜大阪市", "a": "寝屋川市|交野市|高槻市", "b": "大阪市", "one": 7700, "round": 11000}, {"label": "高槻市〜高槻市", "a": "高槻市", "b": "高槻市", "one": 5500, "round": 7700}, {"label": "高槻市〜茨木市", "a": "高槻市", "b": "茨木市", "one": 6600, "round": 8800}], "pick": {"yen": 0, "unknownOver": 10}, "back": {}, "wait": {"free": 30, "unit": 30, "yen": 660}, "tax": "税込", "src": "https://carry-one.net/priceandflow/"}, "pay": "", "url": "https://carry-one.net/", "long": true, "review_q": "キャリーワン 大阪", "review_name": "キャリーワン", "hours": "", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "limits": ["同乗は3人まで"]}, {"id": "D66c4625", "name": "ペットタクシー アイボウ（相棒）", "pref": "大阪府", "areas": ["大阪", "兵庫", "奈良", "和歌山"], "area_text": "羽曳野・柏原・藤井寺・八尾・堺中心、奈良・兵庫・和歌山の一部", "shop": [34.54, 135.61], "fare": {"base": [2000, 5], "tiers": [[6, null, 250]], "tax": "税込", "src": "https://www.aibou.com/info/price.html", "pick": {"km": 5, "yen": 1500, "per": 100}, "back": {}, "wait": {"free": 30, "unit": 15, "yen": 750}}, "pay": "カード可", "url": "https://www.aibou.com/", "review_q": "ペットタクシー アイボウ 大阪", "review_name": "アイボウ", "hours": "8-18", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "limits": ["頭数で料金は変わらない"], "points": ["渋滞でも追加料金なし", "24時間受付"]}, {"id": "D874b316", "name": "ペットタクシー マイファミリー", "pref": "大阪府", "areas": ["滋賀", "京都", "大阪", "兵庫", "奈良", "和歌山"], "area_text": "北大阪・吹田・摂津・茨木・高槻中心、近畿・全国", "shop": [34.82, 135.61], "fare": {"base": [2000, 5], "tiers": [[6, 55, 230], [56, null, 110]], "heavy": {"kg": 15, "add": 500}, "pick": {"km": 5, "yen": 0, "per": 110}, "back": {}, "wait": {"free": 30, "unit": 15, "yen": 300}, "night": {"bands": [[21, 24, 2000], [0, 6, 2000], [6, 8, 1000]]}, "tax": "税込", "src": "https://my-family-takatsuki.com/price.html"}, "pay": "", "url": "https://my-family-takatsuki.com/", "long": true, "review_q": "ペットタクシー マイファミリー 大阪", "review_name": "マイファミリー", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "limits": ["大型犬1頭まで"], "points": ["24時間受付"]}, {"id": "D1c2a5e3", "name": "ミントペットタクシー", "pref": "大阪府", "areas": ["大阪"], "area_text": "堺市西区中心、和泉", "shop": [34.54, 135.47], "fare": {"kind": "table", "table": [[5, 1705], [10, 3410], [15, 5115], [20, 6820]], "pick": {"table": [[5, 1100], [10, 2200], [15, 3300], [20, 4400]]}, "back": {}, "wait": {"free": 30, "unit": 10, "yen": 550}, "night": {"from": 17, "to": 24, "flat": 3300, "by": "start"}, "tax": "税込", "src": "https://www.vet-system.jp/price", "tableOver": 231}, "pay": "", "url": "https://www.vet-system.jp/", "review_q": "ミントペットタクシー 大阪", "review_name": "ミントペットタクシー", "hours": "9-17", "flex": true, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "limits": ["大型犬2頭OK"], "points": ["当日予約可", "カード払い可"]}, {"id": "D09687f4", "name": "COCOタク 神戸西店", "pref": "兵庫県", "areas": ["兵庫"], "area_text": "兵庫県内と長距離", "shop": [34.69, 135.06], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}, "tax": "税込", "src": "https://www.cocotaxi-kobewest.com/"}, "pay": "", "url": "https://cocotaxi-kobewest.com/", "long": true, "review_q": "COCOタク 神戸西店 兵庫", "review_name": "COCOタク 神戸西店", "hours": "9-19", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}}, {"id": "D9f338ec", "name": "ペットタクシー アニマルプラス", "pref": "兵庫県", "areas": ["兵庫"], "area_text": "神戸市の長田区〜芦屋市（須磨・西・北・垂水区は除く）", "shop": [34.705, 135.205], "fare": {"base": [3800, 5], "tiers": [[6, 30, 250], [31, 40, 200], [41, 50, 150], [51, null, 100]], "tax": "", "src": "https://animal-plus.p-kit.com/page0002.html", "back": {"km": 10, "yen": 0, "over": 500}, "wait": {"free": 15, "unit": 15, "yen": 250}}, "pay": "", "url": "https://animal-plus.p-kit.com/", "review_q": "ペットタクシー アニマルプラス 兵庫", "review_name": "アニマルプラス", "hours": "8-19", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "car_type": "軽バン", "limits": ["車：軽バン", "大型犬2頭OK", "現金のみ"]}, {"id": "D72024d3", "name": "ラッキーペットサービス", "pref": "兵庫県", "areas": ["大阪", "兵庫"], "area_text": "西宮・芦屋・宝塚・伊丹・尼崎・川西・神戸・大阪", "shop": [34.757, 135.388], "fare": {"base": [2500, 5], "tiers": [[6, 19, 250], [20, 100, 200], [101, null, 150]], "tax": "税抜", "pick": {"places": [["芦屋市奥池", 1500], ["西宮市(山口町|塩瀬町|名塩|生瀬|北六甲台|すみれ台|東山台|花の峯)", 1500], ["西宮市", 600], ["芦屋市", 800], ["宝塚市|尼崎市|伊丹市|東灘区", 1200]], "per": 150}, "wait": {"free": 20, "unit": 10, "yen": 250}, "night": {"bands": [[19, 20, 1000], [20, 21, 2000], [21, 24, 5000], [0, 6, 5000], [6, 8, 2000]]}, "round": 100, "src": "https://luckypetsv.com/"}, "pay": "", "url": "https://lucky-pettaxi.jimdosite.com/", "review_q": "ラッキーペットサービス 兵庫", "review_name": "ラッキーペットサービス", "hours": "", "flex": false, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "car_type": "軽バン", "limits": ["車：軽バン", "大型犬2頭OK"], "points": ["当日予約可", "深夜・早朝も相談可"]}, {"id": "D154d458", "name": "COCOタク ならまち店", "pref": "奈良県", "areas": ["滋賀", "京都", "大阪", "兵庫", "奈良", "和歌山"], "area_text": "奈良市中心・近畿圏（奈良・大阪・兵庫・京都・滋賀・和歌山）", "shop": [34.677, 135.835], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://pet-taxi-nara.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード・QRコード決済", "url": "https://pet-taxi-nara.com/", "review_q": "COCOタク ならまち店 奈良", "review_name": "COCOタク ならまち店", "hours": "0-24", "flex": false, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "car_type": "軽自動車", "limits": ["車：軽自動車", "2〜3頭OK", "同乗は3人まで"], "points": ["当日予約可", "24時間受付", "前日までキャンセル無料"]}, {"id": "D0a999a3", "name": "ペットタクシー COCOタク奈良", "pref": "奈良県", "areas": ["滋賀", "京都", "大阪", "兵庫", "奈良", "和歌山"], "area_text": "奈良市・大和郡山・生駒・木津川・精華（近畿一円、遠方も相談）", "shop": [34.68, 135.75], "fare": {"base": [3300, 0], "tiers": [[1, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://pet-coco-taxi-nara.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300, "by": "start"}}, "pay": "現金・カード・QRコード決済", "url": "https://pet-coco-taxi-nara.com/", "review_q": "ペットタクシー COCOタク奈良 奈良", "review_name": "COCOタク奈良", "hours": "0-24", "flex": false, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "car_type": "軽自動車", "limits": ["車：軽自動車", "2〜3頭OK", "同乗は3人まで"], "points": ["当日予約可", "24時間受付", "前日までキャンセル無料"]}, {"id": "D225080e", "name": "ペッタク（PETTAXI）", "pref": "広島県", "areas": ["滋賀", "京都", "大阪", "兵庫", "奈良", "和歌山", "広島"], "area_text": "広島発・全国（中四国・九州北部・関西が中心）", "shop": [34.335, 132.528], "fare": {"base": [3000, 0], "tiers": [[1, null, 200]], "tax": "税込", "src": "https://pettaku.com/price-guide/", "pick": {"per": 100, "freeToShopKm": 80}, "wait": {"free": 10, "unit": 10, "yen": 300}, "night": {"from": 20, "to": 8, "flat": 3000}, "back": {}}, "pay": "現金・カード・電子マネー・QRコード決済", "url": "https://pettaku.com/", "long": true, "review_q": "ペッタク ペット専門の輸送サービス", "review_exact": "ペッタク 【ペット専門の輸送サービス】", "review_place": "ChIJATs-MDNz2IcRU0HCm0bwaU4", "review_name": "ペッタク", "hours": "0-24", "flex": false, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "car_type": "軽バン", "limits": ["車：軽バン", "同乗は2人まで"], "points": ["当日予約可", "24時間受付", "カード払い可"], "far": ["青森", "岩手", "宮城", "秋田", "山形", "福島", "茨城", "栃木", "群馬", "埼玉", "千葉", "東京", "神奈川", "新潟", "富山", "石川", "福井", "山梨", "長野", "岐阜", "静岡", "愛知", "三重", "鳥取", "島根", "岡山", "山口", "徳島", "香川", "愛媛", "高知", "福岡", "佐賀", "長崎", "熊本", "大分", "宮崎", "鹿児島"]}, {"id": "D678e01f", "name": "ペットタクシー 響", "pref": "広島県", "areas": ["広島"], "area_text": "広島市全域・呉・大竹", "shop": [34.385, 132.42], "fare": {"kind": "table", "table": [[5, 2200], [10, 3300], [15, 4400], [20, 6600], [25, 8800], [30, 9900], [35, 11000], [40, 12100], [45, 14300], [50, 16500], [55, 18700], [60, 20900], [65, 23100]], "pick": {"yen": 880, "unsure": true}, "wait": {"free": 0, "unit": 10, "yen": 220}, "tax": "", "src": "https://pettaxihibiki.hp.peraichi.com/", "oneWayRate": 0.2, "kmMode": "floor", "night": {"from": 22, "to": 6, "rate": 0.2}}, "pay": "カード・PayPay・d払いなど", "url": "https://pettaxihibiki.hp.peraichi.com/", "review_q": "ペットタクシー 響 広島", "review_name": "響", "hours": "6-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "car_type": "軽バン", "limits": ["車：軽バン", "同乗は3人まで"], "points": ["大型犬OK", "カード払い可", "PayPay可"]}, {"id": "D7c41c5f", "name": "トップスター（ペットタクシー）", "pref": "徳島県", "areas": ["徳島"], "area_text": "", "shop": [34.135, 134.58], "fare": {"base": [1000, 2], "tiers": [[3, null, 200]], "tax": "税込", "src": "https://www.topstar-tokushima.com/pettaxi", "pick": {"yen": 2500, "unsure": false}, "wait": {"free": 0, "unit": 30, "yen": 500}}, "pay": "", "url": "https://www.topstar-tokushima.com/pettaxi", "review_q": "トップスター 徳島", "review_name": "トップスター", "hours": "10-17", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": ["small", "bird"], "no": []}, "points": ["大型犬OK"]}, {"id": "Db726555", "name": "COCOタク 北九州小倉店", "pref": "福岡県", "areas": ["福岡"], "area_text": "北九州市（小倉）", "shop": [33.84, 130.89], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}, "tax": "税込", "src": "https://pet-taxi-kitakyusyu-kokuraten.com/"}, "pay": "", "url": "https://pet-taxi-kitakyusyu-kokuraten.com/", "review_q": "COCOタク 北九州小倉店 福岡", "review_name": "COCOタク 北九州小倉店", "hours": "0-24", "flex": false, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["当日予約可", "24時間受付"]}, {"id": "D0ec95b6", "name": "COCOタク 福岡東店", "pref": "福岡県", "areas": ["福岡"], "area_text": "福岡市東区・古賀市・福津市・新宮町・宗像市・北九州市", "shop": [33.73, 130.47], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://cocotakufukuokahigashi.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300, "by": "start"}, "roundBack": {"per": 165}, "notes": ["高速道路を使う場合、通行料金は別にかかります。", "タクシーチケットは使えません。"]}, "pay": "現金・カード・電子マネー・QRコード決済", "url": "https://cocotakufukuokahigashi.com/", "review_q": "COCOタク 福岡東店 福岡", "review_name": "COCOタク 福岡東店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "カード払い可"], "far": ["山口", "佐賀", "熊本"], "limits": ["同乗は2人まで", "2頭OK", "大型犬1頭まで"]}, {"id": "Df71b3ed", "name": "COCOタク 福岡空港店", "pref": "福岡県", "areas": ["福岡"], "area_text": "糟屋郡を中心に福岡県全域", "shop": [33.62, 130.53], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://pet-taxi-fukuoka-airport.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード・QRコード決済", "url": "https://pet-taxi-fukuoka-airport.com/", "review_q": "COCOタク 福岡空港店 福岡", "review_name": "COCOタク 福岡空港店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "カード払い可"]}, {"id": "Dfad4b87", "name": "COCOタク 福岡筑紫野店", "pref": "福岡県", "areas": ["福岡", "佐賀"], "area_text": "筑紫野・太宰府・春日・大野城・小郡・筑前町・久留米・大牟田、佐賀県（基山・鳥栖）、九州一円", "shop": [33.49, 130.53], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://coco-taxi-fukuoka-chikushino.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード・QR決済・電子マネー", "url": "https://coco-taxi-fukuoka-chikushino.com/", "review_q": "COCOタク 福岡筑紫野店 福岡", "review_name": "COCOタク 福岡筑紫野店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "カード払い可"]}, {"id": "Df31960d", "name": "ペットタクシー Happy", "pref": "福岡県", "areas": ["福岡"], "area_text": "福岡県内・九州・全国（一部離島は別）", "shop": [33.645, 130.69], "fare": {"base": [3300, 5], "tiers": [[6, null, 175]], "tax": "税込", "src": "https://www.pet-taxi-happy.jp/price/", "pick": {"per": 175, "cap": 1100, "capKm": 30}, "back": {}, "wait": {"free": 15, "unit": 10, "yen": 250}, "night": {"from": 20, "to": 8, "rate": 0.2}}, "pay": "", "url": "https://www.pet-taxi-happy.jp/", "long": true, "review_q": "ペットタクシー Happy 福岡", "review_name": "Happy", "hours": "", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": ["small", "bird"], "no": []}, "car_type": "軽自動車", "limits": ["車：軽自動車"], "points": ["渋滞でも追加料金なし"], "far": ["山口"]}, {"id": "Db28bc5b", "name": "福岡わんわんエクスプレス", "pref": "福岡県", "areas": ["福岡"], "area_text": "福岡拠点・全国", "shop": [33.584, 130.402], "fare": {"kind": "zone", "zone": {"city": "福岡市", "one": 3000, "round": 5000}, "wait": {"free": 15, "unit": 15, "yen": 1000}, "night": {"from": 20, "to": 8, "flat": 5000}, "pick": {"yen": 0}, "back": {}, "tax": "", "src": "https://wanwan.pet/"}, "pay": "", "url": "https://wanwan.pet/", "long": true, "review_q": "福岡わんわんエクスプレス 福岡", "review_name": "福岡わんわんエクスプレス", "hours": "0-24", "flex": false, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": false, "only": false, "ok": ["small", "bird"], "no": []}, "car_type": "軽バン", "limits": ["車：軽バン", "大型犬2頭OK", "同乗は1人まで", "現金のみ"], "points": ["当日予約可", "24時間受付"]}, {"id": "D7847612", "name": "福岡ペットタクシー HAKAタク", "pref": "福岡県", "areas": ["福岡"], "area_text": "福岡市内・大野城・春日・志免など", "shop": [33.59, 130.42], "fare": {"base": [2980, 5], "tiers": [[6, 100, 165], [101, null, 132]], "pick": {"per": 100}, "back": {}, "wait": {"free": 60, "unit": 10, "yen": 200, "cap": 1000}, "night": {"from": 21, "to": 8, "flat": 3300}, "tax": "", "src": "https://pettaxi-hakataku.wepage.com/"}, "pay": "現金・カード・交通系IC・QR・iD・QUICPay", "url": "https://pettaxi-hakataku.wepage.com/", "review_q": "福岡ペットタクシー HAKAタク 福岡", "review_name": "福岡ペットタクシー HAKAタク", "hours": "9-19", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": ["small"], "no": []}, "car_type": "軽自動車", "limits": ["車：軽自動車"], "points": ["24時間受付", "大型犬OK", "カード払い可", "PayPay可"]}, {"id": "Db9067d3", "name": "COCOタク 長崎店", "pref": "長崎県", "areas": ["長崎"], "area_text": "長崎市を中心に長崎県全域（離島は問い合わせ）", "shop": [32.76, 129.87], "fare": {"base": [3300, 5], "tiers": [[6, 100, 165], [101, 200, 132], [201, null, 110]], "tax": "税込", "src": "https://pet-taxi-nagasaki.com/", "pick": {"per": 165}, "back": {}, "wait": {"free": 10, "unit": 10, "yen": 220}, "night": {"from": 21, "to": 8, "flat": 3300}}, "pay": "現金・カード・QRコード決済", "url": "https://pet-taxi-nagasaki.com/", "review_q": "COCOタク 長崎店 長崎", "review_name": "COCOタク 長崎店", "hours": "0-24", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": ["24時間受付", "カード払い可"]}, {"id": "Dcb3b5a2", "name": "ペットタクシーおさんぽ", "pref": "神奈川県", "areas": ["茨城", "栃木", "群馬", "埼玉", "千葉", "東京", "神奈川", "山梨", "長野", "静岡"], "area_text": "相模原市を中心に厚木市・海老名市・愛川町・町田市・八王子市・多摩市", "shop": [35.582, 139.351], "fare": {"base": [0, 0], "tiers": [[1, 5, 480], [6, 50, 330], [51, null, 230]], "tax": "税込", "src": "https://pettaxi-osanpo.com/pettaxi", "pick": {"base": [1800, 20], "tiers": [[21, 25, 480], [26, 70, 330], [71, null, 230]]}, "back": {}, "wait": {"free": 0, "unit": 10, "yen": 300}, "night": {"from": 21, "to": 6, "rate": 0.2, "onAll": true}}, "pay": "現金・カード", "url": "https://pettaxi-osanpo.com/", "review_q": "ペットタクシーおさんぽ 相模原", "review_name": "おさんぽ", "hours": "0-24", "flex": true, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "limits": ["同乗は1人まで", "大型犬2頭OK"], "points": ["24時間受付", "カード払い可"]}, {"id": "D26c69f3", "name": "アニタク アニマルタクシー広島", "pref": "広島県", "areas": ["広島"], "area_text": "広島市西区横川町から全国へ", "shop": [34.41, 132.45], "fare": {"base": [3000, 0], "tiers": [[1, null, 200]], "tax": "税込", "src": "https://s26n3.crayonsite.net/p/2/", "pick": {"places": [["広島市", 0]], "per": 100}, "back": {}, "wait": {"free": 0, "unit": 10, "yen": 250}, "night": {"from": 22, "to": 8, "rate": 0.2, "by": "driven"}, "notes": ["高速料金は乗せている区間だけ実費です。"]}, "pay": "現金・カード・QRコード決済・電子マネー・振込", "url": "https://s26n3.crayonsite.net/", "long": true, "hours": "0-24", "flex": false, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "car_type": "軽バン", "limits": ["同乗は2人まで", "大型犬2頭まで"], "points": ["当日予約可", "24時間受付", "カード払い可"], "anywhere": true, "ng_prefs": ["沖縄"], "ride_ge_pick": true, "far": ["北海道", "青森", "岩手", "宮城", "秋田", "山形", "福島", "茨城", "栃木", "群馬", "埼玉", "千葉", "東京", "神奈川", "新潟", "富山", "石川", "福井", "山梨", "長野", "岐阜", "静岡", "愛知", "三重", "滋賀", "京都", "大阪", "兵庫", "奈良", "和歌山", "鳥取", "島根", "岡山", "山口", "徳島", "香川", "愛媛", "高知", "福岡", "佐賀", "長崎", "熊本", "大分", "宮崎", "鹿児島"]}, {"id": "Dd2aef92", "name": "ゆららペットタクシー", "pref": "千葉県", "areas": ["千葉"], "area_text": "千葉市を中心に", "shop": [35.61, 140.12], "fare": null, "pay": "", "url": "https://yurara-pet-taxi.com/", "hours": "", "flex": false, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "points": []}, {"id": "D33912e1", "name": "和歌山ペットタクシー", "pref": "和歌山県", "areas": ["和歌山", "大阪", "奈良", "京都", "兵庫", "滋賀"], "area_text": "和歌山県海南市から近畿圏内へお迎え・行き先は全国", "shop": [34.16, 135.21], "fare": null, "pay": "現金・カード・QRコード決済・電子マネー・振込", "url": "https://sites.google.com/view/kazuakimori/home", "long": true, "hours": "", "flex": false, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": true, "only": false, "ok": [], "no": []}, "car_type": "軽自動車", "limits": ["同乗は2人まで", "大型犬1頭まで"], "points": ["当日予約可", "カード払い可"]}, {"id": "D6e81a18", "name": "ペットタクシー M'sC 札幌", "pref": "北海道", "areas": ["北海道"], "area_text": "札幌市全域・江別市・北広島市・恵庭市（ほかの地域は相談）", "shop": [43.06, 141.35], "fare": {"base": [2780, 7], "tiers": [[8, 30, 140], [31, null, 120]], "tax": "税込", "src": "https://msclass.co.jp/pettaxi/", "pick": {"places": [["札幌市|江別市|北広島市", 0]], "unsure": true}, "back": {}, "wait": {"free": 30, "unit": 10, "yen": 180}, "night": {"from": 22, "to": 7, "rate": 0.2, "by": "start"}, "fixed": [{"a": "札幌市|江別市|北広島市|恵庭市", "pref": ["北海道"], "b": "新千歳空港|千歳市美々", "yen": 6480, "label": "新千歳空港への片道の定額"}, {"a": "新千歳空港|千歳市美々", "pref": ["北海道"], "b": "札幌市|江別市|北広島市|恵庭市", "yen": 6480, "label": "新千歳空港からの片道の定額"}]}, "pay": "現金", "url": "https://msclass.co.jp/pettaxi/", "long": false, "hours": "7-22", "flex": false, "closed": [], "lead_days": 0, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "car_type": "軽バン", "limits": ["同乗は1人まで", "大型犬2頭まで", "現金のみ"], "points": ["当日予約可", "前日までキャンセル無料", "ケージを無料で使える"]}, {"id": "D7b1113f", "name": "ペットタクシー わんニャンMOB（Heiwa Taxi）", "pref": "岡山県", "areas": ["岡山"], "area_text": "岡山市を中心に（ペットだけの送迎は倉敷地区を除く）", "shop": [34.67, 133.91], "fare": null, "pay": "", "url": "https://www.heiwa-taxi.co.jp/service10/", "long": false, "hours": "", "flex": true, "closed": [], "lead_days": null, "cut": null, "animals": {"all": false, "only": false, "ok": [], "no": []}, "car_type": "タクシー・軽自動車（ケージつき）"}];/*/DISPLAY_COMPANIES*/
// 提携先のカードのアピールポイント（公式サイトに書いてあることだけ。tools/display_companies.py が作り、gen_areas.py が書き込む）
/*PARTNER_POINTS*/var PARTNER_POINTS = {"P002": ["当日予約可", "深夜・早朝も相談可", "飼い主さんの同乗無料", "ケージを無料で使える"], "P003": ["介助のサポートあり", "大型犬OK"]};/*/PARTNER_POINTS*/
// 条件のタグ（乗れる人数・頭数・お支払いの決まり。Nori 2026-11-01）。tools/display_companies.py が作り、gen_areas.py が書き込む
/*PARTNER_LIMITS*/var PARTNER_LIMITS = {"P002": ["車：軽バン", "多頭OK", "現金のみ"], "P003": ["車：セダン"]};/*/PARTNER_LIMITS*/
/* ───────── 提携していない会社は名前を出さない・お誘いした会社だけの見本画面（Nori 2026-11-02「AとC」） ───────── */

// 名前・口コミ・お店の正確な場所を出さない会社か。問い合わせできない会社（表示だけ・全社準備中のあいだの提携先）はすべて。見本の会社だけ例外
function isOpen_(id) {
  var kyoto = kyotoIntakeBinding_();
  if (kyoto && id === kyoto.id) return kyoto.enabled;
  return id === KASUKABE_INTAKE_ID ? !!kasukabeIntakeMailbox_() : !!(CONFIG.OPEN_PARTNERS || {})[id];
}
function openDisplay_(id) {
  var kyoto = kyotoIntakeBinding_();
  var d = kyoto && id === kyoto.id ? (kyoto.enabled ? KYOTO_DISPLAY_ID : '') :
    id === KASUKABE_INTAKE_ID ? (isOpen_(id) ? KASUKABE_DISPLAY_ID : '') : (CONFIG.OPEN_PARTNERS || {})[id];
  return d ? DISPLAY_COMPANIES.filter(function(c) { return c.id === d; })[0] || null : null;
}
function openDisplayIds_() {
  var o = CONFIG.OPEN_PARTNERS || {}, ids = Object.keys(o).map(function(k) { return o[k]; });
  return isOpen_(KASUKABE_INTAKE_ID) ? ids.concat([KASUKABE_DISPLAY_ID]) : ids;
}
function isListed_(id) { return (CONFIG.LISTED_IDS || []).indexOf(id) >= 0; }
function isAnon_(id, demoId) {
  if (demoId && id === demoId) return false;
  if (isListed_(id) || isOpen_(id)) return false;
  return isDisplayOnly_(id) || !!CONFIG.SHOW_ALL_CANDIDATES;
}
// 「東京都・杉並区あたりの会社」。対応エリアの最初の市区町村から（都道府県の名前と同じなら付けない）
function anonLabel_(pref, areaText) {
  pref = String(pref || '');
  var m = String(areaText || '').match(/^([^・、,，\s（(を]+?[区市町村])(?=[・、,，\s（(を]|$)/), city = m ? m[1] : '';
  if (city && pref && city.indexOf(pref.replace(/[都道府県]$/, '')) === 0) city = '';
  return (pref || 'お近く') + (city ? '・' + city + 'あたり' : '') + 'の会社';
}
// カードを名前なしにする。見本の会社は名前を出し、提携したときの見え方にする（問い合わせは送れない）
function anonCard_(card, pref, areaText, demoId) {
  if (demoId && card.id === demoId) {
    card.demo = true; card.display_only = false; delete card.token; delete card.expires;
    card.check = [];
    return card;
  }
  if (isListed_(card.id)) { card.listed = true; return card; }
  if (!isAnon_(card.id, demoId)) return card;
  card.label = anonLabel_(pref, areaText); card.anon = true;
  if (card.shop) card.shop = [Math.round(card.shop[0] * 100) / 100, Math.round(card.shop[1] * 100) / 100]; // 道のりの目安に使うだけ（1kmくらいにまるめる）
  return card;
}
// 見本のリンクの合言葉：<会社のID>.<署名>
function demoToken_(id) { return id + '.' + sign_('demo:' + id); }
function demoId_(tok) {
  var m = String(tok || '').match(/^([A-Za-z0-9_-]{2,40})\.([A-Za-z0-9_-]{10,40})$/);
  if (!m || publicPaused_(m[1]) || sign_('demo:' + m[1]) !== m[2]) return '';
  return isDisplayOnly_(m[1]) || partnerById_(m[1]) ? m[1] : '';
}
function demoInfo_(tok) {
  var id = demoId_(tok);
  if (!id) return {ok:false};
  var c = DISPLAY_COMPANIES.filter(function(x) { return x.id === id; })[0], pt = c ? null : partnerById_(id);
  return {ok:true, id:id, name:c ? c.name : pt.name, pref:c ? c.pref : ''};
}
function demoUrl_(id) { return CONFIG.SITE_URL + '?demo=' + encodeURIComponent(demoToken_(id)) + '#form'; }
// お誘い用の見本のリンクを「見本リンク」タブに書き出す（スクリプトの画面で1回動かす。何も送らない）
function makeDemoLinks() {
  // 5列目：公式サイトの内容を先に入れた提携の確認ページ（a=pconf。2026-11-15 全社に。お誘いのメールにはこちらを入れる）
  var sh = ensureSheet_(SpreadsheetApp.getActive(), '見本リンク', ['ID', '会社', '都道府県', '見本のリンク', '確認ページのリンク']);
  sh.getRange(1, 5).setValue('確認ページのリンク').setFontWeight('bold');
  var rows = DISPLAY_COMPANIES.map(function(c) { return [c.id, c.name, c.pref, demoUrl_(c.id), pconfUrl_(c.id)]; });
  // 提携先シートの会社（準備中のあいだは名前を伏せているので、見本のリンクも作る。Nori 2026-11-08「見本のリンクつくってよ」）
  partners_().forEach(function(pt) { if (pt.id && !publicPaused_(pt.id) && !isDisplayOnly_(pt.id)) rows.push([pt.id, pt.name, (pt.areas || []).join('・'), demoUrl_(pt.id), pconfUrl_(pt.id)]); });
  // 6列目：提携している会社だけ、掲載情報の追加ページ（a=pinfo。2026-11-15）
  sh.getRange(1, 6).setValue('掲載情報のページ').setFontWeight('bold');
  rows = rows.map(function(r) { var p = pinfoPid_(demoToken_(r[0])); return r.concat([p ? pinfoUrl_(p) : '']); });
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 6).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, 6).setValues(rows);
  return rows.length;
}
function isDisplayOnly_(id) {
  return DISPLAY_COMPANIES.some(function(c) { return c.id === id; });
}
// 表示だけの会社のカード（依頼できない）。口コミの星は、ページがカードを出したあとに selectionScores_ でまとめて取り寄せる
// お迎えの都道府県に対応している会社だけを出し、公式サイトの料金表から料金の目安を計算する（Nori 2026-10-31「大阪の住所で全国の会社が出た。料金も出ない」）
function kasukabePreviewPending_(r, p) {
  if (!CONFIG.SHOW_ALL_CANDIDATES || !isOpen_(KASUKABE_INTAKE_ID) || publicPaused_(KASUKABE_INTAKE_ID) || publicPaused_(KASUKABE_DISPLAY_ID)) return false;
  var pt = partners_().filter(function(row) { return row.id === KASUKABE_INTAKE_ID; })[0];
  if (!pt || !pt.active) return false;
  // Legacy one-animal requests carry the species outside pets_json. This is display-only.
  var rr = Object.assign({}, r, {'種類': String(p.species || '')}), pets;
  try { pets = petsOf_(rr); } catch (e) { return false; }
  if (pets.length !== Number(rr['ペット数']) || !pets.length || pets.some(function(animal) {
    return !animal.sp || !(animal.kg > 0 && animal.kg <= 50);
  })) return false;
  var bigs = pets.filter(function(animal) { return animal.sp === '犬' && animal.kg >= 30; }).length;
  if (needs_(rr).riders > (bigs >= 3 ? 1 : 2)) return false;
  if (rr['介助'] === '必要' && !pt.careOk) return false;
  // Do not treat missing proof or intake-only lead/price validation as a listing ban. Keep known service refusals.
  if (!(pt.areas.indexOf(rr['都府県']) >= 0 || pt.areas.indexOf('全国') >= 0) ||
      !fitsCar_(pt, rr) || !fitsCage_(pt, rr) || checks_(pt, rr).ng.length || !openNear_(pt, rr)) return false;
  return kasukabePendingReason_(pt, r, p, openDisplay_(KASUKABE_INTAKE_ID));
}

// Public reasons never include partner contact settings, timestamps of lookups, or private row values.
// Report only why a quote could not be selected; no fallback signature or request permission is created.
function kasukabePendingReason_(pt, r, p, display) {
  function pending(code, message) { return {code:code, message:message, can_request:false}; }
  var mailbox = kasukabeIntakeMailbox_();
  if (!mailbox || pt.lineId || String(pt.email || '').trim().toLowerCase() !== mailbox || !reachable_(pt))
    return pending('intake_unverified', 'このサイトでの受付先を確認中です。');
  if (!inTime_(pt, r))
    return pending('lead_time', 'このお迎え日時には受付が間に合いません。時間を遅らせるか、別の日を選んでください。');
  // Use exactly the real intake representation, not the normalized display-only copy.
  var pets;
  try { pets = petsOf_(r); } catch (e) { pets = []; }
  if (pets.length !== Number(r['ペット数']) || !pets.length || pets.some(function(pet) { return !pet.sp; }))
    return pending('pet_details', '種類・頭数など、入力したペット情報を確認してください。');
  if (pets.some(function(pet) { return pet.sp === '犬' && (!pet.vac || !pet.rabies); }))
    return pending('vaccine_required', '犬の受付には混合ワクチンと狂犬病予防注射の接種確認が必要です。');
  var d = r._route || {}, pts = p.trip === '往復' ? [d.from, d.to, d.backFrom, d.backTo] : [d.from, d.to];
  if (d.routeEstimated || d.localEstimated || !pts.every(function(v) {
    return v && typeof v.lat === 'number' && typeof v.lng === 'number' && v.lat >= 20 && v.lat <= 46 && v.lng >= 122 && v.lng <= 154;
  })) return pending('route_unconfirmed', '受付に必要な経路を確認できていません。');
  if (display && display.shop) {
    var shop = {lat:display.shop[0], lng:display.shop[1]};
    if (roadKm_(shop,d.from) == null || (p.trip === '往復' && !(display.fare || {}).pickOnce && roadKm_(shop,d.backFrom) == null))
      return pending('pickup_road_unconfirmed', '店舗からお迎え先までの道のりを確認できていません。');
  }
  return pending('quote_unconfirmed', '空き状況・受付条件・料金を確認できていません。');
}

function displayCards_(r, p, kasukabePreview) {
  if (!CONFIG.SHOW_ALL_CANDIDATES) return [];
  var now = new Date(), from = null;
  // 犬・猫のほかの子：断る・犬猫のみと書いてある会社は出さない。乗せられると書いてある会社を先に並べ、分からない会社は「確認中」と書く
  var kinds = petsOf_(r).map(animalKind_).filter(function(k, i, a) { return k && a.indexOf(k) === i; });
  var animalOk = function(c) { return kinds.map(function(k) { return displayAnimalOk_(c, k); }); };
  var kindText = kinds.map(function(k) { return ANIMAL_LABEL[k]; }).join('・');
  var rd = {};
  try { rd = JSON.parse((p || {}).route_details || '{}') || {}; from = rd.from; } catch (e) {}
  var opened = openDisplayIds_(), muted = [];
  try { muted = extMutedIds_('taxi'); } catch (e) {}
  var list = DISPLAY_COMPANIES.filter(function(c) {
    var preview = kasukabePreview && c.id === KASUKABE_DISPLAY_ID;
    return !publicPaused_(c.id) && (preview || NO_ASK.indexOf(c.id) < 0) && (preview || opened.indexOf(c.id) < 0) && // 申し込めない会社は出さない（Nori 2026-12-03）
      displayServes_(c, r['都府県'], from, r) && displayInTime_(c, r['希望日時'], now) &&
      (!preview || !r['帰りの日時'] || displayInTime_(c, r['帰りの日時'], now)) && animalOk(c).indexOf(false) < 0;
  });
  if (p) loadRoadKm_(list.filter(function(c) { return c.shop && c.fare; }).map(function(c) { return {lat:c.shop[0], lng:c.shop[1]}; }), [rd.from, rd.to, rd.backFrom, rd.backTo]);
  return list.map(function(c) {
    var unsure = '', unknown = animalOk(c).indexOf(null) >= 0;
    if (kinds.length) unsure += unknown ? kindText + 'を乗せられるかは確認中です。' : '公式サイトに' + kindText + 'も乗せられると書いてあります。';
    var price = p && displayPrice_(c, p) || {amount:null,text:'料金はお見積もり',night:''};
    var card = { id:c.id, label:c.name, display_only:true, animal_unknown:unknown, points:c.points || [], limits:c.limits || [], shop:c.shop || null,
      car:'所在地：' + c.pref + (c.area_text ? '。対応エリア：' + c.area_text + '（公式サイトの記載）' : '（対応エリアは確認中です）') + (c.car_type ? '。車：' + c.car_type + '（公式サイトの記載・会社の回答より）。' : '。車の詳細はまだ確認中です。') + unsure,
      payment:c.pay ? 'お支払い：' + c.pay + '（公式サイトの記載）' : 'お支払い方法はまだ確認中です',
      price:price, review:null, check:[] };
    if (muted.indexOf(c.id) >= 0) card.ext_muted = true; // 2回続けて返事なし：このサイトからは送れないので後ろへ
    if (kasukabePreview && c.id === KASUKABE_DISPLAY_ID) {
      // Avoid anonCard_ (its demo branch would set display_only=false). This branch never carries a signature.
      var maxKm = Math.max(Number(rd.km) || 0, Number(rd.highKm) || 0,
        p.trip === '往復' ? Math.max(Number(rd.backKm) || 0, Number(rd.highBackKm) || 0) : 0);
      if (maxKm >= 50) card.price = {amount:null, text:'料金は店舗でご確認ください', night:''};
      if (card.price.amount != null) card.price.planNote =
        (card.price.planNote ? card.price.planNote + ' ' : '') + '参考料金です。空き状況・受付可否・確定料金は未確認です。';
      card.car += ' この条件ではサイトから予約を依頼できません。';
      card.listed = true;
      card.intake_pending = kasukabePreview;
      return card;
    }
    if (isAnon_(c.id, p && p.demo_id)) card.car = (c.car_type ? '車：' + c.car_type + '（公式サイトの記載・会社の回答より）。' : '車の詳細はまだ確認中です。') + unsure;
    return anonCard_(card, c.pref, c.area_text, p && p.demo_id);
  }).sort(function(a, b) { // 犬・猫のほかの子を乗せられると書いてある会社を先に。その中で料金が出せる会社を安い順に、そのあとお見積もりの会社
    var x = a.price.amount == null ? Infinity : a.price.amount, y = b.price.amount == null ? Infinity : b.price.amount;
    return (a.animal_unknown ? 1 : 0) - (b.animal_unknown ? 1 : 0) || x - y;
  });
}

// カードの shop（お店の位置）：ページが道路データでお店→お迎えの場所の車の道のりを調べ、近い順に並べたり距離でしぼったりする
// （Nori 2026-11-01「直線で出すのやめて。クルマでの最短ルートでだして」）。分からなければ null
// 提携先のお店の位置（tools/fares.json の shop）。分からなければ null
function partnerShop_(id) {
  if (typeof SELECTION_FARES === 'undefined' || !SELECTION_FARES) return null;
  var key = Object.keys(SELECTION_FARES).filter(function(k) { return SELECTION_FARES[k].partner_id === id; })[0];
  return key && SELECTION_FARES[key].shop || null;
}
// 2点の直線距離（km）
function kmBetween_(a, b) {
  var t = Math.PI / 180, h = Math.pow(Math.sin((b.lat - a.lat) * t / 2), 2) + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.pow(Math.sin((b.lng - a.lng) * t / 2), 2);
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
}
// お店→お迎えの場所、降りた場所→お店の車の道のり（km）。Nori 2026-11-01「直線距離はやめて。車での最短距離にして」
// displayCards_ が道路データ（ページの地図と同じ OSRM）にまとめて聞いて ROAD_KM に入れる。取れなかったときだけ直線×1.3の概算（カードにそう書く）
var ROAD_KM = null;
function roadKey_(a, b) { return [a.lat, a.lng, b.lat, b.lng].map(function(v) { return Number(v).toFixed(4); }).join(','); }
function roadKm_(shop, at, back) {
  var k = back ? roadKey_(at, shop) : roadKey_(shop, at), g = GMAP_KM && GMAP_KM[k];
  if (typeof g === 'number' && isFinite(g)) return g; // 受付中の会社は、会社と同じ地図の道のり（下の loadGmapKm_）を先に使う
  var v = ROAD_KM && ROAD_KM[k];
  return typeof v === 'number' && isFinite(v) ? v : null;
}
// 受付中の会社のお迎え・回送の距離は、会社が見積もりに使う地図（Apps Script に入っている Google の経路。キー・料金なし）で
// 「高速道路・有料道路を使わない」道のりを測る。OSRM の速い道は、会社の数え方とずれる
// （おさんぽ 受付1123-7845：南橋本→登戸は OSRM 31.9km、Google の高速を使わない最速 28.0km＝会社の返事 28km。Nori 2026-11-29「ずれる要因を特定して今後の試算でずれないようにしておいて」）。
// 1日に使う回数は CONFIG.GMAP_DAILY まで。取れないときは今までどおり OSRM。結果は6時間覚えておく
var GMAP_KM = null;
function loadGmapKm_(shop, pts) {
  GMAP_KM = GMAP_KM || {};
  if (typeof Maps === 'undefined' || !shop) return;
  var cache = null, day = '', used = 0, failed = false;
  try { cache = CacheService.getScriptCache(); day = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyyMMdd'); used = Number(cache.get('gkm-n-' + day) || 0); } catch (e) { cache = null; }
  var one = function(a, b) {
    if (!a || !b || !isFinite(a.lat) || !isFinite(a.lng) || !isFinite(b.lat) || !isFinite(b.lng)) return;
    var k = roadKey_(a, b);
    if (GMAP_KM[k] !== undefined) return; // null＝前に取れなかった（同じ道を何度も聞かない）
    try { var hit = cache && cache.get('gkm2:' + k); if (hit) { GMAP_KM[k] = hit === 'x' ? null : Number(hit); return; } } catch (e) {}
    if (used >= (CONFIG.GMAP_DAILY || 0)) return;
    var km = null, err = '';
    try {
      // setAvoid は1つだけ受け付ける（'tolls|highways' は「無効な引数: avoid」になる。2026-11-29 @162 のログ）。高速道路を使わない道
      // 候補の道を全部もらい、いちばん時間の短い道を使う（1本目が最速とはかぎらない。おさんぽ：1本目は約26km、Google マップの最速は28.0km。2026-11-29 @163）
      var r = Maps.newDirectionFinder().setOrigin(a.lat, a.lng).setDestination(b.lat, b.lng)
        .setMode(Maps.DirectionFinder.Mode.DRIVING).setAvoid(Maps.DirectionFinder.Avoid.HIGHWAYS).setAlternatives(true).setLanguage('ja').getDirections();
      var best = null;
      (r && r.status === 'OK' && r.routes || []).forEach(function(rt) {
        var lg = rt && rt.legs && rt.legs[0];
        if (lg && lg.distance && isFinite(lg.distance.value) && lg.duration && isFinite(lg.duration.value) && (!best || lg.duration.value < best.duration.value)) best = lg;
      });
      if (best) km = best.distance.value / 1000;
      else err = 'status ' + (r && r.status);
    } catch (e) { err = String(e); }
    GMAP_KM[k] = km;
    if (km != null) used++; // 1日の回数は取れた分だけ数える
    try { if (cache) cache.put('gkm2:' + k, km != null ? String(km) : 'x', 21600); } catch (e) {} // 取れなかった道も6時間覚える
    if (err) failed = err;
  };
  pts.forEach(function(pt) { one(shop, pt); one(pt, shop); });
  try { if (cache) cache.put('gkm-n-' + day, String(used), 90000); } catch (e) {}
  if (failed) { // 失敗のログは1日1回
    var logged = false;
    try { logged = !!(cache && cache.get('gkm-log-' + day)); if (cache) cache.put('gkm-log-' + day, '1', 90000); } catch (e) {}
    if (!logged) { try { log_('地図の道のり：取れない（今日はじめて。OSRM で計算） ' + failed); } catch (e2) {} }
  }
}
function legKm_(shop, at, back) { var r = roadKm_(shop, at, back); return r != null ? r : kmBetween_(shop, at) * 1.3; }
// お店たち×場所たちの車の道のりを1回でまとめて聞く（お店→場所と場所→お店の両方）。場所は約10mに丸める。結果は6時間覚えておく
function loadRoadKm_(shops, pts) {
  ROAD_KM = ROAD_KM || {};
  var ok = function(v) { return v && isFinite(v.lat) && isFinite(v.lng); }, seen = {};
  pts = pts.filter(function(v) { var k = ok(v) && roadKey_(v, v); if (!k || seen[k]) return false; seen[k] = 1; return true; });
  shops = shops.filter(function(v) { var k = ok(v) && 's' + roadKey_(v, v); if (!k || seen[k]) return false; seen[k] = 1; return true; });
  for (var i = 0; i < shops.length; i += 90) (function(part) {
    var todo = part.filter(function(sp) { return pts.some(function(pt) { return roadKm_(sp, pt) == null || roadKm_(sp, pt, true) == null; }); });
    if (!todo.length || !pts.length) return;
    var all = pts.concat(todo), n = pts.length;
    var url = CONFIG.ROAD_API + '/table/v1/driving/' + all.map(function(v) { return Number(v.lng).toFixed(5) + ',' + Number(v.lat).toFixed(5); }).join(';') + '?annotations=distance';
    try {
      var cache = null, key = '', j = null;
      try { cache = CacheService.getScriptCache(); key = 'road:' + Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, url)); var hit = cache.get(key); if (hit) j = JSON.parse(hit); } catch (e) { cache = null; }
      if (!j) {
        var res = UrlFetchApp.fetch(url, {muteHttpExceptions:true});
        if (res.getResponseCode() !== 200) throw new Error('HTTP ' + res.getResponseCode());
        j = JSON.parse(res.getContentText());
        if (j.code !== 'Ok' || !j.distances) throw new Error(j.code);
        try { if (cache) cache.put(key, JSON.stringify({code:j.code, distances:j.distances}), 21600); } catch (e) {}
      }
      todo.forEach(function(sp, k) {
        pts.forEach(function(pt, q) {
          var go = j.distances[n + k] && j.distances[n + k][q], back = j.distances[q] && j.distances[q][n + k];
          if (go != null && isFinite(go)) ROAD_KM[roadKey_(sp, pt)] = go / 1000;
          if (back != null && isFinite(back)) ROAD_KM[roadKey_(pt, sp)] = back / 1000;
        });
      });
    } catch (e) { try { log_('車の道のり：取れない ' + e); } catch (e2) {} }
  })(shops.slice(i, i + 90));
}
// お迎えの距離に上限のない会社（Nori 2026-11-14 事業者フォームの設計し直し。ふわふわペットタクシーの申し込み「お迎え距離は無制限」）
// ng_prefs：お迎えにも行き先にも行けない都道府県（沖縄など）。ride_ge_pick：乗る距離が、お店からお迎えの場所までより短い依頼は受けない
// お迎えまでは直線で測る（道のりより短いので、ぎりぎりの依頼は外さない）
function reachOk_(c, pref, r) {
  var ng = c.ng_prefs || [], d = (r || {})._route || {}, to = r ? prefIn_(r['行き先']) : '';
  if (ng.indexOf(pref) >= 0 || (to && ng.indexOf(to) >= 0)) return false;
  // お迎えか行き先がこの県のときだけ（ふわふわ：関東近県）。行き先の住所に県の名前がないとき（「横浜駅（横浜市西区）」など）は、お店から直線150km以内なら近県とみる
  if (c.need_prefs && c.need_prefs.indexOf(pref) < 0 && (!to || c.need_prefs.indexOf(to) < 0) &&
      !(!to && c.shop && d.to && isFinite(d.to.lat) && isFinite(d.to.lng) && kmBetween_({lat:c.shop[0], lng:c.shop[1]}, d.to) <= 150)) return false;
  if (c.ride_ge_pick && c.shop && d.from && isFinite(d.from.lat) && isFinite(d.from.lng) && Number(d.km) > 0 &&
      Number(d.km) < kmBetween_({lat:c.shop[0], lng:c.shop[1]}, d.from)) return false;
  return true;
}
// お迎えの都道府県に対応しているか。お店の位置が分かる会社は、お迎えの場所が遠すぎる（直線で DISPLAY_MAX_KM 超）ときも外す
// far＝公式サイトに「◯◯県へお迎えに行く」とはっきり書いてある県の外（Nori 2026-11-14）。その県ではお店からの上限を DISPLAY_FAR_KM にする
function displayServes_(c, pref, from, r) {
  if (c.anywhere) return reachOk_(c, pref, r); // お迎えの距離に上限のない会社（行けない地域と、乗る距離が短い依頼だけで外す）
  var far = (c.far || []).indexOf(pref) >= 0;
  if ((c.areas || []).indexOf(pref) < 0 && !far) return false;
  if (c.shop && from && isFinite(from.lat) && isFinite(from.lng) && kmBetween_({lat:c.shop[0], lng:c.shop[1]}, from) > (far ? CONFIG.DISPLAY_FAR_KM : CONFIG.DISPLAY_MAX_KM)) return false;
  return true;
}

// 表示だけの会社の料金の目安。tools/display_companies.json の fare（公式サイトの料金表）を決まった式で計算する（AIには計算させない）
// base＝[基本料金, 含まれるkm]、tiers＝[[何km目から, 何km目まで, 1kmごとの円]]、pick/back＝迎車・回送、wait＝待ち時間、night＝夜間・早朝、tax＝税込/税抜
// 公式サイトに書いてある区間の定額（空港送迎など。Nori 2026-11-02「空港とか定額が載ってるならそれ使ってよあたりまえ」）。距離の式より先に見る。
// F.fixed＝[{a:'乗る場所の正規表現', pref:[お迎えの都道府県], b:'行き先の正規表現', yen:片道, round:往復, label:'説明', tax:true＝税別, toll:true＝高速代込み, cap:true＝距離の式のほうが安ければそちら}]。
// どちら向きでも同じ。往復は行きと帰りの両方が同じ定額に当たるときだけ（round がなければ片道×2）
function displayFixed_(c, p) {
  var F = c.fare, round = p.trip === '往復';
  function side(z, s, isPickup) {
    s = String(s || '');
    if (z.a) return new RegExp(z.a).test(s);
    return (isPickup && (z.pref || []).indexOf(p.pref) >= 0) || (z.pref || []).some(function(x) { return s.indexOf(x) >= 0; });
  }
  function hit(x, y) {
    for (var i = 0; i < (F.fixed || []).length; i++) {
      var z = F.fixed[i], B = new RegExp(z.b);
      if ((side(z, x, true) && B.test(String(y || ''))) || (B.test(String(x || '')) && side(z, y, false))) return z;
    }
    return null;
  }
  var z = hit(p.pickup, p.dropoff), z2 = round && z ? hit(p.return_pickup || p.dropoff, p.return_dropoff || p.pickup) : null;
  if (!z || (round && z2 !== z)) return null;
  var y = round ? (z.round || z.yen * 2) : z.yen;
  if (z.tax) y = Math.ceil(y * 11 / 10);
  var l = {ride:y, pickup:0, returnFee:0, nightExtra:0, wait:0, rounding:0, amount:y};
  return {amount:y, text:yen_(y), local:l, highway:null, fixed:true, cap:!!z.cap, tollIncluded:!!z.toll, incompleteFees:false, taxUnknown:false, night:'', pickupNote:'', routeNote:'',
    planNote:'公式サイトに書いてある定額（' + z.label + '）で出した目安です。' + (round ? (z.round ? '往復の定額です。' : '行きと帰りの2回分です。') : '') + (z.tax ? '定額は税別のため、消費税10%を足しています。' : '') + (z.toll ? '' : '有料道路を使うときは実費が別にかかります。')};
}
function displayPrice_(c, p) {
  var fx = c.fare && c.fare.fixed ? displayFixed_(c, p) : null;
  if (fx && !fx.cap) return fx;
  var r = displayPriceCalc_(c, p);
  return fx && (!r || fx.amount < r.amount) ? fx : r; // cap：距離の式のほうが安ければそちら（aiai の返事は札幌市東区→新千歳で式どおり17,325円。パック便は20,000円）
}
function displayPriceCalc_(c, p) {
  var F = c.fare;
  if (!F) return null;
  var d;
  try { d = JSON.parse(p.route_details); } catch (e) { return null; }
  // 長距離（250km超）は、長距離を受けている会社（display_companies.py の long＝対応地域に「全国」「長距離」）だけ3000kmまで計算する。
  // ほかの会社は、受けない距離の大きな金額を出さないよう「お見積もり」（Nori 2026-11-08「長距離の計算をするのは長距離を請け合ってる会社だけ」）
  var maxKm = c.long ? 3000 : 250;
  function validKm(v) { return typeof v === 'number' && isFinite(v) && v >= 1 && v <= maxKm; }
  function pt(v) { return v && isFinite(v.lat) && isFinite(v.lng) && v.lat >= 20 && v.lat <= 46 && v.lng >= 122 && v.lng <= 154; }
  if (!d || !validKm(d.km) || !validKm(d.backKm) || !pt(d.from) || !pt(d.to)) return null;
  var round = p.trip === '往復';
  if (round && (!pt(d.backFrom) || !pt(d.backTo))) return null;
  var shop = c.shop ? {lat:c.shop[0], lng:c.shop[1]} : null;
  if (F.quotePickKm && shop && legKm_(shop, d.from) > F.quotePickKm) return null; // 遠くからのお迎えは会社の割引があり計算できない（お見積もり。ふわふわの答え）
  if (F.kind === 'time' && F.time.maxKm && Math.max(d.km, round ? d.backKm : 0) > F.time.maxKm) return null; // その距離は別のプラン（料金が分からない）
  if (F.kind === 'time' && F.time.maxTotalKm && shop && d.km + legKm_(shop, d.from) > F.time.maxTotalKm) return null; // 迎車と乗車を合わせて超えると距離のプラン（金額が「〜」でしか分からない。HAPPY WITH の返事）
  if (F.kind === 'table' && F.tableOver == null && Math.max(d.km, round ? d.backKm : 0) > F.table[F.table.length - 1][0]) return null; // 料金表の距離を超える（お見積もり）
  var zoneHit = F.kind === 'zones' ? findZone(p.pickup, p.dropoff) : null;
  if (F.kind === 'zones' && (!zoneHit || (round && findZone(p.return_pickup || p.dropoff, p.return_dropoff || p.pickup) !== zoneHit))) return null; // 区間の料金表にない
  if (F.kind === 'zone' && !(inZone(p.pickup) && inZone(p.dropoff) && (!round || (inZone(p.return_pickup || p.dropoff) && inZone(p.return_dropoff || p.pickup))))) return null; // 市の外は料金表にない
  // 距離の数え方：ふつうは1km単位に切り上げ。kmMode 'exact'＝小数のまま（円未満は切り捨て）、'floor'＝1km未満を切り捨て（返事の内訳で分かった会社）
  function kmOf(km) { return F.kmMode === 'exact' ? Math.round(km * 10) / 10 : F.kmMode === 'floor' ? Math.floor(km) : Math.ceil(km); }
  function distRide(km) { // 乗った距離の運賃
    km = kmOf(km);
    var amount = F.base[0], bk = F.base[1];
    if (F.heavy && Number(p.weight) >= F.heavy.kg) amount += F.heavy.add; // 重い子は基本料金が上がる会社
    F.tiers.forEach(function(t) {
      var a = Math.max(t[0], bk + 1), z = Math.min(km, t[1] == null ? Infinity : t[1]);
      if (z >= a) amount += (F.kmMode === 'exact' && !t[3] ? (z - a + 1) : Math.ceil((z - a + 1) / (t[3] || 1))) * t[2]; // t[3]：何kmごとか（なければ1km）
    });
    return Math.floor(amount); // 小数の距離のときは円未満を切り捨て
  }
  // 迎車（お店→乗る場所）・回送（降りた場所→お店）。お店からの距離は直線×1.3の概算
  var legGuess = false; // お迎え・回送の距離を、車の道のりが取れず直線×1.3で出したか
  function leg(rule, at, rideYen, back, place, dest) {
    if (rule === undefined) return {yen:0, unknown:false, missing:true}; // 料金表に書いていない
    // 遠くからお店の近くへ送るときは、お迎えに向かう距離の料金をとらない（高速代の実費だけ。ペッタクの申し込み 2026-11-08）
    if (rule && rule.freeToShopKm != null && shop && dest && kmBetween_(shop, dest) <= rule.freeToShopKm && kmBetween_(shop, at) > rule.freeToShopKm) return {yen:0, unknown:false};
    if (rule.places) { // 市区町村ごとの定額（[[場所の正規表現, 円]]、上から順に見る）。どれにも当たらなければ下の距離の決まり（ラッキーペットサービス）
      for (var pi = 0; pi < rule.places.length; pi++) if (new RegExp(rule.places[pi][0]).test(String(place || ''))) return {yen:rule.places[pi][1], unknown:false};
    }
    if (rule.unsure && rule.per == null && rule.yen == null) return {yen:0, unknown:true};
    if (rule.per == null && rule.over == null && rule.unknownOver == null && !rule.tiers && !rule.bands && !rule.table) return {yen:rule.yen || 0, unknown:!!rule.unsure};
    if (!shop) return {yen:rule.yen || 0, unknown:true};
    if (roadKm_(shop, at, back) == null) legGuess = true;
    var rawKm = legKm_(shop, at, back);
    var km = rule.kmMode === 'nearest' ? Math.round(rawKm) : kmOf(rawKm), free = rule.km || 0, yen = rule.yen || 0;
    if (rule.freeWithin != null && km <= rule.freeWithin) return {yen:0, unknown:!!rule.unsure}; // お店の近くはお迎え無料（返事で分かった会社）
    if (rule.unknownOver != null) return {yen:yen, unknown:km > rule.unknownOver}; // その距離を超えると別料金（金額は非公開）
    if (rule.tiers) { // 距離の段階で変わる迎車（base＝[円, 含まれるkm]、tiers は乗車と同じ形）
      yen = rule.base[0];
      rule.tiers.forEach(function(t) { var a = Math.max(t[0], rule.base[1] + 1), z = Math.min(km, t[1] == null ? Infinity : t[1]); if (z >= a) yen += Math.ceil((z - a + 1) / (t[3] || 1)) * t[2]; });
      return {yen:yen, unknown:!!rule.unsure};
    }
    if (rule.table) { // 距離ごとの料金表（[[何kmまで, 円]]）。表の先は金額が分からない（ミント）
      for (var ti = 0; ti < rule.table.length; ti++) if (km <= rule.table[ti][0]) return {yen:rule.table[ti][1], unknown:!!rule.unsure};
      return {yen:rule.table[rule.table.length - 1][1], unknown:true};
    }
    if (rule.bands) { // [[何kmまで, 円]]、その先は乗車料金の半額（halfRide）
      for (var i = 0; i < rule.bands.length; i++) if (km <= rule.bands[i][0]) return {yen:rule.bands[i][1], unknown:false};
      return rule.halfRide && rideYen != null ? {yen:Math.ceil(rideYen / 2), unknown:false} : {yen:0, unknown:true};
    }
    if (rule.whole) return {yen:km >= free ? Math.floor(km * rule.per) : yen, unknown:!!rule.unsure}; // 〇km以上なら距離のぜんぶ×単価（ふわふわ：8km以上は全距離×100円）
    if (km > free) {
      if (rule.over != null) yen += rule.over;
      else yen += (F.kmMode === 'exact' && !rule.unit ? (km - free) : Math.ceil((km - free) / (rule.unit || 1))) * rule.per;
    }
    var overCap = rule.capKm != null && km > rule.capKm; // capKm：打ち止めはこの距離まで（その先は公式サイトに書いていない）
    if (rule.cap != null && !overCap) yen = Math.min(yen, rule.cap);
    if (overCap) return {yen:Math.floor(yen), unknown:true};
    if (rule.rate != null) yen = yen * rule.rate; // お迎え料金の割引（例：半額セール 0.5）
    return {yen:Math.floor(yen), unknown:!!rule.unsure};
  }
  var nightUnknown = false;
  function hourOf(at) { var dt = parseJst_(at); return dt ? (dt.getUTCHours() + 9) % 24 : -1; }
  // 夜間・早朝の割増。乗っているあいだ（乗る時刻〜着く時刻）に少しでも割増の時間帯に入れば、その乗車の全部にかける。
  // 着く時刻は1kmを2.4分とみる（見積もりの返事：D-RIDE 23kmで50分、ペッタク 23kmで55分）
  // （D-RIDE・Comasuke・静岡・サポっ人の見積もりと同じ。Nori 2026-11-01「Drideの計算が一番いいね」）。乗る時刻だけで決める会社は N.by = 'start'（奈良・aiai）
  function nightExtra(amount, at, km) {
    var N = F.night, t0 = parseJst_(at);
    if (!N || !t0) return 0;
    if (N.maxKm && km >= N.maxKm) return 0; // この距離から先は割増なし（ふわふわ「深夜割増は100km以上は無し」）
    var span = N.by === 'start' || !km ? 0 : Math.ceil(km * 2.4), hours = [];
    for (var m = 0; m <= span; m += 5) hours.push((new Date(t0.getTime() + Math.min(m, span) * 60000).getUTCHours() + 9) % 24);
    if (span % 5) hours.push((new Date(t0.getTime() + span * 60000).getUTCHours() + 9) % 24);
    if (N.bands) { // 時間帯ごとの定額（乗っているあいだで一番高いもの）
      var best = 0;
      hours.forEach(function(h) { N.bands.forEach(function(b) { if (h >= b[0] && h < b[1]) best = Math.max(best, b[2]); }); });
      return best;
    }
    var inN = function(h) { return N.from > N.to ? (h >= N.from || h < N.to) : (h >= N.from && h < N.to); };
    var on = hours.some(inN);
    if (!on) return 0;
    if (N.unknown) { nightUnknown = true; return 0; } // 割増はあるが金額が書いていない
    // 長距離（250km超）で割合の割増の会社は、夜間・早朝に走る分だけにかける（一部が夜にかかるだけで運賃全部を割増にしない。Nori 2026-11-08）
    // by='driven'：その時間帯に走った分だけにかける（会社の答え。ふわふわ「22時〜翌8時は実走料金の3割増し」）
    if (N.rate && (km > 250 || N.by === 'driven')) return Math.floor(amount * N.rate * hours.filter(inN).length / hours.length);
    return N.rate ? Math.floor(amount * N.rate) : (N.flat || 0);
  }
  function waitFee(min) { var W = F.wait, y = waitFee0(min); return W.cap != null ? Math.min(y, W.cap) : y; } // cap：待ち時間の上限額
  function waitFee0(min) {
    var W = F.wait;
    if (min <= W.free) return 0;
    if (W.after) { // 途中から単価が変わる（after＝[何分から, 円]）
      var base0 = W.first ? W.first[1] : 0, s0 = W.first ? W.first[0] : W.free;
      return base0 + Math.ceil(Math.max(0, Math.min(min, W.after[0]) - s0) / W.unit) * W.yen + Math.ceil(Math.max(0, min - W.after[0]) / W.unit) * W.after[1];
    }
    if (W.first) return W.first[1] + Math.max(0, Math.ceil((min - W.first[0]) / W.unit)) * W.yen;
    return Math.ceil((min - W.free) / W.unit) * W.yen;
  }
  function sum(x) { return x.ride + x.pickup + x.returnFee + x.nightExtra + x.wait; }
  // 会社ごとの料金のしくみ（Nori 2026-10-31「全ての事業所で違う計算式でもいい。正しい料金が出ることが一番」）
  // kind なし＝距離制（base・tiers）／'time'＝時間制（走る時間は1kmを3分とみる）／'zone'＝決まった市の中なら定額
  var runMin = function(km) { return Math.ceil(km) * 3; };
  function timeFee(min) {
    var T = F.time, y = T.first[1] + Math.max(0, Math.ceil((min - T.first[0]) / T.unit[0])) * T.unit[1];
    if (T.discount && min >= T.discount.min) y = Math.ceil(y * (1 - T.discount.rate)); // 長い時間の割引
    return y;
  }
  function tableFee(km, table) {
    for (var i = 0; i < table.length; i++) if (km <= table[i][0]) return table[i][1];
    var last = table[table.length - 1];
    return F.tableOver != null ? last[1] + Math.ceil(km - last[0]) * F.tableOver : null; // 表の先は1kmごとに足す
  } // [[何kmまで, 円]]
  function offHours(startAt, min) { // 決まった時間（off.from〜off.to）の外を走った時間に、1時間ごとの時間外料金
    var O = F.off, t0 = parseJst_(startAt);
    if (!O || !t0) return 0;
    var outside = 0;
    for (var m = 0; m < min; m += 10) { var h = (new Date(t0.getTime() + m * 60000).getUTCHours() + 9) % 24; if (h < O.from || h >= O.to) outside += 10; }
    return Math.ceil(outside / 60) * O.perHour;
  }
  function inZone(s) { return new RegExp(F.zone.city).test(String(s || '')); }
  // 区間ごとの定額（{a:'市名の正規表現', b:'…', one:片道, round:往復}）。どちら向きでも同じ
  function findZone(x, y) {
    x = String(x || ''); y = String(y || '');
    for (var i = 0; i < (F.zones || []).length; i++) {
      var z = F.zones[i], A = new RegExp(z.a), B = new RegExp(z.b);
      if ((A.test(x) && B.test(y)) || (B.test(x) && A.test(y))) return z;
    }
    return null;
  }
  function ride(km, at) {
    if (F.kind === 'time') return timeFee(runMin(km)) + offHours(at, runMin(km));
    if (F.kind === 'zone') return F.zone.one;
    if (F.kind === 'zones') return zoneHit.one;
    if (F.kind === 'table') return tableFee(F.kmMode ? kmOf(km) : km, F.table);
    return distRide(km);
  }
  function total(km, backKm) {
    var r1 = ride(km, p.datetime), r2 = round ? ride(backKm, p.return_datetime) : 0;
    if (!round && F.oneWayRate) r1 = Math.floor(r1 * (1 + F.oneWayRate)); // 片道（乗り捨て）の割増（返事で分かった会社）
    var pk = [leg(F.pick, d.from, null, false, p.pickup, d.to)], bk = [leg(F.back, d.to, r1, true, p.dropoff)];
    if (round) { pk.push(leg(F.pick, d.backFrom, null, false, p.return_pickup || p.dropoff, d.backTo)); bk.push(leg(F.back, d.backTo, r2, true, p.return_dropoff || p.pickup)); }
    var nAll = F.night && F.night.onAll; // 割増を迎車・回送にもかける会社
    var n1 = nightExtra(r1 + (nAll ? pk[0].yen + bk[0].yen : 0), p.datetime, km), n2 = round ? nightExtra(r2 + (nAll ? pk[1].yen + bk[1].yen : 0), p.return_datetime, backKm) : 0;
    function add(list) { return list.reduce(function(s, x) { return s + x.yen; }, 0); }
    function unk(list) { return list.some(function(x) { return x.unknown; }); }
    var pkUse = F.pickOnce ? pk.slice(0, 1) : pk; // 往復でもお迎え料金は行きの1回だけの会社（ふわふわの答え）
    var chosen = {ride:r1 + r2, pickup:add(pkUse), returnFee:add(bk), nightExtra:n1 + n2, wait:0, pickupUnknown:unk(pkUse), returnUnknown:unk(bk),
      backMissing:bk[0].missing, pickMissing:pk[0].missing, method:round ? '帰りにあらためてお迎え' : '片道'};
    // 往復で、病院などで待っていてもらうほうが安ければそちら（行き1回の迎車＋帰り1回の回送＋待ち時間）
    if (round && (F.wait || F.kind === 'time' || F.kind === 'zone' || F.kind === 'zones' || F.roundTable) && p.return_pickup === p.dropoff && p.return_dropoff === p.pickup) {
      var gap = (parseJst_(p.return_datetime) - parseJst_(p.datetime)) / 60000 - runMin(km);
      if (gap > 0 && gap <= 180) {
        var w = {ride:r1 + r2, pickup:pk[0].yen, returnFee:bk[1].yen, nightExtra:n1 + n2, wait:F.wait ? waitFee(Math.ceil(gap)) : 0, pickupUnknown:pk[0].unknown, returnUnknown:bk[1].unknown,
          backMissing:bk[0].missing, pickMissing:pk[0].missing, method:'待っていてもらう往復（待ち時間' + Math.ceil(gap) + '分）'};
        if (F.kind === 'time') { // 時間制は、行き・待ち・帰りを続けて1回の時間で数える
          var all = runMin(km) + Math.ceil(gap) + runMin(backKm);
          w.ride = timeFee(all) + offHours(p.datetime, all); w.wait = 0; w.method = '行き・待ち・帰りを続けた時間制（' + all + '分）';
        }
        if (F.kind === 'zone') w.ride = F.zone.round; // 往復の定額
        if (F.roundContinuous) w.ride = ride(km + backKm, p.datetime); // 行きと帰りを続けて1回の距離で数える会社
        if (F.kind === 'zones') w.ride = zoneHit.round;
        if (F.pickEachLeg) { w.pickup = pk[0].yen + pk[1].yen; w.pickupUnknown = pk[0].unknown || pk[1].unknown; } // 往復でもお迎え料金が2回分の会社
        if (F.kind === 'table' && F.roundTable) w.ride = tableFee(Math.max(km, backKm), F.roundTable); // 往復の料金表
        if (sum(w) < sum(chosen)) chosen = w;
      }
    }
    // 往復のときだけ、目的地からお迎えの場所に戻る回送代（距離×円）がかかる会社（COCOタク福岡東の返事 2026-11-10）
    if (round && F.roundBack && F.roundBack.per) chosen.returnFee += Math.floor(kmOf(km) * F.roundBack.per);
    if (/税抜|税別/.test(F.tax) && !/税込/.test(F.tax)) ['ride', 'pickup', 'returnFee', 'nightExtra', 'wait'].forEach(function(k) { chosen[k] = Math.ceil(chosen[k] * 1.1); });
    if (F.longDiscount) { // 合計の金額で割引（[[何円から, 割引の割合]]）
      var s0 = sum(chosen), rate = 0;
      F.longDiscount.forEach(function(x) { if (s0 >= x[0]) rate = x[1]; });
      if (rate) { chosen.discount = Math.floor(s0 * rate); chosen.ride -= chosen.discount; }
    }
    // 計算どおりの金額（円未満は切り捨て）。10円未満を切り捨てる会社は F.round = 10（返事の見積もりで分かった会社）
    // 地域による加算（[[都道府県の配列, 円, 名前]]。ふわふわ：北海道特別料金 10,000円）。お迎えか行き先がその県なら足す
    chosen.areaAdd = 0; chosen.areaLabels = [];
    (F.prefAdd || []).forEach(function(a) { var pp = [shortPref_(p.pref), prefIn_(p.dropoff)]; if (a[0].some(function(x) { return pp.indexOf(x) >= 0; })) { chosen.areaAdd += a[1]; chosen.areaLabels.push(a[2] + ' ' + yen_(a[1])); } });
    var raw = sum(chosen) + chosen.areaAdd, unit = F.round || 1; chosen.amount = Math.floor(raw / unit) * unit; chosen.rounding = chosen.amount - raw;
    return chosen;
  }
  var local = total(d.km, d.backKm), highway = validKm(d.highKm) && validKm(d.highBackKm) ? total(d.highKm, d.highBackKm) : null;
  var notes = [];
  if (round) notes.push(local.method + 'で計算しています。');
  if (/税抜|税別/.test(F.tax) && !/税込/.test(F.tax)) notes.push('料金表は税抜のため、消費税10%を足しています。');
  else if (!F.tax) notes.push('料金表に税込・税抜の記載がないため、表の金額のまま計算しています。');
  if (F.kind === 'time') notes.push('時間制の料金表です。走る時間は1kmを3分として計算しています。');
  if (F.kind === 'table') notes.push('距離ごとの料金表で計算しています。');
  if (F.kind === 'zones') notes.push('区間ごとの定額（' + zoneHit.label + '）で計算しています。');
  if (local.discount) notes.push('合計の金額による割引 ' + yen_(local.discount) + 'を引いています。');
  if (F.heavy && Number(p.weight) >= F.heavy.kg) notes.push(F.heavy.kg + 'kg以上の子の基本料金で計算しています。');
  if (nightUnknown) notes.push('この時間は割増がありますが、金額が公式サイトに書いていないため含めていません。');
  if (F.kind === 'zone') notes.push(F.zone.city + 'の中の移動の定額で計算しています。');
  if (F.base && F.base[0] > 0 && F.base[1] === 0 && !F.perkmFromStart) notes.push('基本料金に含まれる距離の記載がないため、1km目から距離の料金を足しています。');
  if (local.pickMissing) notes.push('迎車料金は料金表に記載がないため0円で計算しています。');
  if (local.backMissing) notes.push('回送料金は料金表に記載がないため0円で計算しています。');
  if (local.wait) notes.push('待ち時間は、着いてから帰りのお迎えまでの時間で計算しています。');
  if (round && F.roundBack && F.roundBack.per) notes.push('往復のときにかかる、目的地からお迎えの場所に戻る回送代（1kmごと' + yen_(F.roundBack.per) + '）を足しています。');
  if (local.areaAdd) notes.push(local.areaLabels.join('・') + 'を足しています。' + (F.ferry ? 'フェリー代は別にかかります。' : ''));
  if (F.advanceRate) notes.push('高速料金など立て替えた分には、立替手数料（' + Math.round(F.advanceRate * 100) + '%）がかかります。');
  (F.notes || []).forEach(function(t) { notes.push(t); }); // 会社の返事で分かった、計算に入れない決まり（高速代は別など）
  var nt = local.nightExtra > 0;
  // カードの「お店からお迎えの場所まで 車で◯km」を、計算に使った距離と同じにする（Google の道のりが取れた会社はその数字）
  var gk = function(at) { var k = shop && at && GMAP_KM ? GMAP_KM[roadKey_(shop, at)] : null; return typeof k === 'number' && isFinite(k) ? Math.round(k * 10) / 10 : null; };
  return {pickKm:gk(d.from), backPickKm:round ? gk(d.backFrom) : null, amount:local.amount, text:yen_(local.amount) + (local.pickupUnknown || local.returnUnknown || nightUnknown ? '〜' : ''), local:local, highway:highway,
    incompleteFees:local.pickupUnknown || local.returnUnknown || nightUnknown, taxUnknown:!F.tax,
    night:nt ? '夜間・早朝の割増 ' + yen_(local.nightExtra) + 'を含みます' : F.night ? '指定時刻は夜間・早朝の割増対象外です' : '料金表に夜間・早朝の割増の記載はありません',
    pickupNote:F.pick && F.pick.per != null ? (!shop ? 'お店の場所が分からないため、迎車の距離の分は含めていません。' : legGuess ? '迎車・回送の距離は、道路データが取れなかったため、お店のある市区町村からの直線距離をもとにした概算です。' : '迎車・回送の距離は、お店のある市区町村から車の道のりで計算しています。') : '',
    planNote:('公式サイトの料金表から計算した目安です。' + notes.join('')),
    routeNote:d.routeEstimated ? '道のりを取得できなかったため、距離は直線距離からの概算です。' : d.localEstimated ? '一般道の距離は、高速区間から長めに推定しています。' : ''};
}

// 口コミの点数と件数。場所のIDだけは規約上保存してよいので覚えておき、点数は毎回取り寄せる
function selectionReview_(pt) {
  try {
    var rt = reviewTarget_(pt.id);
    if (rt && rt.expect) return null; // 老犬ホームは守りの印つきの selectionReviews_ だけ
    var v = reviewPlace_(pt.id, 'rating,userRatingCount');
    if (!v || !(v.rating > 0)) return null;
    return {rating:v.rating, count:Number(v.userRatingCount) || 0};
  } catch (e) {
    log_('口コミ：エラー ' + pt.id + ' ' + e);
    return null;
  }
}

// 緊急タブの搬送の会社と夜間の病院（提携先ではない）の口コミ用：id → 場所を探すことばと、見つかった場所の名前に含まれるはずのことば
// tools/emergency.json から gen_areas.py が書き込む（ここは手で直さない）
/*EMG_REVIEWS*/var EMG_REVIEWS = {"E01": {"query": "動物救急車 大田区", "name": "動物救急車"}, "E02": {"query": "ペットドクターカー", "name": "ペットドクターカー"}, "E04": {"query": "ペットタクシー Animals 横浜市港南区", "name": "Animals"}, "E05": {"query": "コインペットタクシー シエロ", "name": "シエロ"}, "E06": {"query": "ペットタクシー パールのしっぽ 千葉市", "name": "パールのしっぽ"}, "E07": {"query": "ペットタクシー COCOタク さいたま南店", "name": ["COCO", "さいたま"]}, "E08": {"query": "ペットタクシー COCOタク 埼玉川越店", "name": ["COCO", "川越"]}, "E09": {"query": "ペットタクシー COCOタク 埼玉春日部", "name": ["COCO", "春日部"]}, "E10": {"query": "ペットレスキュー 夜間救急搬送", "name": "ペットレスキュー"}, "E12": {"query": "ペット専用タクシー aiai 札幌市白石区", "name": "aiai"}, "E13": {"query": "ペットタクシー COCOタク 仙台東店", "name": ["COCO", "仙台東"]}, "E14": {"query": "ペットタクシー COCOタク長岡", "name": ["COCO", "長岡"]}, "E15": {"query": "ZEROペットタクシー 栗東市", "name": "ZERO"}, "E16": {"query": "ペットタクシー Comasuke 茨木", "name": "Comasuke"}, "E18": {"query": "ペットタクシー マイファミリー 高槻市", "name": "マイファミリー"}, "E19": {"query": "ペットサポートてんりん 京都市東山区", "name": "てんりん"}, "E20": {"query": "ペットタクシー COCOタク ならまち店", "name": ["COCO", "ならまち"]}, "E21": {"query": "ペッタク ペットタクシー 広島市安芸区", "name": "ペッタク"}, "E22": {"query": "福岡わんわんエクスプレス", "name": "わんわんエクスプレス"}, "E23": {"query": "福岡ペットタクシー HAKAタク", "name": "HAKA"}, "E24": {"query": "ペットタクシー COCOタク 福岡空港店", "name": ["COCO", "福岡空港"]}, "E25": {"query": "東京ペット救急車 なごみ", "name": "ペット救急車"}, "E26": {"query": "ペットタクシー シアンシャ 厚木", "name": ["シアンシャ", "厚木"]}, "E27": {"query": "ペットタクシー シアンシャ 鎌倉", "name": ["シアンシャ", "鎌倉"]}, "E28": {"query": "ペトタクファインド", "name": "ペトタクファインド"}, "H001": {"query": "札幌夜間動物病院 札幌市西区", "name": "札幌夜間動物病院"}, "H002": {"query": "アネス動物病院 札幌円山動物麻酔センター 札幌市中央区", "name": ["アネス動物病院", "札幌円山動物麻酔センター"]}, "H003": {"query": "ペテモどうぶつ医療センター 札幌月寒 札幌市豊平区", "name": ["ペテモどうぶつ医療センター", "札幌月寒"]}, "H004": {"query": "北海道大学動物医療センター 札幌市北区", "name": "北海道大学動物医療センター"}, "H005": {"query": "江別白樺通りアニマルクリニック 江別市", "name": "江別白樺通りアニマルクリニック"}, "H126": {"query": "柏木獣医科医院 八戸市", "name": "柏木獣医科医院"}, "H006": {"query": "仙台獣医師会 夜間救急動物病院 仙台市宮城野区", "name": ["仙台獣医師会", "夜間救急動物病院"]}, "H007": {"query": "長町南動物病院 仙台市太白区", "name": "長町南動物病院"}, "H008": {"query": "動物夜間急患センター新潟 新潟市中央区", "name": "動物夜間急患センター新潟"}, "H009": {"query": "ふくしま夜間救急動物病院 郡山市", "name": "ふくしま夜間救急動物病院"}, "H010": {"query": "つくば夜間動物病院 つくば市", "name": "つくば夜間動物病院"}, "H011": {"query": "水戸夜間動物救急センター 水戸市", "name": "水戸夜間動物救急センター"}, "H012": {"query": "つくば動物高度医療センター つくば市", "name": "つくば動物高度医療センター"}, "H013": {"query": "宇都宮夜間どうぶつ病院 宇都宮市", "name": "宇都宮夜間どうぶつ病院"}, "H014": {"query": "宇都宮白沢動物病院 宇都宮市", "name": "宇都宮白沢動物病院"}, "H015": {"query": "しもつけVETセンター 下野市", "name": "しもつけVETセンター"}, "H016": {"query": "小山夜間救急 あかりの森どうぶつ病院 小山市", "name": ["小山夜間救急", "あかりの森どうぶつ病院"]}, "H017": {"query": "群馬夜間救急動物病院 前橋市", "name": "群馬夜間救急動物病院"}, "H018": {"query": "伊勢崎動物医療センター 伊勢崎市", "name": "伊勢崎動物医療センター"}, "H019": {"query": "さいとう動物病院 富岡総合医療センター 富岡市", "name": ["さいとう動物病院", "富岡総合医療センター"]}, "H020": {"query": "夜間救急動物病院 さいたま大宮 SONAC さいたま市大宮区", "name": ["夜間救急動物病院", "さいたま大宮", "SONAC"]}, "H021": {"query": "どうぶつの総合病院 専門医療＆救急センター 川口市", "name": ["どうぶつの総合病院", "専門医療＆救急センター"]}, "H022": {"query": "ミライノ動物病院 草加市", "name": "ミライノ動物病院"}, "H023": {"query": "日本小動物医療センター 所沢市", "name": "日本小動物医療センター"}, "H024": {"query": "久喜夜間救急どうぶつ病院 久喜市", "name": "久喜夜間救急どうぶつ病院"}, "H025": {"query": "熊谷夜間救急動物病院 熊谷市", "name": "熊谷夜間救急動物病院"}, "H114": {"query": "武蔵国どうぶつ医療センター 久喜市", "name": "武蔵国どうぶつ医療センター"}, "H115": {"query": "マリー動物病院 川越市", "name": "マリー動物病院"}, "H116": {"query": "さざんか動物病院 夜間診療 越谷市", "name": "さざんか動物病院 夜間診療"}, "H117": {"query": "埼玉動物医療センター（時間外の緊急診療） 入間市", "name": "埼玉動物医療センター（時間外の緊急診療）"}, "H026": {"query": "ペテモどうぶつ医療センター幕張新都心 千葉市美浜区", "name": "ペテモどうぶつ医療センター幕張新都心"}, "H027": {"query": "JPB動物医療センター千葉 千葉市緑区", "name": "JPB動物医療センター千葉"}, "H028": {"query": "京葉夜間どうぶつ病院 八千代市", "name": "京葉夜間どうぶつ病院"}, "H029": {"query": "柏流山夜間どうぶつ病院 柏市", "name": "柏流山夜間どうぶつ病院"}, "H030": {"query": "とうかつ夜間どうぶつ病院 柏市", "name": "とうかつ夜間どうぶつ病院"}, "H031": {"query": "千葉どうぶつ総合病院 流山市", "name": "千葉どうぶつ総合病院"}, "H032": {"query": "千葉動物医療センター 袖ケ浦市", "name": "千葉動物医療センター"}, "H118": {"query": "苅谷動物病院 市川総合病院 市川市", "name": ["苅谷動物病院", "市川総合病院"]}, "H119": {"query": "あいす動物病院（夜の緊急対応） 市川市", "name": "あいす動物病院（夜の緊急対応）"}, "H033": {"query": "港区動物救急医療センター 芝アニマルクリニック 港区", "name": ["港区動物救急医療センター", "芝アニマルクリニック"]}, "H034": {"query": "ライフメイト動物医療センター文京 文京区", "name": "ライフメイト動物医療センター文京"}, "H035": {"query": "夜間救急動物病院 目黒 目黒区", "name": ["夜間救急動物病院", "目黒"]}, "H036": {"query": "TRVA動物医療センター 世田谷区", "name": "TRVA動物医療センター"}, "H037": {"query": "杉並動物夜間救急医療センター 杉並区", "name": "杉並動物夜間救急医療センター"}, "H038": {"query": "ライフメイト動物救急センター練馬 練馬区", "name": "ライフメイト動物救急センター練馬"}, "H039": {"query": "ペテモどうぶつ医療センター ひがし東京 江東区", "name": ["ペテモ", "ひがし東京"]}, "H040": {"query": "武蔵野動物・救急救命センター 武蔵野市", "name": "武蔵野動物・救急救命センター"}, "H041": {"query": "ライフメイト動物医療センター府中 府中市", "name": "ライフメイト動物医療センター府中"}, "H042": {"query": "サムズアップアニマルケアセンター 立川市", "name": "サムズアップアニマルケアセンター"}, "H043": {"query": "ライフメイト動物救命救急センター八王子 八王子市", "name": "ライフメイト動物救命救急センター八王子"}, "H109": {"query": "日本動物医療センター 渋谷区", "name": "日本動物医療センター"}, "H110": {"query": "ALLONE八王子動物医療センター 八王子市", "name": "ALLONE八王子動物医療センター"}, "H121": {"query": "ペットドクターカー（夜間の往診） 東京23区など（往診）", "name": "ペットドクターカー（夜間の往診）"}, "H044": {"query": "DVMsどうぶつ医療センター横浜 横浜市神奈川区", "name": "DVMsどうぶつ医療センター横浜"}, "H045": {"query": "横浜動物救急診療センター VECCS横浜 横浜市南区", "name": ["横浜動物救急診療センター", "VECCS横浜"]}, "H046": {"query": "アニマルメディカルセンター 川崎市中原区", "name": "アニマルメディカルセンター"}, "H047": {"query": "川崎市獣医師会 夜間動物病院 川崎市高津区", "name": ["川崎市獣医師会", "夜間動物病院"]}, "H048": {"query": "ペテモどうぶつ医療センター相模原 相模原市南区", "name": "ペテモどうぶつ医療センター相模原"}, "H049": {"query": "藤沢夜間救急動物病院 藤沢市", "name": "藤沢夜間救急動物病院"}, "H050": {"query": "横須賀夜間救急動物病院 横須賀市", "name": "横須賀夜間救急動物病院"}, "H051": {"query": "夜間救急動物医療センター NEAMeC 平塚市", "name": ["夜間救急動物医療センター", "NEAMeC"]}, "H111": {"query": "京浜夜間動物病院 川崎市川崎区", "name": "京浜夜間動物病院"}, "H112": {"query": "青葉どうぶつ医療センター 横浜市青葉区", "name": "青葉どうぶつ医療センター"}, "H120": {"query": "上大岡キルシェ動物医療センター 横浜市南区", "name": "上大岡キルシェ動物医療センター"}, "H053": {"query": "北陸よつや動物医療センター 高岡市", "name": "北陸よつや動物医療センター"}, "H054": {"query": "チェルシーアニマルクリニック 富山市", "name": "チェルシーアニマルクリニック"}, "H055": {"query": "かなざわ夜間救急動物病院 金沢市", "name": "かなざわ夜間救急動物病院"}, "H107": {"query": "あさざわ動物病院 鯖江市", "name": "あさざわ動物病院"}, "H056": {"query": "京都夜間動物救急センター 京都市南区", "name": "京都夜間動物救急センター"}, "H057": {"query": "ノア動物病院 城東センター病院 甲府市", "name": ["ノア動物病院", "城東センター病院"]}, "H058": {"query": "きらら動物病院 千塚分院 甲府市", "name": ["きらら動物病院", "千塚分院"]}, "H059": {"query": "長野夜間どうぶつ病院 千曲市", "name": "長野夜間どうぶつ病院"}, "H060": {"query": "佐久・軽井沢夜間どうぶつ病院 佐久市", "name": "佐久・軽井沢夜間どうぶつ病院"}, "H061": {"query": "こやま動物病院 長野市", "name": "こやま動物病院"}, "H062": {"query": "岐阜県獣医師会 夜間救急動物病院 岐阜市", "name": ["岐阜県獣医師会", "夜間救急動物病院"]}, "H127": {"query": "エリー動物病院 中津川市", "name": "エリー動物病院"}, "H063": {"query": "静岡市夜間救急動物病院 静岡市駿河区", "name": "静岡市夜間救急動物病院"}, "H064": {"query": "浜松夜間救急動物病院 浜松市中央区", "name": "浜松夜間救急動物病院"}, "H065": {"query": "VCJ動物医療センター駿河病院 御殿場市", "name": "VCJ動物医療センター駿河病院"}, "H066": {"query": "名古屋夜間動物救急センター 名古屋市中区", "name": "名古屋夜間動物救急センター"}, "H067": {"query": "名古屋西動物夜間救急医療センター 名古屋市西区", "name": "名古屋西動物夜間救急医療センター"}, "H068": {"query": "もりやま犬と猫の病院 名古屋市守山区", "name": "もりやま犬と猫の病院"}, "H069": {"query": "こざわ犬猫病院 名古屋市千種区", "name": "こざわ犬猫病院"}, "H070": {"query": "あいち犬猫医療センター 安城市", "name": "あいち犬猫医療センター"}, "H071": {"query": "ハート動物クリニック 犬猫医療センター 豊橋市", "name": ["ハート動物クリニック", "犬猫医療センター"]}, "H123": {"query": "ダイゴペットクリニック 豊田中央医療センター 豊田市", "name": ["ダイゴペットクリニック", "豊田中央"]}, "H072": {"query": "大阪どうぶつ夜間急病センター 大阪市東成区", "name": "大阪どうぶつ夜間急病センター"}, "H073": {"query": "長浜どうぶつ病院 長浜市", "name": "長浜どうぶつ病院"}, "H074": {"query": "大阪・北摂夜間救急どうぶつ病院 箕面市", "name": "大阪・北摂夜間救急どうぶつ病院"}, "H075": {"query": "京都夜間どうぶつ診療所 久世郡久御山町", "name": "京都夜間どうぶつ診療所"}, "H076": {"query": "右京動物病院 京都市右京区", "name": "右京動物病院"}, "H077": {"query": "大阪夜間ペットクリニック 大阪市東成区", "name": "大阪夜間ペットクリニック"}, "H078": {"query": "堺動物夜間救急クリニック 堺市中区", "name": "堺動物夜間救急クリニック"}, "H079": {"query": "大阪守口夜間どうぶつ診療所 守口市", "name": "大阪守口夜間どうぶつ診療所"}, "H080": {"query": "りんくう動物救急医療協会 泉佐野市", "name": "りんくう動物救急医療協会"}, "H113": {"query": "同心動物医療センター 大阪市北区", "name": "同心動物医療センター"}, "H122": {"query": "ガーデン動物病院 岸和田市", "name": "ガーデン動物病院"}, "H082": {"query": "神戸夜間動物救急センター 神戸市西区", "name": "神戸夜間動物救急センター"}, "H083": {"query": "兵庫ペット医療センター 尼崎本院 尼崎市", "name": ["兵庫ペット医療センター", "尼崎本院"]}, "H084": {"query": "大蔵海岸ペットクリニック 明石市", "name": "大蔵海岸ペットクリニック"}, "H085": {"query": "エルザ動物医療センター 姫路市", "name": "エルザ動物医療センター"}, "H086": {"query": "奈良動物医療センター 奈良市", "name": "奈良動物医療センター"}, "H088": {"query": "岡山夜間どうぶつ救急病院 岡山市南区", "name": "岡山夜間どうぶつ救急病院"}, "H089": {"query": "広島夜間救急動物病院 広島市東区", "name": "広島夜間救急動物病院"}, "H090": {"query": "倉敷夜間ペットクリニック 倉敷市", "name": "倉敷夜間ペットクリニック"}, "H091": {"query": "konomi動物病院 広島市東区", "name": "konomi動物病院"}, "H108": {"query": "にしまち犬と猫の病院 福山市", "name": "にしまち犬と猫の病院"}, "H092": {"query": "竹田動物病院 岩国市", "name": "竹田動物病院"}, "H093": {"query": "北九州夜間救急動物病院 北九州市八幡東区", "name": "北九州夜間救急動物病院"}, "H094": {"query": "おおしま動物病院 板野郡藍住町", "name": "おおしま動物病院"}, "H098": {"query": "福岡夜間救急動物病院 福岡市博多区", "name": "福岡夜間救急動物病院"}, "H125": {"query": "イルカ動物病院 古賀市", "name": "イルカ動物病院"}, "H099": {"query": "一二三ペットクリニック 熊本市東区", "name": "一二三ペットクリニック"}, "H100": {"query": "きらてとあにまるほすぴたる 熊本市南区", "name": "きらてとあにまるほすぴたる"}, "H102": {"query": "大塚どうぶつ病院 宮崎市", "name": "大塚どうぶつ病院"}, "H103": {"query": "鹿児島大学 共同獣医学部附属動物病院 鹿児島市", "name": ["鹿児島大学", "共同獣医学部附属動物病院"]}, "H105": {"query": "沖縄夜間動物病院 那覇市", "name": "沖縄夜間動物病院"}, "H106": {"query": "動物病院なは 夜間救急医療センター 島尻郡南風原町", "name": ["動物病院なは", "夜間救急医療センター"]}, "V022": {"query": "往診動物病院 Pinoa. 藤沢市", "name": "往診動物病院 Pinoa."}, "V001": {"query": "GOGO動物クリニック 世田谷区", "name": "GOGO動物クリニック"}, "V007": {"query": "イース往診どうぶつ診療所 江東区", "name": "イース往診どうぶつ診療所"}, "V008": {"query": "あおば動物クリニック 東久留米市", "name": "あおば動物クリニック"}, "V026": {"query": "往診専門動物病院 アニマルライフパートナー 藤沢市", "name": "アニマルライフパートナー"}, "V031": {"query": "往診型動物病院そよかぜ 越谷市", "name": "そよかぜ"}, "V038": {"query": "AMIGO往診獣医療 稲敷郡阿見町", "name": "AMIGO往診獣医療"}, "V041": {"query": "まりこ動物往診所 中新川郡立山町", "name": "まりこ動物往診所"}, "V047": {"query": "ホッと往診動物診療所 大阪市", "name": "ホッと往診動物診療所"}, "V004": {"query": "ペットドクターカー 杉並区", "name": "ペットドクターカー"}, "V016": {"query": "往診専門 なべしま動物病院 西東京市", "name": "往診専門 なべしま動物病院"}, "V030": {"query": "往診専門ルル動物病院 八千代市", "name": "往診専門ルル動物病院"}, "V032": {"query": "いぬとねこの訪問診療ぱろ 東松山市", "name": "いぬとねこの訪問診療ぱろ"}, "V035": {"query": "VHVぶなの木動物病院 桶川市", "name": "VHVぶなの木動物病院"}, "V036": {"query": "ペコ犬猫往診所 比企郡鳩山町", "name": "ペコ犬猫往診所"}, "V046": {"query": "リッカペットクリニック 堺市", "name": "RYCKAペットクリニック"}, "V053": {"query": "おうちdeペットクリニック 福岡市", "name": "おうちdeペットクリニック"}, "V054": {"query": "なかやま犬猫病院 熊本市", "name": "なかやま犬猫病院"}, "V003": {"query": "わんにゃん保健室 中央区", "name": "わんにゃん保健室"}, "V014": {"query": "往診専門リヨン動物病院 東村山市", "name": "往診専門リヨン動物病院"}, "V002": {"query": "はる動物診療所 三鷹市", "name": "はる動物診療所"}, "V015": {"query": "マリどうぶつ診療所 文京区", "name": "マリどうぶつ診療所"}, "V020": {"query": "横浜往診どうぶつ病院 横浜市", "name": "横浜往診どうぶつ病院"}, "V025": {"query": "うみかぜ動物病院 茅ヶ崎市・藤沢市", "name": "うみかぜ動物病院"}, "V027": {"query": "金乃時アニマルクリニック 横浜市", "name": "金乃時アニマルクリニック"}, "V028": {"query": "ホームズ動物往診所 川崎市", "name": "ホームズ動物往診所"}, "V033": {"query": "犬猫往診専門 虹の橋どうぶつ病院 さいたま市緑区", "name": "虹の橋どうぶつ病院"}, "V048": {"query": "さくらアニマルクリニック 八尾市", "name": "さくらアニマルクリニック"}, "V055": {"query": "往診専門犬猫クリニックあしおと 中津市", "name": "あしおと"}, "V009": {"query": "アニホック往診専門動物病院 港区", "name": "アニホック往診専門動物病院"}, "V051": {"query": "往診専門クルーアニマルクリニック 京都市", "name": "往診専門クルーアニマルクリニック"}, "V012": {"query": "往診専門森のくま動物病院 杉並区", "name": "往診専門森のくま動物病院"}, "V013": {"query": "往診専門 るりあ動物病院 墨田区", "name": "往診専門 るりあ動物病院"}, "V023": {"query": "犬猫往診Dear One 横浜市中区", "name": "犬猫往診Dear One"}, "V034": {"query": "動物往診＋在宅ケアサービス にくきゅう 鶴ヶ島市", "name": "にくきゅう"}, "V037": {"query": "学園の森訪問診療アニマルクリニック つくば市", "name": "学園の森訪問診療アニマルクリニック"}, "V039": {"query": "たけふじ動物病院 諏訪市", "name": "たけふじ動物病院"}, "V042": {"query": "往診専門 るい動物病院 常滑市", "name": "往診専門 るい動物病院"}, "V043": {"query": "往診専門きとう動物クリニック 豊田市", "name": "往診専門きとう動物クリニック"}, "V044": {"query": "メープルファミリー動物病院 名古屋市", "name": "メープルファミリー動物病院"}, "V045": {"query": "バディ動物クリニック 津市", "name": "バディ動物クリニック"}, "V049": {"query": "よつば動物病院 神戸市・明石市", "name": "よつば動物病院"}, "V005": {"query": "さかうえ動物病院 中野区", "name": "さかうえ動物病院"}, "V021": {"query": "かもめ往診ペットクリニック 茅ヶ崎市", "name": "かもめ往診ペットクリニック"}, "V024": {"query": "Az往診ペットクリニック 横浜市", "name": "Az往診ペットクリニック"}, "V040": {"query": "ポラリス往診どうぶつ病院 北佐久郡軽井沢町", "name": "ポラリス往診どうぶつ病院"}, "V052": {"query": "往診専門 comaペットクリニック 和歌山市", "name": "comaペットクリニック"}, "V006": {"query": "訪問診療アベリア動物病院 練馬区", "name": "訪問診療アベリア動物病院"}, "V029": {"query": "往診専門 Coccole わんにゃんクリニック 伊勢原市", "name": "Coccole"}, "V011": {"query": "ほしのどうぶつクリニック 調布市", "name": "ほしのどうぶつクリニック"}, "V050": {"query": "アカラペットクリニック 神戸市・明石市", "name": "アカラペットクリニック"}, "V057": {"query": "るぼんず 沙流郡日高町", "name": "るぼんず"}, "C005": {"query": "Tokyo Cat Specialists 港区", "name": "Tokyo Cat Specialists"}, "C001": {"query": "札幌ねこの病院 札幌市中央区", "name": "札幌ねこの病院"}, "C006": {"query": "東京猫医療センター 江東区", "name": "東京猫医療センター"}, "C003": {"query": "新潟ねこの病院 新潟市中央区", "name": "新潟ねこの病院"}, "C012": {"query": "横浜ねこ病院 横浜市神奈川区", "name": "横浜ねこ病院"}, "C004": {"query": "ねこの病院と保護ねこルーム ぽのいえ さいたま市西区", "name": "ねこの病院と保護ねこルーム ぽのいえ"}, "C002": {"query": "みやぎキャットクリニック 仙台市宮城野区", "name": "みやぎキャットクリニック"}, "C007": {"query": "グラース猫の病院 杉並区", "name": "グラース猫の病院"}, "C008": {"query": "アリーズ猫医療センター 渋谷区", "name": "アリーズ猫医療センター"}, "C009": {"query": "猫の診療室モモ 品川区", "name": "猫の診療室モモ"}, "C011": {"query": "ねこの診療室ココ 横浜市南区", "name": "ねこの診療室ココ"}, "C015": {"query": "猫専門病院ノアのねこ舟 豊中市", "name": "猫専門病院ノアのねこ舟"}, "C014": {"query": "動物病院 京都 ねこの病院 京都市上京区", "name": "動物病院 京都 ねこの病院"}, "C017": {"query": "キャットクリニック広島 広島市東区", "name": "キャットクリニック広島"}, "C016": {"query": "猫の診療室 堺市北区", "name": "猫の診療室"}, "C010": {"query": "むさし小金井キャットクリニック 小金井市", "name": "むさし小金井キャットクリニック"}, "C013": {"query": "バステトキャットクリニック 名古屋市中区", "name": "バステトキャットクリニック"}, "C018": {"query": "福岡ねこの病院 福岡市城南区", "name": "福岡ねこの病院"}, "X001": {"query": "ポックル動物病院 札幌市手稲区", "name": "ポックル動物病院"}, "X002": {"query": "とちぎ うさぎ・ことり・ちびっこ動物の病院 小山市", "name": "とちぎ うさぎ・ことり・ちびっこ動物の病院"}, "X004": {"query": "small animal clinic 千葉市中央区登戸", "name": "small animal clinic"}, "X005": {"query": "BEN犬猫エキゾの病院 千葉市若葉区", "name": "BEN犬猫エキゾの病院"}, "X008": {"query": "葛西エキゾチック動物病院 江戸川区", "name": "葛西エキゾチック動物病院"}, "X011": {"query": "横浜エキゾチック動物病院 横浜市戸塚区", "name": "横浜エキゾチック動物病院"}, "X012": {"query": "京都小動物クリニック 京都市伏見区", "name": "京都小動物クリニック"}, "X013": {"query": "ダクタリ動物病院 京都医療センター 京都市西京区", "name": ["ダクタリ", "京都医療センター"]}, "X006": {"query": "みわエキゾチック動物病院 豊島区", "name": "みわエキゾチック動物病院"}, "X007": {"query": "吉祥寺エキゾチック動物病院 武蔵野市", "name": "吉祥寺エキゾチック動物病院"}, "X014": {"query": "小泉ネスト動物病院 北九州市八幡西区", "name": "小泉ネスト動物病院"}, "X003": {"query": "あず小鳥の診療所 さいたま市南区", "name": "あず小鳥の診療所"}, "X009": {"query": "バニーグラス 葛飾区", "name": "バニーグラス"}, "X015": {"query": "うさぎの病院 熊本市中央区出水", "name": "うさぎの病院"}, "X010": {"query": "エキゾチックメディカルセンター 川崎市中原区", "name": "エキゾチックメディカルセンター"}, "L009": {"query": "オタニ動物病院 神戸市長田区", "name": "オタニ動物病院"}, "L005": {"query": "よこい動物クリニック 豊田市", "name": "よこい動物クリニック"}, "L006": {"query": "串田動物病院 京都市西京区", "name": "串田動物病院"}, "L010": {"query": "永原動物病院 岡山市南区", "name": "永原動物病院"}, "L001": {"query": "おおた動物病院 さいたま市大宮区", "name": "おおた動物病院"}, "L003": {"query": "クラーク動物病院 八王子市", "name": "クラーク動物病院"}, "L002": {"query": "日本動物医療センター 渋谷区", "name": "日本動物医療センター"}, "L008": {"query": "神戸アニマルクリニック 神戸市垂水区", "name": "神戸アニマルクリニック"}, "L012": {"query": "みやた動物病院 北九州市八幡西区", "name": "みやた動物病院"}, "L007": {"query": "山之上動物病院 枚方市", "name": "山之上動物病院"}, "L011": {"query": "博多犬猫医療センター 福岡市博多区", "name": "博多犬猫医療センター"}, "L004": {"query": "溝呂木動物病院 横浜市南区", "name": "溝呂木動物病院"}, "T093": {"query": "ハッピーランドハレルヤ 山口市朝倉町", "name": "ハッピーランドハレルヤ"}, "T095": {"query": "ノイマンドッグスクール 板野町川端", "name": "ノイマンドッグスクール"}, "T089": {"query": "京奈和ドッグスクール 大和郡山市井戸野町", "name": "京奈和ドッグスクール"}, "T-ST1382": {"query": "ドッグスクール もりしま さいたま市西区", "name": "ドッグスクール もりしま"}, "T073": {"query": "犬の学校 ドッグわん 福岡市西区生の松原", "name": "ドッグわん"}, "T086": {"query": "Dog Answer 四日市市尾平町", "name": "Dog Answer"}, "T123": {"query": "わんこの学校 ドッグベースキャンプ 横浜市青葉区", "name": "ドッグベースキャンプ"}, "T071": {"query": "Happy Dogs' Garden 観音寺市豊浜町", "name": "Happy Dogs"}, "T-ST0160": {"query": "プレシアン 和光市", "name": "プレシアン"}, "T158": {"query": "幸せペットライフの家 わんず 下野市", "name": "わんず"}, "T116": {"query": "つくばドッグ・トレーナー・ラン つくば市", "name": ["つくばドッグ", "ラン"]}, "T-ST0482": {"query": "CHIHARU DOG TRAINING 深谷市", "name": "CHIHARU DOG TRAINING"}, "T118": {"query": "ドッグリサーチカンパニー 練馬区", "name": "ドッグリサーチ"}, "T-ST1743": {"query": "wanだふる 川口市", "name": "wanだふる"}, "T115": {"query": "ドッグスクールZERO つくば市", "name": "ドッグスクールZERO"}, "T105": {"query": "ONE'S COOL 別府市石垣西", "name": "ONE'S COOL"}, "T074": {"query": "POSITIVE WIND 宮若市沼口", "name": "POSITIVE WIND"}, "T178": {"query": "関西ドッグスクール 三宅町", "name": "関西ドッグスクール"}, "T099": {"query": "シオン警察犬訓練所 糸満市阿波根", "name": "シオン警察犬訓練所"}, "T-ST1212": {"query": "PLUS WAN 戸田市", "name": "PLUS WAN"}, "T181": {"query": "生駒警察犬訓練所 生駒市", "name": "生駒警察犬訓練所"}, "T069": {"query": "Shake Hand's 広島市中区舟入南", "name": "Shake"}, "T160": {"query": "犬の学校 goodone 伊勢崎市", "name": "goodone"}, "T058": {"query": "DOG WOOF popomeip 守口市", "name": "popomeip"}, "T042": {"query": "HAPPY DOG LIFE EMA 横浜市旭区笹野台", "name": "EMA"}, "T-ST1412": {"query": "ドッグ トレーニング ノア さいたま市見沼区", "name": "ドッグ トレーニング ノア"}, "T-ST1305": {"query": "ドッグトレーニングパルコ さいたま市見沼区", "name": "ドッグトレーニングパルコ"}, "T006": {"query": "わんぷろ 青森市本町", "name": "わんぷろ"}, "T114": {"query": "ドッグトレーナー廣瀬 京都市右京区", "name": "廣瀬"}, "T-ST0928": {"query": "DEAR BRO 吉川市", "name": "DEAR BRO"}, "T151": {"query": "水戸警察犬訓練所 水戸市", "name": "水戸警察犬訓練所"}, "T-ST0999": {"query": "NIKUKYU CLUB 入間市", "name": "NIKUKYU CLUB"}, "T003": {"query": "いぬスクールDo犬 札幌市中央区宮の森", "name": "Do犬"}, "T-SK066": {"query": "Kina and・・・ 越谷市", "name": "Kina and・・・"}, "T-ST0215": {"query": "K9フリースタイル Espressivo 鴻巣市", "name": "K9フリースタイル Espressivo"}, "T-ST0009": {"query": "ペットスリーわん 志木市", "name": "ペットスリーわん"}, "T-ST1270": {"query": "冨永家庭犬・警察犬訓練所 さいたま市見沼区", "name": "冨永家庭犬・警察犬訓練所"}, "T-ST0433": {"query": "ドッグトレーニングスクール セブン 熊谷市", "name": "ドッグトレーニングスクール セブン"}, "T-ST1617": {"query": "Dear Buddy 川越市", "name": "Dear Buddy"}, "T-ST0521": {"query": "出張ドッグトレーナー ぽめのぽんず 加須市", "name": "出張ドッグトレーナー ぽめのぽんず"}, "T-ST1258": {"query": "ドッグトレーニング エルダ 戸田市", "name": "ドッグトレーニング エルダ"}, "T-ST1358": {"query": "わっふる さいたま市岩槻区", "name": "わっふる"}, "T080": {"query": "ドッグスクール山岡 秋田市雄和椿川", "name": "ドッグスクール山岡"}, "T-ST1484": {"query": "ハッピーレッスン さいたま市岩槻区", "name": "ハッピーレッスン"}, "T052": {"query": "ドッグスルーム 東海市富木島町", "name": "ドッグスルーム"}, "T055": {"query": "きたなごやドッグスクール 北名古屋市", "name": "きたなごやドッグスクール"}, "T132": {"query": "いぬとれ 船橋市", "name": "いぬとれ"}, "T180": {"query": "K'sドッグスクール 生駒校 生駒市", "name": "K'sドッグスクール"}, "T-ST1311": {"query": "マチ ドッグ スクール さいたま市大宮区", "name": "マチ ドッグ スクール"}, "T162": {"query": "ミキコドッグスクール 京都市山科区", "name": "ミキコ"}, "T-ST0385": {"query": "ドッグスクールK.T. 本庄市", "name": "ドッグスクールK.T."}, "T007": {"query": "ドッグトレーニングこんの 山形市西原", "name": "こんの"}, "T-ST1239": {"query": "アングル WANLIFE 戸田市", "name": "アングル WANLIFE"}, "T101": {"query": "ドッグトレーナー カウツ 松江市上佐陀町", "name": "カウツ"}, "T164": {"query": "アイソピア☆ドッグスクール 大津市", "name": "アイソピア"}, "T-ST0882": {"query": "asone 草加市", "name": "asone"}, "T150": {"query": "出張ドッグトレーニング Wanlife 古河市", "name": "Wanlife"}, "T152": {"query": "永田ドッグスクール 笠間市", "name": "永田ドッグスクール"}, "T161": {"query": "犬のしつけ専門店 ぽぽハウス 前橋市", "name": "ぽぽハウス"}, "T004": {"query": "犬の幼稚園HappyDog 札幌市清田区平岡", "name": "HappyDog"}, "T005": {"query": "ドッグボンド 札幌市西区平和", "name": "ドッグボンド"}, "T-ST0666": {"query": "ドッグパートナースクール HERO 久喜市", "name": "ドッグパートナースクール HERO"}, "T172": {"query": "六甲警察犬訓練所・六甲ドッグスクール 三木市", "name": "六甲警察犬訓練所"}, "T087": {"query": "田中警察犬訓練所 四日市市西坂部町", "name": "ドッグスクールタナカ"}, "T-ST1042": {"query": "犬の学校 内田訓練所 入間市", "name": "犬の学校 内田訓練所"}, "T-ST1090": {"query": "家庭犬のしつけと幼稚園 D.L.P.プレイバウ 飯能市", "name": "家庭犬のしつけと幼稚園 D.L.P.プレイバウ"}, "T-SK065": {"query": "Kalua Dog 越谷市", "name": "Kalua Dog"}, "T008": {"query": "Dog School Eight 仙台市青葉区八幡", "name": "Eight"}, "T062": {"query": "シリウス・ドッグトレーニングスクール 宝塚市", "name": "シリウス"}, "T031": {"query": "Can Do Pet Dog School 世田谷区", "name": "Pet Dog School"}, "T111": {"query": "犬のようちえん 代官山教室 恵比寿南", "name": "犬のようちえん"}, "T113": {"query": "マツナガドッグスクール 京都市右京区", "name": "マツナガドッグスクール"}, "T019": {"query": "トラステッド・ペット・シェルター 東金市", "name": "トラステッド"}, "T091": {"query": "ドッグスクール ニシヤマ かつらぎ町笠田東", "name": "ニシヤマ"}, "T-ST0044": {"query": "Nakuuruq 新座市", "name": "Nakuuruq"}, "T-ST1286": {"query": "浦和第一警察犬訓練所 浦和校 さいたま市浦和区", "name": "浦和第一警察犬訓練所 浦和校"}, "T-ST1058": {"query": "ドッグトレーニング ノイ 所沢市", "name": "ドッグトレーニング ノイ"}, "T075": {"query": "WanLife 北九州市小倉北区重住", "name": "WanLife"}, "T169": {"query": "Dog&Owner support Liofriends 吹田市", "name": "Liofriends"}, "T-ST0763": {"query": "篠原ドッグトレーニング 坂戸市", "name": "篠原ドッグトレーニング"}, "T171": {"query": "One Partner 大阪市鶴見区", "name": "One Partner"}, "T126": {"query": "YUMA DOG SCHOOL 鎌倉市", "name": "YUMA"}, "T081": {"query": "福島警察犬訓練所 福島市平石", "name": "福島警察犬訓練所"}, "T050": {"query": "わんポイント 豊川市当古町", "name": "わんポイント"}, "T142": {"query": "成田ドッグガーデン 富里市", "name": "成田ドッグガーデン"}, "T-ST0570": {"query": "愛犬訓練学校ドッグスクール one scene 松伏町", "name": "愛犬訓練学校ドッグスクール one scene"}, "T186": {"query": "ドッグスクールシェリー 内山校 名古屋市千種区", "name": "シェリー"}, "T167": {"query": "新大阪警察犬訓練所 摂津市", "name": "新大阪警察犬訓練所"}, "T-ST0613": {"query": "ComPath Dog Space 春日部市", "name": "ComPath Dog Space"}, "T145": {"query": "西原ドッグスクール 朝霞市", "name": "西原ドッグスクール"}, "T084": {"query": "ドッグスクールJOY 輪之内町大藪", "name": "ドッグスクールJOY"}, "T-ST0509": {"query": "ドッグトレーニング KOU 加須市", "name": "ドッグトレーニング KOU"}, "T-ST1079": {"query": "南場ドッグスクール 入間市", "name": "南場ドッグスクール"}, "T038": {"query": "スタディ・ドッグ・スクール 相模原市中央区氷川町", "name": "スタディ"}, "T112": {"query": "犬のようちえん 駒沢公園教室 八雲", "name": "犬のようちえん"}, "T029": {"query": "犬のじどうかん POOCH PAL 新宿区西落合", "name": "POOCH PAL"}, "T-ST0172": {"query": "有限会社DOG NEWS 北本市", "name": "有限会社DOG NEWS"}, "T-ST0103": {"query": "Wan Life 富士見市", "name": "Wan Life"}, "T066": {"query": "アフェット 姫路市飾磨区加茂", "name": "アフェット"}, "T-ST0301": {"query": "K2Dog 小川町", "name": "K2Dog"}, "T012": {"query": "スタディ・ドッグ・スクール 宇都宮市西原町", "name": "スタディ"}, "T-ST0558": {"query": "ドッグ マナー スクール 春日部市", "name": "ドッグ マナー スクール"}, "T182": {"query": "ツチヤドッグスクール 和歌山市", "name": "ツチヤドッグスクール"}, "T064": {"query": "ドルチェカーネ中塚 神戸市北区藤原台", "name": "ドルチェカーネ"}, "T078": {"query": "スカイドッグスクール 湧水町川西", "name": "スカイドッグスクール"}, "T-ST0406": {"query": "ジャパンオールドッグ訓練センター 熊谷市", "name": "ジャパンオールドッグ訓練センター"}, "T188": {"query": "ドッグトレーニングスクール ワンラブ 春日井市", "name": "ワンラブ"}, "T191": {"query": "ANドッグスクール 半田市", "name": "ANドッグスクール"}, "T117": {"query": "岡部ドッグスクール 大田区", "name": "岡部"}, "T076": {"query": "In Their Natural 佐賀市南佐賀", "name": "Natural"}, "T148": {"query": "Peach Lily Dog School つくば市", "name": "Peach Lily"}, "T-ST0267": {"query": "ZUTTO DOG 上尾市", "name": "ZUTTO DOG"}, "T-ST1230": {"query": "シアタードッグス 戸田市", "name": "シアタードッグス"}, "T-ST1620": {"query": "Dog School Tommy 川越市", "name": "Dog School Tommy"}, "T021": {"query": "WARABY 市原市栢橋", "name": "WARABY"}, "T-ST1649": {"query": "ソプラ銀座株式会社 川越市", "name": "ソプラ銀座株式会社"}, "T177": {"query": "ドッグライフプランナーズ 西宮校 西宮市", "name": "ドッグライフプランナーズ"}, "T025": {"query": "空ドッグスクール 練馬区石神井", "name": "空ドッグスクール"}, "T-ST1070": {"query": "あんず山荘の仲間たち 所沢市", "name": "あんず山荘の仲間たち"}, "T133": {"query": "DOG TRAINING バロン 流山市", "name": "バロン"}, "T009": {"query": "ぱれっと動物病院 仙台市若林区", "name": "ぱれっと動物病院"}, "T-ST1466": {"query": "ペット フェリーチェ さいたま市浦和区", "name": "ペット フェリーチェ"}, "T054": {"query": "Secil wan Company 名古屋市緑区鳴海町", "name": "Secil"}, "T-ST0736": {"query": "おうちわんこの先生 蓮田市", "name": "おうちわんこの先生"}, "T024": {"query": "wamiハッピードッグ 日野市程久保", "name": "ハッピードッグ"}, "T140": {"query": "市原市犬のしつけ教室 ONLY WAN 市原市", "name": "ONLY WAN"}, "T-ST0480": {"query": "SONA DORAS 熊谷市", "name": "SONA DORAS"}, "T015": {"query": "犬のほいくえんVita 安中市松井田町", "name": "Vita"}, "T141": {"query": "With dog 浦安市", "name": "With dog"}, "T-ST0664": {"query": "コンパニオン・アニマル・サポート しっぽのかぞく 久喜市", "name": "コンパニオン・アニマル・サポート しっぽのかぞく"}, "T-SK049": {"query": "WELFARE OF DOGS 越谷市", "name": "WELFARE OF DOGS"}, "T163": {"query": "京洛警察犬訓練所 京都市西京区", "name": "京洛警察犬"}, "T030": {"query": "Dogrelaxing 板橋区高島平", "name": "Dogrelaxing"}, "T119": {"query": "出張しつけ専門 DOGLIFE Corinth 中央区", "name": "Corinth"}, "T175": {"query": "DOCROVER 姫路市", "name": "DOCROVER"}, "T134": {"query": "ドッグスクール シュパース 松戸市", "name": "シュパース"}, "T-ST1504": {"query": "ペットフェリーチェ 大宮見沼 さいたま市見沼区", "name": "ペットフェリーチェ 大宮見沼"}, "T-ST0219": {"query": "ドギーホームルーム 鴻巣市", "name": "ドギーホームルーム"}, "T159": {"query": "ドッグトレーニング アイズ 高崎市", "name": "アイズ"}, "T155": {"query": "ママダドッグスクール 小山市", "name": "ママダ"}, "T097": {"query": "長崎企画 長崎市葉山町", "name": "長崎企画"}, "T146": {"query": "ペットスタジオ ホッチ 入間市", "name": "ホッチ"}, "T157": {"query": "犬の学校 栃木県警察犬訓練所 下野市", "name": "栃木県警察犬訓練所"}, "T001": {"query": "WISE DOG 札幌市南区真駒内", "name": "WISE DOG"}, "T051": {"query": "倉田ドッグトレーニングスクール 名古屋市天白区", "name": "倉田"}, "T028": {"query": "Puppy Beans 品川区二葉", "name": "Puppy Beans"}, "T047": {"query": "軽井沢ドッグビヘイビア 小諸市塩野", "name": "ドッグビヘイビア"}, "T077": {"query": "VaBene 熊本市南区田井島", "name": "VaBene"}, "T149": {"query": "ドッグスクール山口 つくば市", "name": "ドッグスクール山口"}, "T-ST0583": {"query": "ワイズカンパニー 春日部市", "name": "ワイズカンパニー"}, "T104": {"query": "大分県警察犬訓練所 大分市鴛野", "name": "大分県警察犬訓練所"}, "T174": {"query": "littledog家庭犬しつけ教室 姫路市", "name": "littledog"}, "T184": {"query": "DOG DUCA 名古屋市守山区", "name": "DOG DUCA"}, "T-ST1695": {"query": "ディーズドッグトレーニングクラブ 川口市", "name": "ディーズドッグトレーニングクラブ"}, "T048": {"query": "Only WAN 愛犬のお庭 伊東市富戸", "name": "WAN"}, "T130": {"query": "Leon's Doggy ドッグトレーニング教室 松戸市", "name": "Leon"}, "T185": {"query": "ドギーデイケアショップ Pooches 名古屋市緑区", "name": "Pooches"}, "T190": {"query": "イケガミドッグスクール 東郷町", "name": "イケガミ"}, "T-ST1331": {"query": "中原ドッグスクール さいたま市浦和区", "name": "中原ドッグスクール"}, "T-ST1682": {"query": "シンシアドッグトレーニング 川口市", "name": "シンシアドッグトレーニング"}, "T-ST1083": {"query": "ばろん 入間市", "name": "ばろん"}, "T-ST1088": {"query": "ケンケン幼稚園 所沢市", "name": "ケンケン幼稚園"}, "T-ST0015": {"query": ":D Wellnessafe dog training 志木市", "name": ":D Wellnessafe dog training"}, "T056": {"query": "アルカドッグトレーニング 大津市大物", "name": "アルカ"}, "T096": {"query": "SEIWASOHドッグスクール 高知市仁井田", "name": "SEIWASOH"}, "T129": {"query": "ABOUT DOGS 船橋市", "name": "ABOUT DOGS"}, "T057": {"query": "Ready to Train 京都市伏見区納所町", "name": "Ready to Train"}, "T013": {"query": "飯塚動物病院 佐野市多田町", "name": "飯塚動物病院"}, "T067": {"query": "犬のこんしぇるじゅプラスわん 備前市", "name": "プラスわん"}, "T-ST1226": {"query": "Grunewald 蕨店 蕨市", "name": "Grunewald 蕨店"}, "T-ST0507": {"query": "リッチタイム 行田市", "name": "リッチタイム"}, "T016": {"query": "シンビオーシス さいたま市北区吉野町", "name": "シンビオーシス"}, "T023": {"query": "犬の学園 ファミリーナガーデン 南青山", "name": "ファミリーナ"}, "T063": {"query": "ワンちゃんの学校 イン・クローバー 神戸市灘区", "name": "クローバー"}, "T098": {"query": "アヅマランド 長崎市若竹町", "name": "アヅマランド"}, "T-ST0198": {"query": "Dog Star Happiness 北本市", "name": "Dog Star Happiness"}, "T026": {"query": "WanByWan 世田谷区三宿", "name": "WanByWan"}, "T131": {"query": "Dog School Spica 東金市", "name": "Spica"}, "T187": {"query": "犬のしつけ学園 あま市", "name": "犬のしつけ学園"}, "T094": {"query": "柴の家 山口市吉敷", "name": "柴の家"}, "T156": {"query": "ドッグトレーニング ELF 足利市", "name": "ELF"}, "T-ST0927": {"query": "株式会社Dog Nit’s 三郷市", "name": "株式会社Dog Nit’s"}, "T065": {"query": "ちゃくる 加古川市加古川町木村", "name": "ちゃくる"}, "T-ST0753": {"query": "シャルムドッグトレーニングスクール 毛呂山町", "name": "シャルムドッグトレーニングスクール"}, "T154": {"query": "ドッグスクール小佐野 佐野市", "name": "小佐野"}, "T040": {"query": "Gu.uT 川崎市宮前区神木", "name": "Gu.uT"}, "T-ST0027": {"query": "株式会社オールドッグセンター ふじみ野市", "name": "株式会社オールドッグセンター"}, "T-ST1613": {"query": "Dog Training INUGOE 川越市", "name": "Dog Training INUGOE"}, "T-ST0615": {"query": "ドッグトレーニング イタクラ 春日部市", "name": "ドッグトレーニング イタクラ"}, "T-ST0765": {"query": "ドッグ・トレーニング ARUNA 毛呂山町", "name": "ドッグ・トレーニング ARUNA"}, "T102": {"query": "ドッグスクール縁 松江市宍道町", "name": "ドッグスクール縁"}, "T153": {"query": "ワンダフルパートナー 水戸市", "name": "ワンダフルパートナー"}, "T014": {"query": "けあかんぱにー 高崎市", "name": "けあかんぱにー"}, "T034": {"query": "ドッグリー東京 台東区", "name": "ドッグリー"}, "T046": {"query": "いぬの保育園 ペロ 野々市市稲荷", "name": "ペロ"}, "T085": {"query": "ドッグスクール西井 松阪市久保町", "name": "ドッグスクール西井"}, "T147": {"query": "犬の学び場 わんとわん 川口市", "name": "わんとわん"}, "T-ST0013": {"query": "まつだドッグスクール 富士見市", "name": "まつだドッグスクール"}, "S2bdcf2": {"query": "メモリアルパークガーデンきさらぎ 木更津市", "name": "メモリアルパークガーデンきさらぎ"}, "S934111": {"query": "高西寺ペット霊園 津市", "name": "高西寺ペット霊園"}, "Sccf329": {"query": "清山堂 高崎市", "name": "清山堂"}, "Sa5b83e": {"query": "善光寺大勧進 ペット供養 長野市", "name": "善光寺大勧進 ペット供養"}, "S1b8c6d": {"query": "ペット葬祭ワンズハート 松江市", "name": "ペット葬祭ワンズハート"}, "Sd0ac1f": {"query": "鎌倉動物霊園 鎌倉市", "name": "鎌倉動物霊園"}, "Se4eee5": {"query": "桑名ペットメモリアル 四日市", "name": "桑名ペットメモリアル"}, "S1435ba": {"query": "ペットのやさしいお葬式 豊橋市", "name": "ペットのやさしいお葬式"}, "S0d9e61": {"query": "大蔵動物霊園 世田谷区", "name": "大蔵動物霊園"}, "S3278da": {"query": "ペットメモリアルパーク南多摩 町田市", "name": "ペットメモリアルパーク南多摩"}, "S4b8732": {"query": "ペット霊園エンジェルパーク 仙台市青葉区", "name": "ペット霊園エンジェルパーク"}, "S8d6f0d": {"query": "六甲動物霊園 神戸市北区", "name": "六甲動物霊園"}, "S72b8ad": {"query": "福岡ペットセレモニー 福岡市中央区", "name": "福岡ペットセレモニー"}, "S9ca165": {"query": "福泉寺 ペット供養墓 甲州市", "name": "福泉寺 ペット供養墓"}, "Sb6ea2e": {"query": "長松寺 ペット供養 市川市", "name": "長松寺 ペット供養"}, "Sf8a5f2": {"query": "どうぶつ達のお寺 常拈寺 加賀市", "name": "どうぶつ達のお寺 常拈寺"}, "Sc158a2": {"query": "四日市ペット斎場 四日市市", "name": "四日市ペット斎場"}, "S4d0ca7": {"query": "アイ・ペットフジミメモリアル 美里町", "name": "アイ・ペットフジミメモリアル"}, "S117853": {"query": "ペット霊園やすらぎ 中川郡幕別町", "name": "ペット霊園やすらぎ"}, "Sa0c6c7": {"query": "ペット霊園やすらぎ 黒川郡大和町", "name": "ペット霊園「やすらぎ」"}, "S4f32af": {"query": "龍昌寺 ペット墓苑 松本市", "name": "龍昌寺 ペット墓苑"}, "S62d2dd": {"query": "感応寺動物霊園 三田市", "name": "感応寺動物霊園"}, "S3f4b87": {"query": "ペットメモリアル円花～まどか～ 沼津市", "name": "ペットメモリアル円花～まどか～"}, "S23b93a": {"query": "むさし動物霊園 越谷市", "name": "むさし動物霊園"}, "S640953": {"query": "ペット葬祭センター 新潟市北区", "name": "ペット葬祭センター"}, "S34d81d": {"query": "ペット供養の里 愛永遠瑠（えとわーる） 新居浜市", "name": "ペット供養の里 愛永遠瑠（えとわーる）"}, "Sfe5639": {"query": "多宝院 ペット霊園 下妻市", "name": "多宝院 ペット霊園"}, "S7c8f28": {"query": "本願寺付嘱ペット霊園 佐野市", "name": "本願寺付嘱ペット霊園"}, "Sc77f93": {"query": "愛心院動物霊園 あま市", "name": "愛心院動物霊園"}, "S994039": {"query": "福泉寺動物霊園 横浜市緑区", "name": "福泉寺動物霊園"}, "Sb4f878": {"query": "ペット霊園松山 松山市", "name": "ペット霊園松山"}, "Secd8bc": {"query": "ペット霊園 慈苑 笠間市", "name": "ペット霊園 慈苑"}, "Sf208a6": {"query": "ひらかた動物霊園 枚方市", "name": "ひらかた動物霊園"}, "Sd7cbea": {"query": "ふわふわHart虹の邱（ペット葬祭虹の邱） 人吉市", "name": "ふわふわHart虹の邱（ペット葬祭虹の邱）"}, "S31d6ce": {"query": "横須賀ペット霊園 ハナオクリ 横須賀市", "name": "横須賀ペット霊園 ハナオクリ"}, "Sece5b2": {"query": "武蔵野ペット霊園 入間郡毛呂山町", "name": "武蔵野ペット霊園"}, "S481782": {"query": "ペット霊園 悠愛の丘（宝積寺） 深谷市", "name": "ペット霊園 悠愛の丘（宝積寺）"}, "S5e2e74": {"query": "永德寺 普門の郷 ペット供養 神戸市北区", "name": "永德寺 普門の郷 ペット供養"}, "S20803e": {"query": "狭山湖動物霊園 所沢市", "name": "狭山湖動物霊園"}, "S08b96f": {"query": "富山動物霊苑 まごころペットセレモニー 射水市", "name": "富山動物霊苑 まごころペットセレモニー"}, "S37d5b1": {"query": "深大寺動物霊園 調布市", "name": "深大寺動物霊園"}, "S220475": {"query": "北海道動物霊園 札幌市南区", "name": "北海道動物霊園"}, "S53aa18": {"query": "横手のペット葬祭場（西法寺） 横手市", "name": "横手のペット葬祭場（西法寺）"}, "S273f50": {"query": "真言宗 慈光院 和歌山市", "name": "真言宗 慈光院"}, "S20aa25": {"query": "大阪ペットセレモニー 高槻市", "name": "大阪ペットセレモニー"}, "S36c62b": {"query": "ペットフレンドおおいた 大分市", "name": "ペットフレンドおおいた"}, "Sdcb9a8": {"query": "フジパーク ペット霊園 新潟市南区", "name": "フジパーク ペット霊園"}, "Sd0538d": {"query": "ペットメモリアルパーク やすらぎの丘 伊那市", "name": "ペットメモリアルパーク やすらぎの丘"}, "S6f6b42": {"query": "ペットピア 倉敷市", "name": "ペットピア"}, "S9370ff": {"query": "城南ペット霊園 品川区", "name": "城南ペット霊園"}, "S70883b": {"query": "愛心ペットセレモ つくば市", "name": "愛心ペットセレモ"}, "Sd4841b": {"query": "ペットドリームパーク 山陽小野田市", "name": "ペットドリームパーク"}, "S80831f": {"query": "福知山ペット霊園 なごみの丘 福知山市", "name": "福知山ペット霊園 なごみの丘"}, "Sbd6b57": {"query": "ペットフレンドリーパーク 秋田市", "name": "ペットフレンドリーパーク"}, "S6658ce": {"query": "正雲寺 ペット供養 会津若松市", "name": "正雲寺 ペット供養"}, "Sfae8b9": {"query": "ペットメモリアルパーク天使の里 石狩市", "name": "ペットメモリアルパーク天使の里"}, "S78a99f": {"query": "大崎ペット斎場 大崎市", "name": "大崎ペット斎場"}, "S919b1f": {"query": "甲府犬猫霊苑（延壽寺） 甲府市", "name": "甲府犬猫霊苑（延壽寺）"}, "S6b092a": {"query": "吹田動物霊園 吹田市", "name": "吹田動物霊園"}, "Sa8912b": {"query": "和顔ペット霊園（長泉寺） 武雄市", "name": "和顔ペット霊園（長泉寺）"}, "S85d93a": {"query": "鳴谷山 聖寶寺 動物供養 いなべ市", "name": "鳴谷山 聖寶寺 動物供養"}, "S0a98c9": {"query": "長野ペット斎場やすらぎの杜 長野市", "name": "長野ペット斎場やすらぎの杜"}, "S822672": {"query": "転法輪寺付属かじき動物霊園「にじの森」 姶良市", "name": "転法輪寺付属かじき動物霊園「にじの森」"}, "S7755d5": {"query": "仙台ペット霊園 SOLINA 仙台市太白区", "name": "仙台ペット霊園 SOLINA"}, "Sfd6400": {"query": "大宮武蔵野ペット霊園 上尾市", "name": "大宮武蔵野ペット霊園"}, "Sa2a9dd": {"query": "ペット総合葬祭 南郷の里 鹿児島市", "name": "ペット総合葬祭 南郷の里"}, "S2cfc55": {"query": "埼玉動物霊園おもいでの里 上尾市", "name": "埼玉動物霊園おもいでの里"}, "Sf17ed2": {"query": "ペット愛葬社 サンドーム北動物霊苑 鯖江市", "name": "ペット愛葬社 サンドーム北動物霊苑"}, "S5db1e2": {"query": "ペットプラネット虹 羽島郡笠松町", "name": "ペットプラネット虹"}, "S5c2ca2": {"query": "犬眠社 筑紫野市", "name": "犬眠社"}, "S385e19": {"query": "白ユリペットセレモニー 所沢市", "name": "白ユリペットセレモニー"}, "S65c821": {"query": "八大龍王寺ペットメモリアル斎場 福岡市東区", "name": "八大龍王寺ペットメモリアル斎場"}, "S506c06": {"query": "妙輪寺のペット葬 中郡大磯町", "name": "妙輪寺のペット葬"}, "S0b9ae7": {"query": "海岸寺ペット霊園やすらぎの里 仲多度郡多度津町", "name": "海岸寺ペット霊園やすらぎの里"}, "S461fc7": {"query": "ペット霊苑 蓮華乃郷 熊本市北区", "name": "ペット霊苑 蓮華乃郷"}, "S34fe2d": {"query": "徳島動物ペット葬儀社 徳島市", "name": "徳島動物ペット葬儀社"}, "S0f0d77": {"query": "黙山斎場（黙山自福寺） 岐阜市", "name": "黙山斎場（黙山自福寺）"}, "S5a689d": {"query": "夢眠園 四国中央市", "name": "夢眠園"}, "S3d96fa": {"query": "くまもとペット霊園 さらのその（沙羅の苑） 熊本市西区", "name": "くまもとペット霊園 さらのその（沙羅の苑）"}, "S4642cb": {"query": "エデン帯広 中川郡幕別町", "name": "エデン帯広"}, "S6327a5": {"query": "メモリアルパーク・沼津 沼津市", "name": "メモリアルパーク・沼津"}, "S660df2": {"query": "ペットセレモ 星結の丘 三原市", "name": "ペットセレモ 星結の丘"}, "Sc139d9": {"query": "感応寺 世田谷区", "name": "感応寺"}, "Sd1994a": {"query": "国上寺 ペット葬祭 燕市", "name": "国上寺 ペット葬祭"}, "Se07ec0": {"query": "ペット霊園あおぞら 大崎市", "name": "ペット霊園あおぞら"}, "Sf9d876": {"query": "立花ペット霊園 糟屋郡新宮町", "name": "立花ペット霊園"}, "Sa1ae09": {"query": "天明寺 前橋市", "name": "天明寺"}, "Se79f4e": {"query": "ペットメモリアル日本霊園 千葉市緑区", "name": "ペットメモリアル日本霊園"}, "S89cb0a": {"query": "妙玉寺（ペットセレモニー宝玉） 佐賀市", "name": "妙玉寺（ペットセレモニー宝玉）"}, "S7edcb4": {"query": "四国ペットセレモニーオアシス 西条市", "name": "四国ペットセレモニーオアシス"}, "S8b5713": {"query": "太宰府ペットパーク 太宰府市", "name": "太宰府ペットパーク"}, "S89cc48": {"query": "徐万ペットメモリアル 荒川区", "name": "徐万ペットメモリアル"}, "Saabf58": {"query": "感応寺動物霊園(瀬戸市) 瀬戸市", "name": "感応寺動物霊園(瀬戸市)"}, "Sf8fd79": {"query": "熊本総合ペット葬祭センター夢眠舎 上益城郡益城町", "name": "熊本総合ペット葬祭センター夢眠舎"}, "Se547da": {"query": "大正動物霊園 帯広市", "name": "大正動物霊園"}, "Sf59307": {"query": "愛の郷メモリアルペットパーク 須坂市", "name": "愛の郷メモリアルペットパーク"}, "S6f727b": {"query": "大山メモリアルパーク 米子市", "name": "大山メモリアルパーク"}, "S1e7daf": {"query": "やすらぎの杜きよみず みやま市", "name": "やすらぎの杜きよみず"}, "Sd0edb1": {"query": "山形霊園ペット事業部 山形市", "name": "山形霊園ペット事業部"}, "S751c9a": {"query": "愛ペット霊園 佐倉市", "name": "愛ペット霊園"}, "S9388b0": {"query": "猪名川動物霊園 川辺郡猪名川町", "name": "猪名川動物霊園"}, "S1a0483": {"query": "やすらぎの森 ペット霊園むなかた 福津市", "name": "やすらぎの森 ペット霊園むなかた"}, "S5d4383": {"query": "杜の泉動物霊園 遠賀郡水巻町", "name": "杜の泉動物霊園"}, "S310043": {"query": "浄土真宗 善源寺 北葛飾郡松伏町", "name": "浄土真宗 善源寺"}, "Se91a87": {"query": "ペットライフ四日市 四日市市", "name": "ペットライフ四日市"}, "S4e5a55": {"query": "小田ペット葬祭 五日市斎場 広島市佐伯区", "name": "小田ペット葬祭 五日市斎場"}, "S22fa95": {"query": "ペットのお葬儀屋さん 福岡西火葬場（こころ工房） 福岡市西区", "name": "ペットのお葬儀屋さん 福岡西火葬場（こころ工房）"}, "Sfdb580": {"query": "大乗院 ペット供養・霊園 小田原市", "name": "大乗院 ペット供養・霊園"}, "S70d964": {"query": "ペット愛葬社 セレモニープラザあわら あわら市", "name": "ペット愛葬社 セレモニープラザあわら"}, "S9834fe": {"query": "柏インターペット霊園 柏市", "name": "柏インターペット霊園"}, "Sfaf93d": {"query": "ペット葬祭徳島フリーサービス 徳島市", "name": "ペット葬祭徳島フリーサービス"}, "S3f178a": {"query": "ペットのお墓 納骨堂てらす鹿屋 鹿屋市", "name": "ペットのお墓 納骨堂てらす鹿屋"}, "S606eea": {"query": "アニマルパークペット霊園 厚木市", "name": "アニマルパークペット霊園"}, "S4a91e2": {"query": "ペットのお葬式 The Garden 柏 柏市", "name": "ペットのお葬式 The Garden 柏"}, "S3149c9": {"query": "妙泉寺 ペット供養 台東区", "name": "妙泉寺 ペット供養"}, "S5996ec": {"query": "ペット霊園 みどり野 ひたちなか市", "name": "ペット霊園 みどり野"}, "S65f8ee": {"query": "永昌院ペットパレス 足立区", "name": "永昌院ペットパレス"}, "S017bd6": {"query": "オズペットセレモニー 横浜市", "name": "オズペットセレモニー"}, "S406919": {"query": "ペット霊苑 やすらぎ三次 三次市", "name": "ペット霊苑やすらぎ三次"}, "S4c30ae": {"query": "ペット霊園 愛の森 各務原市", "name": "ペット霊園 愛の森"}, "S0b7c2f": {"query": "訪問ペット火葬セレモニーオリーブ 船橋市", "name": "訪問ペット火葬セレモニーオリーブ"}, "S1ac86b": {"query": "熊本総合ペット霊園ゆうみん社 上益城郡益城町", "name": "熊本総合ペット霊園ゆうみん社"}, "S183a39": {"query": "ペット葬祭・エンゼルランド 日置市", "name": "ペット葬祭・エンゼルランド"}, "S4224fe": {"query": "淡路ペット霊園 チロの日記 淡路市", "name": "淡路ペット霊園 チロの日記"}, "S10acd6": {"query": "稱名院 動物霊堂（練馬） 練馬区", "name": "稱名院 動物霊堂（練馬）"}, "Se1d99a": {"query": "名古屋ペット霊園 宝泉寺 名古屋市天白区", "name": "名古屋ペット霊園 宝泉寺"}, "Sa5fd1b": {"query": "JAのペット葬 ペットの天国 世田谷区", "name": "JAのペット葬 ペットの天国"}, "Sa25e7d": {"query": "ペットメモリアルZoo 札幌市白石区", "name": "ペットメモリアルZoo"}, "S8a7e14": {"query": "宇治動物霊園 宇治市", "name": "宇治動物霊園"}, "Se0f92e": {"query": "神戸善光寺 ペット供養塔 神戸市灘区", "name": "神戸善光寺 ペット供養塔"}, "S744f45": {"query": "エンジェルメモリアルパーク 神戸市須磨区", "name": "エンジェルメモリアルパーク"}, "Sd56125": {"query": "フレンズペットメモリアル 名古屋市守山区", "name": "フレンズペットメモリアル"}, "S801ab8": {"query": "瑞岩寺 ペット供養墓 太田市", "name": "瑞岩寺 ペット供養墓"}, "S96800f": {"query": "ペット火葬モニー 武蔵村山市", "name": "ペット火葬モニー"}, "Sc5dde5": {"query": "ファミーユ 和光 和光市", "name": "ファミーユ 和光"}, "Sf156a7": {"query": "東大阪動物霊園 東大阪市", "name": "東大阪動物霊園"}, "S91ed90": {"query": "大分ペット葬儀社 大分市", "name": "大分ペット葬儀社"}, "Se2b0db": {"query": "沖縄ペット葬祭 永遠の家まごころ 沖縄市", "name": "沖縄ペット葬祭 永遠の家まごころ"}, "S88c9fd": {"query": "スカイフレンドパーク 三豊市", "name": "スカイフレンドパーク"}, "Sbc1e99": {"query": "ペット霊園 郡上八幡 自然苑 郡上市", "name": "ペット霊園 郡上八幡 自然苑"}, "Sc5e44c": {"query": "大東動物霊園 大東市", "name": "大東動物霊園"}, "S688dca": {"query": "海徳寺 ペット納骨堂 習志野市", "name": "海徳寺 ペット納骨堂"}, "S6ebae2": {"query": "珠洲ペット斎場 紫苑 珠洲市", "name": "珠洲ペット斎場 紫苑"}, "Scf95e2": {"query": "アイペットメモリアル 貝塚市", "name": "アイペットメモリアル"}, "S38d591": {"query": "蒲郡ペット霊園社 蒲郡市", "name": "蒲郡ペット霊園社"}, "S0c4f9d": {"query": "武蔵村山ペットメモリアルパーク 武蔵村山市", "name": "武蔵村山ペットメモリアルパーク"}, "S5818be": {"query": "観蔵院ペット霊園ニルバーナ 練馬区", "name": "観蔵院ペット霊園ニルバーナ"}, "Se247dc": {"query": "西国ペット浄苑 茨木市", "name": "西国ペット浄苑"}, "S486255": {"query": "ペットエンジェルゲイト横浜青葉 横浜市青葉区", "name": "ペットエンジェルゲイト横浜青葉"}, "Sf259f2": {"query": "小松ペット霊園 小松市", "name": "小松ペット霊園"}, "S91417c": {"query": "心のふるさと 徳島霊園 徳島市", "name": "心のふるさと 徳島霊園"}, "Sa765be": {"query": "西信寺別院大泉霊園 練馬区", "name": "西信寺別院大泉霊園"}, "S2bbcbc": {"query": "USA動物霊園フェアリーパーク 宇佐市", "name": "USA動物霊園フェアリーパーク"}, "S2edc19": {"query": "岡崎ペットセレモニーまんぷく寺 岡崎市", "name": "岡崎ペットセレモニーまんぷく寺"}, "S5f9aab": {"query": "ペット霊園ひまわりの丘 由利本荘市", "name": "ペット霊園ひまわりの丘"}, "S735745": {"query": "ステラ☆ミラ行徳 市川市", "name": "ステラ☆ミラ行徳"}, "Sa69bd5": {"query": "聖苑花みずき ペット霊園 越谷市", "name": "聖苑花みずき ペット霊園"}, "S8b0028": {"query": "ペットの郷 龍ケ崎 牛久市", "name": "ペットの郷 龍ケ崎"}, "S19beac": {"query": "足利ペット斎場 正蓮寺 足利市", "name": "足利ペット斎場 正蓮寺"}, "Se879c7": {"query": "ペット総合斎場・霊園・火葬 夢の杜 北松浦郡佐々町", "name": "ペット総合斎場・霊園・火葬 夢の杜"}, "S821f14": {"query": "ペットエンジェルゲイト東京池袋 豊島区", "name": "ペットエンジェルゲイト東京池袋"}, "S75bd01": {"query": "ペット霊園古潭 旭川市", "name": "ペット霊園古潭"}, "S8a446c": {"query": "京都ペット葬儀社（日本ペットランド） 京都市西京区", "name": "京都ペット葬儀社（日本ペットランド）"}, "S5b31cc": {"query": "釜石ペット斎場 日高寺 釜石市", "name": "釜石ペット斎場 日高寺"}, "Sa89cb5": {"query": "武雄高峰寺 ペット葬儀 武雄市", "name": "武雄高峰寺 ペット葬儀"}, "S7687c8": {"query": "和合寺ペットセレモニー 函館市", "name": "和合寺ペットセレモニー"}, "Sbc733f": {"query": "釧路ペット霊園 おもいで 釧路郡釧路町", "name": "釧路ペット霊園 おもいで"}, "S01f9c6": {"query": "エンジェルペット火葬 聖籠町", "name": "エンジェルペット火葬"}, "S576d46": {"query": "玉雲寺 ペットのお葬式 春日井市", "name": "玉雲寺 ペットのお葬式"}, "Se67542": {"query": "高知土佐ペット霊園 高知市", "name": "高知土佐ペット霊園"}, "S3d2ced": {"query": "一畑薬師動物愛護霊園 出雲市", "name": "一畑薬師動物愛護霊園"}, "Se44fe4": {"query": "ペット霊園 天使の森 飯塚市", "name": "ペット霊園 天使の森"}, "S34594c": {"query": "ペットセレモニープレア東京 足立区", "name": "ペットセレモニープレア東京"}, "S67058a": {"query": "合掌の郷 ペットメモリアルガーデン 横浜市戸塚区", "name": "合掌の郷 ペットメモリアルガーデン"}, "S4d2278": {"query": "四谷 本性寺（ペットの埋葬） 新宿区", "name": "四谷 本性寺（ペットの埋葬）"}, "Sa52018": {"query": "愛ペットメモリアルパーク伊賀 伊賀市", "name": "愛ペットメモリアルパーク伊賀"}, "S6132de": {"query": "称念寺（猫寺）動物供養 京都市上京区", "name": "称念寺（猫寺）動物供養"}, "S2102e1": {"query": "名古屋ペットセレモニー 眞如院 名古屋市瑞穂区", "name": "名古屋ペットセレモニー 眞如院"}, "S1be423": {"query": "縁の里動物霊園 茨木市", "name": "縁の里動物霊園"}, "S42cba6": {"query": "ペット葬儀 ペット火葬 あすかの郷 越谷市", "name": "ペット葬儀 ペット火葬 あすかの郷"}, "S105757": {"query": "厚木動物メモリアルパーク 厚木市", "name": "厚木動物メモリアルパーク"}, "S12731c": {"query": "スマイルセレモニー 小牧市", "name": "スマイルセレモニー"}, "S1ba61b": {"query": "ペットセレモニーWAVY 平塚市", "name": "ペットセレモニーWAVY"}, "S44cdad": {"query": "アイムペットメモリアル 東大阪市", "name": "アイムペットメモリアル"}, "S3faf99": {"query": "さくら動物霊園（金井寺） 大牟田市", "name": "さくら動物霊園（金井寺）"}, "S4c6fc4": {"query": "慈恵院付属多摩犬猫霊園 府中市", "name": "慈恵院付属多摩犬猫霊園"}, "S2de21d": {"query": "ペットワールド 三重郡菰野町", "name": "ペットワールド"}, "S2e65ad": {"query": "三仙院 土岐市", "name": "三仙院"}, "S299355": {"query": "せたがやペット斎場 世田谷区", "name": "せたがやペット斎場"}, "S062410": {"query": "広島ペットセレモニー 広島市南区", "name": "広島ペットセレモニー"}, "S00c3bc": {"query": "ペットの天使 京都市山科区", "name": "ペットの天使"}, "S3478aa": {"query": "ペットセレモニーレインボー 半田市", "name": "ペットセレモニーレインボー"}, "S14aff8": {"query": "ジャパンペットセレモニーさいたま さいたま市大宮区", "name": "ジャパンペットセレモニーさいたま"}, "S0af832": {"query": "愛ペットセレモニー 針木ペット斎場 高知市", "name": "愛ペットセレモニー 針木ペット斎場"}, "S3e759e": {"query": "北海道ペットセレモニー（ペットメモリアル円明寺） 上川郡当麻町", "name": "北海道ペットセレモニー（ペットメモリアル円明寺）"}, "S1697f3": {"query": "名張動物霊園 名張市", "name": "名張動物霊園"}, "S586bdc": {"query": "ペットのおそうしきくまちゃん（西村葬儀社） 横須賀市", "name": "ペットのおそうしきくまちゃん（西村葬儀社）"}, "S3e40ea": {"query": "ペットロイヤルセレモニー いなべ市", "name": "ペットロイヤルセレモニー"}, "S3307ff": {"query": "メモリアルマインド 西郷村", "name": "メモリアルマインド"}, "S24850e": {"query": "訪問ペット火葬・葬儀 MAHALO（マハロ） 大和市", "name": "訪問ペット火葬・葬儀 MAHALO（マハロ）"}, "S762c75": {"query": "城陽動物霊園 城陽市", "name": "城陽動物霊園"}, "Sb83f53": {"query": "逢の杜ペット霊園 東広島市", "name": "逢の杜ペット霊園"}, "Sb8d6d3": {"query": "伊勢原動物霊園 伊勢原市", "name": "伊勢原動物霊園"}, "Sa7529a": {"query": "東松山ペットメモリアルパーク 東松山市", "name": "メモリアルパーク"}, "S9e1500": {"query": "正源寺付属 つつじ動物霊園 久留米市", "name": "正源寺付属 つつじ動物霊園"}, "Sda5bf8": {"query": "日蓮宗安楽寺 和歌山市", "name": "日蓮宗安楽寺"}, "S992687": {"query": "北九州動物霊園 北九州市小倉南区", "name": "北九州動物霊園"}, "Sb5b073": {"query": "東日本ペット霊園 いわき市", "name": "東日本ペット霊園"}, "Sa9a9b5": {"query": "ペット葬祭センター福島 福島市", "name": "ペット葬祭センター福島"}, "See9362": {"query": "ペット霊園宇都宮 日光市", "name": "ペット霊園宇都宮"}, "Sd7f2f3": {"query": "一宮どうぶつ霊園 一宮市", "name": "一宮どうぶつ霊園"}, "S97b9b4": {"query": "平野動物霊園 大阪市平野区", "name": "平野動物霊園"}, "Sb00a5f": {"query": "神戸動物霊園 神戸市西区", "name": "神戸動物霊園"}, "Sea5995": {"query": "ペット葬祭・霊園ヘブンパーク 青梅市", "name": "ペット葬祭・霊園ヘブンパーク"}, "Sc07e68": {"query": "ペット火葬真愛メモリアル 川口市", "name": "ペット火葬真愛メモリアル"}, "Sbed418": {"query": "東海動物霊苑 豊田市", "name": "東海動物霊苑"}, "S966ebe": {"query": "アニマルライフケア沼津 沼津市", "name": "アニマルライフケア沼津"}, "S7354ed": {"query": "河北ペット火葬 西村山郡河北町", "name": "河北ペット火葬"}, "Sdc10c9": {"query": "道後フォレストガーデン 松山市", "name": "道後フォレストガーデン"}, "S882934": {"query": "豊中動物霊園 豊中市", "name": "豊中動物霊園"}, "S8362d6": {"query": "石橋ペット斎場（万福寺） 池田市", "name": "石橋ペット斎場（万福寺）"}, "S9ecdba": {"query": "ペット霊園 にじの葬祭 熊本市北区", "name": "ペット霊園 にじの葬祭"}, "Sbeb35e": {"query": "ペット霊園やすらぎの里 都城市", "name": "ペット霊園やすらぎの里"}, "Scaf564": {"query": "ひかりペット霊園 坂戸市", "name": "ひかりペット霊園"}, "Sbcf2bc": {"query": "JAのペット葬いのり 児湯郡新富町", "name": "JAのペット葬いのり"}, "S675d63": {"query": "ペット葬・ペット霊園 虹の丘 桑名市", "name": "ペット葬・ペット霊園 虹の丘"}, "Sf956c5": {"query": "小田ペット葬祭（ペット小田葬儀センター） 熊毛郡田布施町", "name": "小田ペット葬祭（ペット小田葬儀センター）"}, "S9b3e03": {"query": "郡山動物霊園 うねめの杜 郡山市", "name": "郡山動物霊園 うねめの杜"}, "S4ba28d": {"query": "日蓮宗 法華道場 光胤山 本光寺 市川市大野町", "name": "日蓮宗 法華道場 光胤山 本光寺"}, "S2be8f0": {"query": "ペット訪問火葬STELLA千葉 柏市", "name": "ペット訪問火葬STELLA千葉"}, "Sef79f6": {"query": "こころみたすペット家族葬ホール 豊中市", "name": "こころみたすペット家族葬ホール"}, "S181128": {"query": "六甲ペットメモリーズ 神戸市北区", "name": "六甲ペットメモリーズ"}, "S495b9e": {"query": "あやめの里ペット霊堂 南アルプス市", "name": "あやめの里ペット霊堂"}, "S3cf236": {"query": "妙善寺 ペット供養・ペット葬儀 小田原市", "name": "妙善寺 ペット供養・ペット葬儀"}, "S948896": {"query": "寿量寺附属 真心動物霊園 町田市", "name": "寿量寺附属 真心動物霊園"}, "S33db8a": {"query": "西部緑地動物霊苑 金沢市", "name": "西部緑地動物霊苑"}, "S1f8f5f": {"query": "福井動物霊苑 福井市", "name": "福井動物霊苑"}, "S27ad5e": {"query": "ペットメモリアルハーティー 大野城市", "name": "ペットメモリアルハーティー"}, "S988c93": {"query": "ペットメモリアル横浜湘南 茅ヶ崎市", "name": "ペットメモリアル横浜湘南"}, "Se1bf8d": {"query": "いわきペット霊園 いわき市", "name": "いわきペット霊園"}, "S61877c": {"query": "草津・栗東セレモニーホール 栗東市", "name": "草津・栗東セレモニーホール"}, "S40d9e2": {"query": "犬友社動物霊園・加古川納骨堂 加古川市", "name": "犬友社動物霊園・加古川納骨堂"}, "S16e474": {"query": "徳島ペット供養苑 徳島市", "name": "徳島ペット供養苑"}, "Se98408": {"query": "ペットメモリアル昭島 昭島市", "name": "ペットメモリアル昭島"}, "Sdcfe26": {"query": "ペットメモリアルパーク サンフラワー 豊川市", "name": "ペットメモリアルパーク サンフラワー"}, "S171605": {"query": "ペットメモリアルあさひ 旭市", "name": "ペットメモリアルあさひ"}, "S2112a3": {"query": "ペットエンジェルゲイト埼玉川口 川口市", "name": "ペットエンジェルゲイト埼玉川口"}, "Sea5622": {"query": "小樽ペット霊園（観昌寺） 小樽市", "name": "小樽ペット霊園（観昌寺）"}, "S4b8894": {"query": "常陸国出雲大社 ペット霊園 笠間市", "name": "常陸国出雲大社 ペット霊園"}, "S69f974": {"query": "自然葬の霊園 那須の丘 那須町", "name": "自然葬の霊園 那須の丘"}, "S5006b7": {"query": "港区ペットセレモニー＆ペット霊園 港区", "name": "港区ペットセレモニー＆ペット霊園"}, "S23b899": {"query": "ペット霊園ソウルメイト 東京分室（長福寺） 杉並区", "name": "ペット霊園ソウルメイト 東京分室（長福寺）"}, "S54fbcf": {"query": "ワンニャン・メモリアル 那覇市", "name": "ワンニャン・メモリアル"}, "S31424d": {"query": "水鈴舎ペットセレモニー山梨 南巨摩郡富士川町", "name": "水鈴舎ペットセレモニー山梨"}, "S9cdae7": {"query": "ペットメモリアル 中頭郡西原町", "name": "ペットメモリアル"}, "S183aea": {"query": "ペットのお寺 千寿院 藤井寺分院 藤井寺市", "name": "ペットのお寺 千寿院 藤井寺分院"}, "S66f7e2": {"query": "千葉たんぽぽ墓苑 千葉市若葉区", "name": "千葉たんぽぽ墓苑"}, "S434dab": {"query": "施福院ペット霊園 高知市", "name": "施福院ペット霊園"}, "S109062": {"query": "ペット供養墓 放生慈斉塔（佐々中央霊園） 北松浦郡佐々町", "name": "ペット供養墓 放生慈斉塔（佐々中央霊園）"}, "S48acc8": {"query": "郡山ペット霊園 本宮市", "name": "郡山ペット霊園"}, "Sb22bec": {"query": "不動の杜ペット霊園 千葉市若葉区", "name": "不動の杜ペット霊園"}, "Sa2fae7": {"query": "市川ペット霊園 市川市", "name": "市川ペット霊園"}, "S7f4bb0": {"query": "すみだ動物慰霊堂 墨田区", "name": "すみだ動物慰霊堂"}, "S6acf91": {"query": "城東動物霊園 江戸川区", "name": "城東動物霊園"}, "S14b5f5": {"query": "ペット霊園直方 直方市", "name": "ペット霊園直方"}, "Sd95a31": {"query": "ペットセレモ福岡 福岡市東区", "name": "ペットセレモ福岡"}, "S2358f8": {"query": "アニマルレストガーデン 橋本市", "name": "アニマルレストガーデン"}, "S501778": {"query": "リン・ペット・セメタリー 千葉市緑区", "name": "リン・ペット・セメタリー"}, "S50a5de": {"query": "どうぶつの森霊園 静岡市葵区", "name": "どうぶつの森霊園"}, "Sc0ed0c": {"query": "ステラ☆ミラ蓮田 蓮田市", "name": "ステラ☆ミラ蓮田"}, "S1ba768": {"query": "さくらペット霊園 佐倉市", "name": "さくらペット霊園"}, "S06fda3": {"query": "八千代ペット霊園 八千代市", "name": "八千代ペット霊園"}, "S5299d7": {"query": "竺園寺別院 慈生院 市川市", "name": "竺園寺別院 慈生院"}, "S7bf45b": {"query": "東京ペット霊堂 大田区", "name": "東京ペット霊堂"}, "S0801bc": {"query": "てんのうじペット霊園 大阪市天王寺区", "name": "てんのうじペット霊園"}, "S51cb03": {"query": "大阪生駒ペット霊園 四條畷市", "name": "大阪生駒ペット霊園"}, "S5175e2": {"query": "大塚山ペット霊園社 天理市", "name": "大塚山ペット霊園社"}, "Sfb31d7": {"query": "香川県ペットメモリアルパーク 御殿動物霊園葬斎場 高松市", "name": "香川県ペットメモリアルパーク 御殿動物霊園葬斎場"}, "S28f707": {"query": "ハートランド福岡 筑紫野市", "name": "ハートランド福岡"}, "S0393e3": {"query": "大分ペット斎場正雲寺 由布市", "name": "大分ペット斎場正雲寺"}, "Sc86270": {"query": "妙法寺付属大蔵動物霊園 世田谷区", "name": "妙法寺付属大蔵動物霊園"}, "S633846": {"query": "福岡動物敬愛舎 八女郡広川町", "name": "福岡動物敬愛舎"}, "S0780b0": {"query": "福岡ペット斎場 那珂川市", "name": "福岡ペット斎場"}, "S41ef0e": {"query": "浦和ペット霊園 さいたま市桜区", "name": "浦和ペット霊園"}, "Se3d8b8": {"query": "ペットセレモニー岐阜 日野霊園 岐阜市", "name": "ペットセレモニー岐阜 日野霊園"}, "S932ef2": {"query": "さんだ動物霊園 三田市", "name": "さんだ動物霊園"}, "S136c61": {"query": "ペットのお葬式＆思い出工房 奈良動物霊園 奈良市", "name": "ペットのお葬式＆思い出工房 奈良動物霊園"}, "Sefe9bf": {"query": "おさゆき動物霊苑 北九州市小倉南区", "name": "おさゆき動物霊苑"}, "Sd950b1": {"query": "ペット寺院エンゼルパーク 那珂川市", "name": "ペット寺院エンゼルパーク"}, "S41c14a": {"query": "ペット霊園 ドリームランド 児湯郡新富町", "name": "ペット霊園 ドリームランド"}, "S56057f": {"query": "慈愛の丘 とそ動物霊園 鹿児島市", "name": "慈愛の丘 とそ動物霊園"}, "S39c9b7": {"query": "PAWS MEMORY（パウズメモリー） 品川区", "name": "PAWS MEMORY"}, "S62bd74": {"query": "大阪ペット葬祭・光堂（ひかりどう） 大阪市平野区", "name": "大阪ペット葬祭・光堂"}, "Sef1a4d": {"query": "わんにゃんセレモニーエムズ 神戸市長田区", "name": "わんにゃんセレモニーエムズ"}, "Sea883a": {"query": "京阪犬友社 枚方市", "name": "京阪犬友社"}, "Sccf116": {"query": "メモリーランド 小城市", "name": "メモリーランド"}, "Sfff2f8": {"query": "とわの虹 ペットメモリアル滋賀 大津市", "name": "とわの虹 ペットメモリアル滋賀"}, "S3bbcfb": {"query": "光浄ペットメモリアル 佐賀市", "name": "光浄ペットメモリアル"}, "S75f237": {"query": "ディアペット川越 川越市", "name": "ディアペット川越"}, "Sc65d08": {"query": "関西動物敬愛社 大阪市浪速区", "name": "関西動物敬愛社"}, "Se37282": {"query": "酉谷寺ペット霊園 下関市", "name": "酉谷寺ペット霊園"}, "Sc36d29": {"query": "慈恵院 | 多摩犬猫霊園 足立別院 足立区", "name": "慈恵院 | 多摩犬猫霊園 足立別院"}, "S908c69": {"query": "ペット霊園 八木山高原 飯塚市", "name": "ペット霊園 八木山高原"}, "S29a4c3": {"query": "ペットメモリアル麻布称名寺 港区", "name": "ペットメモリアル麻布称名寺"}, "Se37a9d": {"query": "あいペットセレモニー 浜松市", "name": "あいペットセレモニー"}, "S1c4c30": {"query": "さくらペット霊園 東温市", "name": "さくらペット霊園"}, "S503ecc": {"query": "槃若寺（妙法動物塚） 交野市", "name": "槃若寺（妙法動物塚）"}, "Sf16d58": {"query": "ポチたま霊苑 火葬場 久喜市", "name": "ポチたま霊苑 火葬場"}, "Sc8d0c7": {"query": "ペット霊園 風の丘 北見市", "name": "ペット霊園 風の丘"}, "S456912": {"query": "後志ペット火葬 花の丘 虻田郡倶知安町", "name": "後志ペット火葬 花の丘"}, "S56af13": {"query": "つくばペットユートピア つくば市", "name": "つくばペットユートピア"}, "S57f63d": {"query": "ペット霊苑 フラワーパーク 宇都宮市", "name": "ペット霊苑 フラワーパーク"}, "Sd25098": {"query": "信濃川動物霊園 中野市", "name": "信濃川動物霊園"}, "S4d5fdf": {"query": "中山動物霊園 松本市", "name": "中山動物霊園"}, "S3b3399": {"query": "大分動物霊園メビウス 由布市", "name": "大分動物霊園メビウス"}, "S410cc2": {"query": "ペットロスセレモニーこもれび 霧島市", "name": "ペットロスセレモニーこもれび"}, "S049e52": {"query": "ペットメモリアルたいら いわき市", "name": "ペットメモリアルたいら"}, "S9f1709": {"query": "にいがたPETガーデン 新潟市西区", "name": "にいがたPETガーデン"}, "Sad40f6": {"query": "比婆西清掃社 ペット火葬 庄原市", "name": "比婆西清掃社 ペット火葬"}, "S2971aa": {"query": "兵庫ペットセレモニー 神戸市兵庫区", "name": "兵庫ペットセレモニー"}, "S9bf3dd": {"query": "東京ペットセレモニー 世田谷区", "name": "東京ペットセレモニー"}, "S51aad1": {"query": "家族の杜 奈良動物霊園 奈良市", "name": "家族の杜 奈良動物霊園"}, "S8fe9c9": {"query": "炭山ペットパーク 宇治市", "name": "炭山ペットパーク"}, "S8bddbf": {"query": "東長寺 ペット火葬 新宿区", "name": "東長寺 ペット火葬"}, "Sde9ab4": {"query": "ステラ☆ミラ小平 小平市", "name": "ステラ☆ミラ小平"}, "Sebe6ac": {"query": "ペットセレモニー浜松 浜松市", "name": "ペットセレモニー浜松"}, "S8a84cf": {"query": "ペット葬祭 清霊園 藤枝市", "name": "ペット葬祭 清霊園"}, "S7d92a5": {"query": "あかりテラス 刈田郡蔵王町", "name": "あかりテラス"}, "S234769": {"query": "北白川ペット霊園 京都市左京区", "name": "北白川ペット霊園"}, "S83c40e": {"query": "洛西ペット葬儀社（大正寺） 長岡京市", "name": "洛西ペット葬儀社"}, "Sc48159": {"query": "芦屋動物霊園 芦屋市", "name": "芦屋動物霊園"}, "S3b4974": {"query": "ペット葬祭 へいあんの光 阿波市", "name": "ペット葬祭 へいあんの光"}, "S3d296c": {"query": "ペットセレモニーノアの杜 岐阜市", "name": "ペットセレモニーノアの杜"}, "S9e88d6": {"query": "東京たんぽぽ墓苑 江東区", "name": "東京たんぽぽ墓苑"}, "Scbd928": {"query": "北摂池田ペット霊園 池田市", "name": "北摂池田ペット霊園"}, "S2deefe": {"query": "ペットのお葬儀屋さん 福岡東火葬場（こころ工房） 福岡市東区", "name": "ペットのお葬儀屋さん 福岡東火葬場（こころ工房）"}, "Sc776a2": {"query": "東金ペットメモリアル 東金市", "name": "東金ペットメモリアル"}, "S220f86": {"query": "ポチたま霊苑 加須市", "name": "ポチたま霊苑"}, "S807f17": {"query": "いつくしみ顕彰会・輪廻浄処 三養基郡基山町", "name": "いつくしみ顕彰会・輪廻浄処"}, "Sfdd134": {"query": "久留米ペット火葬センター 三養基郡みやき町", "name": "久留米ペット火葬センター"}, "Sf9fc1e": {"query": "熊本のペット火葬 ホトリ 熊本市南区", "name": "熊本のペット火葬 ホトリ"}, "S8343f7": {"query": "ペット訪問火葬 道しるべ熊本 熊本市東区", "name": "ペット訪問火葬 道しるべ熊本"}, "S9adeaa": {"query": "愛ペット葬祭やすらぎ うるま市", "name": "愛ペット葬祭やすらぎ"}, "S4508d6": {"query": "多摩川ドグウッドクラブ 川崎市多摩区", "name": "多摩川ドグウッドクラブ"}, "Sfacbac": {"query": "京都ペット斎場 京都市南区", "name": "京都ペット斎場"}, "S6b9379": {"query": "ペット葬儀三重（伊勢志摩愛受院） 伊勢市", "name": "ペット葬儀三重（伊勢志摩愛受院）"}, "Sc832bb": {"query": "安洞院 ペット供養 福島市", "name": "安洞院 ペット供養"}, "S11dbf3": {"query": "秋川霊園 鹿光墓苑（ペット霊園） 日の出町", "name": "秋川霊園 鹿光墓苑（ペット霊園）"}, "Sccfc1e": {"query": "ヤマトペット霊園 杉並区", "name": "ヤマトペット霊園"}, "S8ed284": {"query": "ペット火葬板橋 板橋区", "name": "ペット火葬板橋"}, "Sddda98": {"query": "ペットヘブン 横浜市神奈川区", "name": "ペットヘブン"}, "S5ba910": {"query": "ペットの火葬あいり さいたま市緑区", "name": "ペットの火葬あいり"}, "S04bc24": {"query": "ペットセレモニーねむの木 さいたま市見沼区", "name": "ペットセレモニーねむの木"}, "S9459f3": {"query": "愛心ペットセレモニー埼玉 ふじみ野市", "name": "愛心ペットセレモニー埼玉"}, "S54ff62": {"query": "ディアペット朝霞 朝霞市", "name": "ディアペット朝霞"}, "Seb57a2": {"query": "ペットセレモニーおもかげ 東松山市", "name": "ペットセレモニーおもかげ"}, "Seb65c7": {"query": "ペット葬儀社ペットマザー大阪火葬斎場 大阪市中央区", "name": "ペット葬儀社ペットマザー大阪火葬斎場"}, "Se459ec": {"query": "大阪稲荷山動物霊園（稲荷山ペットパーク） 東大阪市", "name": "大阪稲荷山動物霊園"}, "S3a0faa": {"query": "阪和動物霊園 泉佐野市", "name": "阪和動物霊園"}, "S66990f": {"query": "神戸どうぶつセレモニー 神戸市西区", "name": "神戸どうぶつセレモニー"}, "S14d646": {"query": "ペット霊園 さわらメモリアルパーク 福岡市早良区", "name": "ペット霊園 さわらメモリアルパーク"}, "S11d757": {"query": "大龍寺動物霊園 多治見市", "name": "大龍寺動物霊園"}, "S9c2cde": {"query": "ペットメモリアルぽちたま 春日部市", "name": "ペットメモリアルぽちたま"}, "S5493f2": {"query": "株式会社誠行社 逗子市", "name": "株式会社誠行社"}, "S9b3bec": {"query": "青い森ペット斎場・やすらぎの里ペット霊園 青森市", "name": "青い森ペット斎場・やすらぎの里ペット霊園"}, "S36f47a": {"query": "ペットの訪問火葬 プリエール 木更津市", "name": "ペットの訪問火葬 プリエール"}, "S4342ee": {"query": "京葉動物保護協会 柏市", "name": "京葉動物保護協会"}, "Sb821f7": {"query": "ペットメモリーポラリス 船橋市", "name": "ペットメモリーポラリス"}, "Sbd4890": {"query": "グッドディスタンス ペット セレモニー 八千代市", "name": "グッドディスタンス ペット セレモニー"}, "Se163c2": {"query": "千葉ペットセレモニー 千葉市美浜区", "name": "千葉ペットセレモニー"}, "S861624": {"query": "オハナペットメモリアル 印西市", "name": "オハナペットメモリアル"}, "S5427f2": {"query": "松戸ペット霊園 松戸市", "name": "松戸ペット霊園"}, "S91cdeb": {"query": "アーバンペット葬儀社 船橋支社 船橋市", "name": "アーバンペット葬儀社 船橋支社"}, "S8ec33a": {"query": "旭川ひばりが丘ペット火葬園 上川郡鷹栖町", "name": "旭川ひばりが丘ペット火葬園"}, "Sfb5dce": {"query": "帯広ペット霊園 中川郡幕別町", "name": "帯広ペット霊園"}, "S2a7749": {"query": "道南ペット霊園函館 亀田郡七飯町", "name": "道南ペット霊園函館"}, "S942ea0": {"query": "愛ペット動物霊園 札幌市中央区", "name": "愛ペット動物霊園"}, "Sb428bd": {"query": "ペットメモリアルサービス 苫小牧市", "name": "ペットメモリアルサービス"}, "S761d97": {"query": "ペットエンゼル岩手 滝沢市", "name": "ペットエンゼル岩手"}, "Sdbddec": {"query": "サニーサンペットメモリアル 盛岡市", "name": "サニーサンペットメモリアル"}, "Sa4611d": {"query": "アキタアニマル倶楽部 大仙ホール 大仙市", "name": "アキタアニマル倶楽部 大仙ホール"}, "S53b034": {"query": "アキタアニマル倶楽部 秋田ホール 秋田市", "name": "アキタアニマル倶楽部 秋田ホール"}, "S870493": {"query": "庄内ペット霊園 酒田市", "name": "庄内ペット霊園"}, "Scf5387": {"query": "玉川ペット霊園 石川郡玉川村", "name": "玉川ペット霊園"}, "S523e5a": {"query": "イセサキPKサービス 伊勢崎市", "name": "イセサキPKサービス"}, "Sd1aa41": {"query": "ディアペットさいたま 上尾市", "name": "ディアペットさいたま"}, "Safcc83": {"query": "川口動物霊堂 川口市", "name": "川口動物霊堂"}, "S084b60": {"query": "ペットメモリアルパーク慈愛園 春日部市", "name": "ペットメモリアルパーク慈愛園"}, "Se0a0fe": {"query": "ペットセレモニープレア千葉式場 千葉市稲毛区", "name": "ペットセレモニープレア千葉式場"}, "S74b4b1": {"query": "動物苑 柏市", "name": "動物苑"}, "S85955a": {"query": "船橋ペット斎場 船橋市", "name": "船橋ペット斎場"}, "S078ca1": {"query": "ペットセレモニープレア松戸 松戸市", "name": "プレア"}, "S0d1740": {"query": "蓮華寺付属 哲学堂動物霊園 中野区", "name": "蓮華寺付属 哲学堂動物霊園"}, "S9e38f7": {"query": "八王子動物霊園 八王子市", "name": "八王子動物霊園"}, "Scd0216": {"query": "八王子下柚木ペット霊園 八王子市", "name": "八王子下柚木ペット霊園"}, "S9f181b": {"query": "大森ペット霊堂 大田区", "name": "大森ペット霊堂"}, "Sf45030": {"query": "真蔵院動物霊園 江戸川区", "name": "真蔵院動物霊園"}, "Sb2bece": {"query": "蓮昭寺 お寺のペット供養 平塚市", "name": "蓮昭寺 お寺のペット供養"}, "Sa3a602": {"query": "ポチたま霊園 横浜市戸塚区", "name": "ポチたま霊園"}, "S76a3f5": {"query": "よこはま動物葬儀センター 横浜市瀬谷区", "name": "よこはま動物葬儀センター"}, "S3f9df6": {"query": "平和会ペットメモリアルパーク 横浜市青葉区・川崎市麻生区", "name": "平和会ペットメモリアルパーク"}, "Scb4a2f": {"query": "ペット葬祭・霊園相模の園 相模原市南区", "name": "ペット葬祭・霊園相模の園"}, "S611d1d": {"query": "慈愛堂動物浄苑 上越市", "name": "慈愛堂動物浄苑"}, "Sbcaec6": {"query": "北陸ペット葬儀社 富山市", "name": "北陸ペット葬儀社"}, "Sd4ef6b": {"query": "高岡ペット葬儀社 高岡市", "name": "高岡ペット葬儀社"}, "Sff49d6": {"query": "大乗寺山動物霊園 金沢市", "name": "大乗寺山動物霊園"}, "Sf408b4": {"query": "どうぶつセレモニーおおぞら 鯖江市", "name": "どうぶつセレモニーおおぞら"}, "S347000": {"query": "ペット霊園 浄土の里 甲府市", "name": "ペット霊園 浄土の里"}, "Saf555c": {"query": "ペットのあしあと 飯田市", "name": "ペットのあしあと"}, "S11b65d": {"query": "愛ペットセレモニーホール大垣 大垣市", "name": "愛ペットセレモニーホール大垣"}, "S9e0e34": {"query": "みどり霊園 PETなないろぷらす 浜松市中央区", "name": "みどり霊園 PETなないろぷらす"}, "S53ebbb": {"query": "平澤寺動物霊園 静岡市駿河区", "name": "平澤寺動物霊園"}, "Sbd2aea": {"query": "慈妙院動物霊園 春日井市", "name": "慈妙院動物霊園"}, "S298dd9": {"query": "豊橋動物霊苑 豊橋市", "name": "豊橋動物霊苑"}, "S829787": {"query": "三河動物愛護協会 豊田市", "name": "三河動物愛護協会"}, "Sfb05bb": {"query": "国昌寺付属彦根動物霊園 彦根市", "name": "国昌寺付属彦根動物霊園"}, "Se470c1": {"query": "比叡平ペット霊園 京都市山科区", "name": "比叡平ペット霊園"}, "S4d3b06": {"query": "千手院動物霊園 堺市南区", "name": "千手院動物霊園"}, "S7d2886": {"query": "愛願院 ペット霊苑 堺市西区", "name": "愛願院 ペット霊苑"}, "S55a861": {"query": "大阪ペット霊園社 大阪市旭区", "name": "大阪ペット霊園社"}, "S48f666": {"query": "大阪ペット斎場 大阪市西区", "name": "大阪ペット斎場"}, "S07118b": {"query": "総合ペットセレモニー豊中・箕面会館 豊中市", "name": "総合ペットセレモニー豊中・箕面会館"}, "Sc72422": {"query": "ペットのお寺 千寿院 たかつき動物霊園 高槻市", "name": "ペットのお寺 千寿院 たかつき動物霊園"}, "S1fdf4b": {"query": "愛ペットセレモニー尼崎 尼崎市", "name": "愛ペットセレモニー尼崎"}, "Sca0744": {"query": "明石動物霊園 明石市", "name": "明石動物霊園"}, "S2a5368": {"query": "かけはし斎場 岩美郡岩美町", "name": "かけはし斎場"}, "S1fe8eb": {"query": "美保動物霊園 米子市", "name": "美保動物霊園"}, "S3536f9": {"query": "浜田ペット葬祭 ひまわりの丘 浜田市", "name": "浜田ペット葬祭 ひまわりの丘"}, "S78992c": {"query": "愛ペットセレモニー ハロー 西大寺ホール 岡山市東区", "name": "愛ペットセレモニー ハロー 西大寺ホール"}, "S57a0db": {"query": "広島ペット霊苑 広島市南区", "name": "広島ペット霊苑"}, "S1c0622": {"query": "瀬戸動物霊園 福山市", "name": "瀬戸動物霊園"}, "S546706": {"query": "下関動物霊園 下関市", "name": "下関動物霊園"}, "S3ae7dc": {"query": "山口動物霊園 山口市", "name": "山口動物霊園"}, "S80f803": {"query": "さぬき動物霊園 高松市", "name": "さぬき動物霊園"}, "S43463b": {"query": "愛媛総合ペット霊園 西予市", "name": "愛媛総合ペット霊園"}, "Sed9958": {"query": "公園墓地 鉢巻山動物霊園 吾川郡いの町", "name": "公園墓地 鉢巻山動物霊園"}, "S042315": {"query": "ペットのお葬式やさん。 高知市", "name": "ペットのお葬式やさん。"}, "Sbdecef": {"query": "ペットセレモニー 桜PREMIUM 北九州市小倉北区", "name": "ペットセレモニー 桜PREMIUM"}, "Scda797": {"query": "愛ペット・エデン 宮若市", "name": "愛ペット・エデン"}, "Se16301": {"query": "ばんれいパーク 福岡市西区", "name": "ばんれいパーク"}, "S5222d0": {"query": "慈光苑 佐賀市", "name": "慈光苑"}, "S643f2c": {"query": "ペット霊園アニマルへブン 長崎市", "name": "ペット霊園アニマルへブン"}, "S23e587": {"query": "森の中のペット霊園 ペットのおはか 長崎市", "name": "森の中のペット霊園 ペットのおはか"}, "S6940fc": {"query": "植木ペット霊園 熊本市北区", "name": "植木ペット霊園"}, "Sef3e12": {"query": "平塚ペットエンゼル 都城市", "name": "平塚ペットエンゼル"}, "S3bcb39": {"query": "ペットの旅立ち 青森店 青森市", "name": "ペットの旅立ち 青森店"}, "S67ab76": {"query": "ペットの旅立ち 栃木真岡店 真岡市", "name": "ペットの旅立ち 栃木真岡店"}, "S859a3d": {"query": "ペットの旅立ち 山梨店 甲府市", "name": "ペットの旅立ち 山梨店"}, "S9bd555": {"query": "ペットの旅立ち 長野店 長野市", "name": "ペットの旅立ち 長野店"}, "S7dfb4c": {"query": "ペットの旅立ち 福井店 鯖江市", "name": "ペットの旅立ち 福井店"}, "Sb64b4d": {"query": "ペットの旅立ち 松江店 松江市", "name": "ペットの旅立ち 松江店"}, "Seec8da": {"query": "ペットの旅立ち 岡山店 岡山市南区", "name": "ペットの旅立ち 岡山店"}, "S01d0e6": {"query": "ペットの旅立ち 山口店 防府市", "name": "ペットの旅立ち 山口店"}, "S8cafa0": {"query": "ペットの旅立ち 徳島三好店 三好市", "name": "ペットの旅立ち 徳島三好店"}, "S3f334a": {"query": "ペットの旅立ち 高知店 南国市", "name": "ペットの旅立ち 高知店"}, "S5560ae": {"query": "ペットの旅立ち 大分店 宇佐市", "name": "ペットの旅立ち 大分店"}, "S02411c": {"query": "ペットの旅立ち 宮崎中央店 宮崎市", "name": "ペットの旅立ち 宮崎中央店"}, "S23af41": {"query": "パーク熊本ペット霊園 熊本市東区", "name": "パーク熊本ペット霊園"}, "Scce51a": {"query": "県央ペット霊園 大村市", "name": "県央ペット霊園"}, "S971a58": {"query": "ペット訪問火葬シエル岩手 八幡平市", "name": "ペット訪問火葬シエル岩手"}, "S994ece": {"query": "天国への扉 ペットメモリアル盛岡 盛岡市", "name": "天国への扉 ペットメモリアル盛岡"}, "Sddb66f": {"query": "訪問ペット火葬 天国への道しるべ 有田郡有田川町", "name": "訪問ペット火葬 天国への道しるべ"}, "Sa4bd99": {"query": "天国への扉 ペットメモリアル仙台 仙台市青葉区", "name": "天国への扉 ペットメモリアル仙台"}, "S5367fb": {"query": "秋田ペット霊園 秋田市", "name": "秋田ペット霊園"}, "S0413e5": {"query": "訪問ペット火葬 ペットメモリアル山形 米沢市", "name": "訪問ペット火葬 ペットメモリアル山形"}, "Sfa2180": {"query": "エターナルメモリー 水戸市", "name": "エターナルメモリー"}, "S117e63": {"query": "京都ペットセレモニー 京都市南区", "name": "京都ペットセレモニー"}, "Sf73179": {"query": "沖縄ペットエンゼル 中頭郡西原町", "name": "沖縄ペットエンゼル"}, "S611211": {"query": "ペットメモリーアニマルハースへぶん 小平市", "name": "ペットメモリーアニマルハースへぶん"}, "Sd32de7": {"query": "ペット火葬 虹の園 杉並区", "name": "ペット火葬 虹の園"}, "S2d1a33": {"query": "アート・ペットクラブ 東大和市", "name": "アート・ペットクラブ"}, "S7a3167": {"query": "アイリスペットエンジェル 稲城市", "name": "アイリスペットエンジェル"}, "Sc932cd": {"query": "若葉ペットパーク 葛飾区", "name": "若葉ペットパーク"}, "Sb99398": {"query": "京葉ペットセレモニー 足立区", "name": "京葉ペットセレモニー"}, "Sb0e8ff": {"query": "ヘブンパーク 青梅市", "name": "ヘブンパーク"}, "Sa2a15d": {"query": "いせはらペットセレモニー 伊勢原市", "name": "いせはらペットセレモニー"}, "Sd5d20e": {"query": "横浜ペットセレモニー 横浜市中区", "name": "横浜ペットセレモニー"}, "S1319d6": {"query": "ピーエフサービス 横浜市南区", "name": "ピーエフサービス"}, "Sbc85f5": {"query": "ペットセレモニーWAVY横浜 横浜市青葉区", "name": "ペットセレモニーWAVY横浜"}, "Sd30f0e": {"query": "かながわペットセレモニー 相模原市緑区", "name": "かながわペットセレモニー"}, "S100226": {"query": "訪問ペットセレモニー虹の橋 さいたま市岩槻区", "name": "訪問ペットセレモニー虹の橋"}, "S1edb26": {"query": "関東ペットセレモニーユニオン 川口市", "name": "関東ペットセレモニーユニオン"}, "Sdb0d0c": {"query": "オリーブペットライフサポート 志木市", "name": "オリーブペットライフサポート"}, "S220b89": {"query": "天国への扉 ペットメモリアル茨城・つくば つくば市", "name": "天国への扉 ペットメモリアル茨城・つくば"}, "Sc328e1": {"query": "天国への扉 ペットメモリアル大阪南 大阪市城東区", "name": "天国への扉 ペットメモリアル大阪南"}, "S11e48f": {"query": "大阪犬友社 大阪市淀川区", "name": "大阪犬友社"}, "S707991": {"query": "みなとペット葬儀社 摂津市", "name": "みなとペット葬儀社"}, "S5fb225": {"query": "総合ペットセレモニー 豊中会館 豊中市", "name": "総合ペットセレモニー 豊中会館"}, "Sef35f9": {"query": "総合ペットセレモニー 高槻会館 高槻市", "name": "総合ペットセレモニー 高槻会館"}, "S7f2a9c": {"query": "ベルナペットセレモニー 京都市西京区", "name": "ベルナペットセレモニー"}, "S7e5ac0": {"query": "天国への扉 ペットメモリアル奈良・大阪 北葛城郡上牧町", "name": "天国への扉 ペットメモリアル奈良・大阪"}, "S18a436": {"query": "ペットメモリアル デイジー(豊田市) 豊田市", "name": "ペットメモリアル デイジー"}, "Sad5107": {"query": "メモリーズ 北九州 北九州市小倉北区", "name": "メモリーズ 北九州"}, "S0a13db": {"query": "天国への扉 ペットメモリアル福岡 太宰府市", "name": "天国への扉 ペットメモリアル福岡"}, "S366777": {"query": "動愛園 油山斎場 福岡市南区", "name": "動愛園 油山斎場"}, "S7f164b": {"query": "ペットマーチ 福岡市早良区", "name": "ペットマーチ"}, "Sb25159": {"query": "ペット訪問火葬ポピー 鞍手郡小竹町", "name": "ペット訪問火葬ポピー"}, "Sfb3759": {"query": "山梨ペットセレモニー 上野原市", "name": "山梨ペットセレモニー"}, "Se8235c": {"query": "ペットセレモニーリリーフ 名古屋市中区", "name": "ペットセレモニーリリーフ"}, "S5a9c04": {"query": "グリム ペット葬祭場 八王子市", "name": "グリム ペット葬祭場"}, "S31bdd1": {"query": "京浜ペットセレモニー 品川区", "name": "京浜ペットセレモニー"}, "S61972f": {"query": "ペットワールド六義園 文京区", "name": "ペットワールド六義園"}, "S700006": {"query": "動物ねむりの里 町田市", "name": "動物ねむりの里"}, "S914b08": {"query": "ペットセレモニーWITH東京 荒川区", "name": "ペットセレモニーWITH東京"}, "S0e1fbc": {"query": "ペットメモリアル東京(本店) 足立区", "name": "ペットメモリアル東京(本店)"}, "Sd62a6b": {"query": "川崎ペットセレモニー 川崎市川崎区", "name": "川崎ペットセレモニー"}, "Sfe40ab": {"query": "ペットリンク 川崎市高津区", "name": "ペットリンク"}, "S945602": {"query": "山手ペットメモリアル 横浜市中区", "name": "山手ペットメモリアル"}, "S83ff41": {"query": "横浜いのりペット葬儀 横浜市南区", "name": "横浜いのりペット葬儀"}, "Se12f76": {"query": "ペット火葬と空中散骨専門 スカイメモリアル 横浜市港北区", "name": "ペット火葬と空中散骨専門 スカイメモリアル"}, "S9442d8": {"query": "京浜ペットライフサポート 横浜市青葉区", "name": "京浜ペットライフサポート"}, "Saa5452": {"query": "動物霊園さがみの 相模原市", "name": "動物霊園さがみの"}, "S72450c": {"query": "愛ペットメモリアルパーク相模原 相模原市", "name": "愛ペットメモリアルパーク相模原"}, "S4687c1": {"query": "ペットメモリアル浦和美園 さいたま市緑区", "name": "ペットメモリアル浦和美園"}, "S26181b": {"query": "ペットメモリアル ナナコ 北葛飾郡松伏町", "name": "ペットメモリアル ナナコ"}, "S935237": {"query": "愛ペットエンジェルリング埼玉 和光市", "name": "愛ペットエンジェルリング埼玉"}, "S6dbcac": {"query": "訪問ペット火葬 メモリアルWAKO 和光市", "name": "訪問ペット火葬 メモリアルWAKO"}, "Scd87c1": {"query": "ペットセレモニーなんさいがーでん 川口市", "name": "ペットセレモニーなんさいがーでん"}, "S66beae": {"query": "ペットセレモニー美空 川口市", "name": "ペットセレモニー美空"}, "S166aad": {"query": "川口ペット火葬ひかり 川口市", "name": "川口ペット火葬ひかり"}, "Sf5bb9b": {"query": "ペットセレモニーリード(曹洞宗 広正寺) 比企郡嵐山町", "name": "ペットセレモニーリード(曹洞宗 広正寺)"}, "Sb2450b": {"query": "らぶりーペットパーク熊谷 熊谷市", "name": "らぶりーペットパーク熊谷"}, "Sba17be": {"query": "ペットメモリアル トワ 熊谷市", "name": "ペットメモリアル トワ"}, "S2525e3": {"query": "悠愛メモリアル 草加市", "name": "悠愛メモリアル"}, "S0ab20a": {"query": "守谷ペット霊園 つくばみらい市", "name": "守谷ペット霊園"}, "S1ec0ba": {"query": "ペットセレモニーモアナ 古河市", "name": "ペットセレモニーモアナ"}, "S95d0f0": {"query": "ワンライフ絆 古河市", "name": "ワンライフ絆"}, "S3179d0": {"query": "ワールドペット霊園 南河内郡河南町", "name": "ワールドペット霊園"}, "Sa4ba53": {"query": "堺動物霊園 堺市", "name": "堺動物霊園"}, "Sc5525a": {"query": "ペットセレモニー ラヴリス 大阪市中央区", "name": "ペットセレモニー ラヴリス"}, "Sf6b48d": {"query": "太子パーク動物霊園 富田林市", "name": "太子パーク動物霊園"}, "S91ce9a": {"query": "浄土宗 浄土院 枚方市", "name": "浄土宗 浄土院"}, "Sdeb88b": {"query": "メモリアル想 高槻市", "name": "メモリアル想"}, "S4ba613": {"query": "僧侶がおこなうペットの訪問火葬屋 神戸市兵庫区", "name": "僧侶がおこなうペットの訪問火葬屋"}, "Sbf2397": {"query": "住吉どうぶつ霊園 天使の園 神戸市東灘区", "name": "住吉どうぶつ霊園 天使の園"}, "S086402": {"query": "エスケイペット葬儀社 亀岡市", "name": "エスケイペット葬儀社"}, "Sff6ad1": {"query": "ジャパンアニマルセレモニー 京都市北区", "name": "ジャパンアニマルセレモニー"}, "Sa91572": {"query": "アン京都 京都市右京区", "name": "アン京都"}, "S235bde": {"query": "うだ・ペットセレモニー 宇陀市", "name": "うだ・ペットセレモニー"}, "S709052": {"query": "星の方舟（ほしのはこぶね） 桜井市", "name": "星の方舟（ほしのはこぶね）"}, "S756e5c": {"query": "しんあいペットメモアール 大津市", "name": "しんあいペットメモアール"}, "Sbdae50": {"query": "比叡山ペットメモリアルパーク 大津市", "name": "比叡山ペットメモリアルパーク"}, "Sc0a54f": {"query": "おむすびペットセレモニー 名古屋市中村区", "name": "おむすびペットセレモニー"}, "S57bb52": {"query": "名古屋ペットモーティシャン 名古屋市瑞穂区", "name": "名古屋ペットモーティシャン"}, "Scd13d6": {"query": "ペット訪問火葬 思恋 名古屋市西区", "name": "ペット訪問火葬 思恋"}, "Sda8df6": {"query": "メモリアルホール尾張旭の里 尾張旭市", "name": "メモリアルホール尾張旭の里"}, "S4bac65": {"query": "円福寺動物霊園 岡崎市", "name": "円福寺動物霊園"}, "Sd695c4": {"query": "ペット葬儀しんしろ 新城市", "name": "ペット葬儀しんしろ"}, "S9136f2": {"query": "ペットの訪問火葬「シンシア」 春日井市", "name": "ペットの訪問火葬「シンシア」"}, "S0c8a7c": {"query": "ペットの旅立ち 碧南店 碧南市", "name": "ペットの旅立ち 碧南店"}, "S89c6d8": {"query": "ペットメモリアルサービス エーワン 豊橋市", "name": "ペットメモリアルサービス エーワン"}, "Sf45ce2": {"query": "one d R.I.P. （ワンドリップ） 長久手市", "name": "one d R.I.P. （ワンドリップ）"}, "S0d4f89": {"query": "ペット葬儀 永遠（とわ） 田川市", "name": "ペット葬儀 永遠（とわ）"}, "Sf74c92": {"query": "ペットエンゼル社 福岡市早良区", "name": "ペットエンゼル社"}, "S52503b": {"query": "ペットメモリアル 優花の森 築上郡上毛町", "name": "ペットメモリアル 優花の森"}, "S6fd14b": {"query": "ペット霊園虹の国 佐賀市", "name": "ペット霊園虹の国"}, "S6e8535": {"query": "龍泉寺 唐津市", "name": "龍泉寺"}, "S5efb8e": {"query": "さかうえペット霊園 板橋区", "name": "さかうえペット霊園"}, "S3c7c5b": {"query": "高尾霊園犬猫墓地 八王子市", "name": "高尾霊園犬猫墓地"}, "S20c5fa": {"query": "アーバンペット葬儀社 江戸川区", "name": "アーバンペット葬儀社"}, "Scfbd06": {"query": "訪問火葬専門 ペットの小さな家 新宿区", "name": "訪問火葬専門 ペットの小さな家"}, "S34fdcf": {"query": "東京動物霊園 北区", "name": "東京動物霊園"}, "S454ab2": {"query": "ペットPaPa 練馬区", "name": "ペットPaPa"}, "S4f3e7e": {"query": "VIPペットサービス 足立区", "name": "VIPペットサービス"}, "S778a9d": {"query": "アメリカンペットメモリアル 西東京市", "name": "アメリカンペットメモリアル"}, "S62e155": {"query": "エンジェルロード 福生市", "name": "エンジェルロード"}, "Sda23d9": {"query": "優心セレモニー 港区", "name": "優心セレモニー"}, "S8db209": {"query": "訪問ペット火葬オーナーズアイ 渋谷区", "name": "訪問ペット火葬オーナーズアイ"}, "Sdad407": {"query": "杉並区ベストペット&ペット霊堂 中野区", "name": "杉並区ベストペット&ペット霊堂"}, "S2df4ff": {"query": "ペット花葬儀 足立区", "name": "ペット花葬儀"}, "S3f48ae": {"query": "トワペット あきる野市", "name": "トワペット"}, "S0ec3b8": {"query": "天国への扉 ペットメモリアル東京板橋 板橋区", "name": "天国への扉 ペットメモリアル東京板橋"}, "S965363": {"query": "ペットセレモニーあえか 江戸川区", "name": "ペットセレモニーあえか"}, "S6a58bf": {"query": "ステラ☆ミラ川崎 川崎市川崎区", "name": "ステラ☆ミラ川崎"}, "Sed0b98": {"query": "ペットセレモニーファミリア 相模原市中央区", "name": "ペットセレモニーファミリア"}, "S905649": {"query": "アニマルズ・セレモニー 相模原 相模原市中央区", "name": "アニマルズ・セレモニー 相模原"}, "S863e81": {"query": "ペット火葬プリエール 川口市", "name": "ペット火葬プリエール"}, "Sff5d16": {"query": "埼玉動物靈園 上尾市", "name": "埼玉動物靈園"}, "S6e165a": {"query": "ペット霊園メモリー 那須塩原市", "name": "ペット霊園メモリー"}, "S2f9634": {"query": "トゥハート・ペットセレモニー 松戸 松戸市", "name": "トゥハート・ペットセレモニー 松戸"}, "Sf1306e": {"query": "トゥハート・ペットセレモニー 常総 常総市", "name": "トゥハート・ペットセレモニー 常総"}, "S4496f4": {"query": "トゥハート・ペットセレモニー 三郷 三郷市", "name": "トゥハート・ペットセレモニー 三郷"}, "S075055": {"query": "水戸ペットセレモニー 水戸市", "name": "水戸ペットセレモニー"}, "S71bb62": {"query": "大阪ペット火葬メモリアル 大阪市西区", "name": "大阪ペット火葬メモリアル"}, "Sdfeaeb": {"query": "宝塚動物霊園 宝塚市", "name": "宝塚動物霊園"}, "S9f2ab8": {"query": "日本ペットセレモ 横浜市金沢区", "name": "日本ペットセレモ"}, "Saa690e": {"query": "川崎橘ペット霊園 川崎市高津区", "name": "川崎橘ペット霊園"}, "S1b2057": {"query": "ペット葬クオリア 藤沢市", "name": "ペット葬クオリア"}, "Sd71759": {"query": "緑のペット霊園 あすか 大和市", "name": "緑のペット霊園 あすか"}, "S532a81": {"query": "秦野ペットセレモニー 秦野市", "name": "秦野ペットセレモニー"}, "Sbb4803": {"query": "アニマルメモリー横須賀 横須賀市", "name": "アニマルメモリー横須賀"}, "S06a1a0": {"query": "アニマルメモリー小田原 小田原市", "name": "アニマルメモリー小田原"}, "S7f5941": {"query": "アニマルメモリー茅ヶ崎 茅ヶ崎市", "name": "アニマルメモリー茅ヶ崎"}, "S89f28b": {"query": "白峯寺動物愛護の会 茅ヶ崎市", "name": "白峯寺動物愛護の会"}, "Sdf5a1f": {"query": "さがみはらペット霊園 相模原市緑区", "name": "さがみはらペット霊園"}, "S862480": {"query": "湘南動物霊堂 鎌倉市", "name": "湘南動物霊堂"}, "S7ca8d9": {"query": "訪問ペットセレモニー そらみどり 平塚市", "name": "訪問ペットセレモニー そらみどり"}, "S025b6e": {"query": "ペット火葬ピースフルページ神奈川 横須賀市", "name": "ペット火葬ピースフルページ神奈川"}, "Sb44d1b": {"query": "ペットメモリアルウィズ 横浜市瀬谷区", "name": "ペットメモリアルウィズ"}, "Scf1c75": {"query": "田園都市ペットメモリアル 横浜本店 横浜市都筑区", "name": "田園都市ペットメモリアル 横浜本店"}, "S9c2fa2": {"query": "沼津ペットメモリアル 沼津市", "name": "沼津ペットメモリアル"}, "Sdf2b7f": {"query": "碧雲ペット霊苑 富士市", "name": "碧雲ペット霊苑"}, "S21d8c0": {"query": "アルファ・ペット・メモリアル 笛吹市", "name": "アルファ・ペット・メモリアル"}, "S0ff308": {"query": "甲斐ペット聖苑（エアロシティー） 甲斐市", "name": "甲斐ペット聖苑（エアロシティー）"}, "S9374bd": {"query": "天国への扉ペットメモリアル静岡富士宮 富士宮市", "name": "天国への扉ペットメモリアル静岡富士宮"}, "Sf6fd29": {"query": "田園都市ペットメモリアル 川崎支店 川崎市中原区", "name": "田園都市ペットメモリアル 川崎支店"}, "S59ce85": {"query": "ペットの旅立ち 茅ヶ崎店 茅ヶ崎市", "name": "ペットの旅立ち 茅ヶ崎店"}, "Sda04b3": {"query": "ペットの旅立ち 横須賀店 横須賀市", "name": "ペットの旅立ち 横須賀店"}, "S3f8ffd": {"query": "ペットの旅立ち 大和店 大和市", "name": "ペットの旅立ち 大和店"}, "S3cac98": {"query": "ペットの旅立ち 静岡店 静岡市葵区", "name": "ペットの旅立ち 静岡店"}, "Sfc95b0": {"query": "天国への扉 ペットメモリアル釧路・道東 釧路市", "name": "天国への扉 ペットメモリアル釧路・道東"}, "S1b64ff": {"query": "天国への扉 千葉東金店 東金市", "name": "天国への扉 千葉東金店"}, "Se1fb66": {"query": "天国への扉 ペットメモリアル群馬 高崎市", "name": "天国への扉 ペットメモリアル群馬"}, "S491d5e": {"query": "天国への扉 ペットメモリアル新潟長岡 長岡市", "name": "天国への扉 ペットメモリアル新潟長岡"}, "Saaffd2": {"query": "天国への扉 長野 長野市", "name": "天国への扉 長野"}, "Se3ad13": {"query": "天国への扉 ペットメモリアル岐阜 富加町", "name": "天国への扉 ペットメモリアル岐阜"}, "Se6fa20": {"query": "天国への扉 ペットメモリアル和歌山 岩出市", "name": "天国への扉 ペットメモリアル和歌山"}, "Sd1c052": {"query": "天国への扉 ペットメモリアル鳥取 鳥取市", "name": "天国への扉 ペットメモリアル鳥取"}, "S1bebb4": {"query": "天国への扉 ペットメモリアル岡山 倉敷市", "name": "天国への扉 ペットメモリアル岡山"}, "S647289": {"query": "天国への扉 ペットメモリアル熊本 菊池市", "name": "天国への扉 ペットメモリアル熊本"}, "Sc2d92d": {"query": "天国への扉 ペットメモリアル宮崎 宮崎市", "name": "天国への扉 ペットメモリアル宮崎"}, "Sec1339": {"query": "天国への扉 ペットメモリアル鹿児島 鹿児島市", "name": "天国への扉 ペットメモリアル鹿児島"}, "S1e3a0d": {"query": "みちのく動物霊園 仙台市泉区", "name": "みちのく動物霊園"}, "Se0bdf6": {"query": "新川ペットメモリーガーデン 仙台市青葉区", "name": "にっかわペットメモリーガーデン"}, "S806e92": {"query": "ふくふくやま 仙台市青葉区", "name": "ふくふくやま"}, "S6f81f1": {"query": "訪問ペット火葬 なないろの空 仙台 仙台市若林区", "name": "訪問ペット火葬 なないろの空 仙台"}, "S91ac57": {"query": "華足寺ペット霊園 登米市", "name": "華足寺ペット霊園"}, "Se085b1": {"query": "訪問ペット火葬 とわに（towani）仙台店 仙台市若林区", "name": "towani"}, "S8edf86": {"query": "オンリーワン ペットメモリアルパーク 廿日市市", "name": "オンリーワン ペットメモリアルパーク"}, "Sbb55d4": {"query": "小田ペット葬祭 牛田斎場 広島市東区", "name": "小田ペット葬祭 牛田斎場"}, "Sadcbad": {"query": "尾道動物霊園 尾道市", "name": "尾道動物霊園"}, "Sc7467a": {"query": "山陽動物霊園 福山市", "name": "山陽動物霊園 加茂斎場"}, "Sb17c8a": {"query": "福山マイペット霊園 福山市", "name": "福山マイペット霊園"}, "S88e9b3": {"query": "あいみんペットメモリアル 三原市", "name": "あいみんペットメモリアル"}, "S58fbfc": {"query": "蔵王やすらぎ動物霊苑（福山ペットセレモ） 福山市", "name": "蔵王やすらぎ動物霊苑"}, "Sc7408f": {"query": "福山慈恵苑 福山市", "name": "福山慈恵苑"}, "Sb73869": {"query": "ペット葬祭・天空苑 東広島市", "name": "天空苑"}, "S876a03": {"query": "京都どうぶつ霊園 とわ 亀岡市", "name": "動物霊園とわ"}, "Sdb9c5a": {"query": "ペットメモリアルオアシス（笠取オアシスペット霊園） 宇治市", "name": "ペットメモリアルオアシス"}, "S2c5efc": {"query": "ペットセレモニー舞鶴 舞鶴市", "name": "ペットセレモニー舞鶴"}, "S33f765": {"query": "あやべ動物霊園（隆興寺） 綾部市", "name": "あやべ動物霊園"}, "Sdf7fd2": {"query": "出張ペット火葬 絆（きずな）姫路 姫路市", "name": "ペット火葬 絆 姫路"}, "S4f79d0": {"query": "ペットの訪問葬祭さくら 姫路市", "name": "ペットの訪問葬祭さくら"}, "Se5edc3": {"query": "ペット葬祭ひかり 尼崎市", "name": "ペット葬祭ひかり"}, "S5f86bc": {"query": "ペットエンゼルセレモニー神戸 神戸市垂水区", "name": "ペットエンゼルセレモニー神戸"}, "S33bbe4": {"query": "金木犀ペットメモリアル姫路 姫路市", "name": "金木犀ペットメモリアル姫路"}, "S9998b0": {"query": "鈴蘭台ペットメモリアルパーク 神戸市北区", "name": "鈴蘭台ペットメモリアルパーク"}, "Sda07f9": {"query": "宝塚長尾山ペット霊園 宝塚市", "name": "長尾山ペット霊園"}, "Se41606": {"query": "加西動物霊園 加西市", "name": "加西動物霊園"}, "S995aaf": {"query": "にじの橋舎 神戸住吉ペット霊園 神戸市東灘区", "name": "にじの橋舎 神戸住吉ペット霊園"}, "S959b61": {"query": "あいみんペットメモリアル姫路 姫路市", "name": "あいみんペットメモリアル姫路"}, "Sa0e5e9": {"query": "ペット霊園天使の森 ペット葬祭事業部 小松島市", "name": "ペット霊園天使の森 ペット葬祭事業部"}, "S7d5cd7": {"query": "ペットメモリアル心 善通寺本社 善通寺市", "name": "ペットメモリアル心 善通寺本社"}, "S156773": {"query": "ペットメモリアル心 高松営業所 高松市", "name": "ペットメモリアル心 高松営業所"}, "Seb9689": {"query": "香川ペット供養苑 高松本店 高松市", "name": "香川ペット供養苑 高松本店"}, "S113ec3": {"query": "訪問ペット火葬 ひだまりの道 高松市", "name": "訪問ペット火葬 ひだまりの道"}, "Sde2485": {"query": "犬の七宝荘 ペット霊園 観音寺市", "name": "犬の七宝荘 ペット霊園"}, "S25c721": {"query": "松山ペットセレモニー（松山ペット斎場アクア） 松山市", "name": "松山ペットセレモニー（松山ペット斎場アクア）"}, "S44855a": {"query": "ペットメモリアル関インターパーク 関市", "name": "ペットメモリアル関インターパーク"}, "Sfcb931": {"query": "ペット火葬アサガオ岐阜 岐阜市", "name": "ペット火葬アサガオ岐阜"}, "S42be43": {"query": "ペットの旅立ち 八戸店 八戸市", "name": "ペットの旅立ち 八戸店"}, "S090c53": {"query": "南部動物愛護霊園 上北郡六戸町", "name": "南部動物愛護霊園"}, "S4307f6": {"query": "ペットメモリアルHACHI 八戸市", "name": "ペットメモリアルHACHI"}, "S005cd8": {"query": "帰趣の杜 松阪ペット霊園 松阪市", "name": "帰趣の杜 松阪ペット霊園"}, "S6b801c": {"query": "鈴鹿ペットメモリアル 四日市市", "name": "鈴鹿ペットメモリアル"}, "S66259b": {"query": "ペットセレモニーおおくら 度会郡度会町", "name": "ペットセレモニーおおくら"}, "Sfc97b7": {"query": "ペットセレモニーベル 松阪市", "name": "ペットセレモニーベル"}, "Sadfe08": {"query": "アサヒ動物霊園 松山市", "name": "アサヒ動物霊園"}, "Sc80a79": {"query": "千葉ペット霊園 市原市", "name": "千葉ペット霊園"}, "S7f5ce0": {"query": "ペット霊園ヒルサイド倶楽部 佐倉市", "name": "ペット霊園ヒルサイド倶楽部"}, "S891cd3": {"query": "ペット霊園絆（きずな） さいたま市", "name": "ペット霊園絆（きずな）"}, "Sa74258": {"query": "さいたまペットセレモニー さいたま市中央区", "name": "さいたまペットセレモニー"}, "Se69d5f": {"query": "ペットセレモニー鈴花（りんか） さいたま市岩槻区", "name": "ペットセレモニー鈴花（りんか）"}, "Sde8bc8": {"query": "埼玉ペット火葬の優眠 戸田市", "name": "埼玉ペット火葬の優眠"}, "S573f68": {"query": "プレシャスコーポレーション 守口市", "name": "プレシャスコーポレーション"}, "Sf58f07": {"query": "ペット眠りの森 箕面市", "name": "ペット眠りの森"}, "S2aff36": {"query": "ペットメモリアル ワンキャットエンジェル 堺市中区", "name": "ペットメモリアル ワンキャットエンジェル"}, "S9183d6": {"query": "大阪ペット火葬シリウス 大阪市福島区", "name": "大阪ペット火葬シリウス"}, "S3ab98b": {"query": "五月山ペット霊園 池田市", "name": "五月山ペット霊園"}, "Sc898da": {"query": "アニマル葬儀社 大阪狭山市", "name": "アニマル葬儀社"}, "S5e6686": {"query": "ペットダイアリー 寝屋川市", "name": "ペットダイアリー"}, "Sace813": {"query": "さくらペットセレモニー 大阪市北区", "name": "さくらペットセレモニー"}, "S984726": {"query": "大阪ペットメモリアル和 天王寺店 大阪市天王寺区", "name": "大阪ペットメモリアル和 天王寺店"}, "Sbac24f": {"query": "大阪ペットメモリアル和 岸和田店 岸和田市", "name": "大阪ペットメモリアル和 岸和田店"}, "Sc105f9": {"query": "天国への扉 ペットメモリアル大阪中央・京都 寝屋川市", "name": "天国への扉 ペットメモリアル大阪中央・京都"}, "S1ecc0a": {"query": "ほたるの里動物霊園（堺） 堺市北区", "name": "ほたるの里動物霊園（堺）"}, "Sc66561": {"query": "アニマルレストガーデン 大阪 河内長野市", "name": "アニマルレストガーデン 大阪"}, "Se8e9d3": {"query": "ペットのお寺 千寿院 東大阪分院 東大阪市", "name": "ペットのお寺 千寿院 東大阪分院"}, "S95a663": {"query": "妙力寺動物霊園 ペット安らぎの郷 高槻市", "name": "妙力寺動物霊園 ペット安らぎの郷"}, "Se54901": {"query": "高栄寺 慈愛院 大阪市城東区", "name": "高栄寺 慈愛院"}, "Sde025a": {"query": "愛ペットエンジェルリング大阪 大阪市西区", "name": "愛ペットエンジェルリング大阪"}, "S10e476": {"query": "ペットの旅立ち 東大阪店 東大阪市", "name": "ペットの旅立ち 東大阪店"}, "Sdb10cc": {"query": "愛愛送社 大阪支店 大阪市西区", "name": "愛愛送社 大阪支店"}, "S12ff30": {"query": "愛愛送社 摂津支店 摂津市", "name": "愛愛送社 摂津支店"}, "Sb2faa2": {"query": "名古屋天愛ペットセレモニー 名古屋市西区", "name": "名古屋天愛ペットセレモニー"}, "S618ebc": {"query": "名古屋ペットセレモニー 名古屋市瑞穂区", "name": "名古屋ペットセレモニー"}, "S2f12b6": {"query": "愛知ペット葬儀社 東海市", "name": "愛知ペット葬儀社"}, "S49f786": {"query": "メルシーラヴィ 豊川市", "name": "メルシーラヴィ"}, "S4335f4": {"query": "ペット葬のへいあん一宮 一宮市", "name": "ペット葬のへいあん一宮"}, "Sa6f5a4": {"query": "太田典礼 ペット葬祭部 田原市", "name": "太田典礼 ペット葬祭部"}, "S18dc31": {"query": "観音寺ペット霊園 一宮市", "name": "観音寺ペット霊園"}, "Sbd19ad": {"query": "ペット葬のアモリエ 名古屋市守山区", "name": "ペット葬のアモリエ"}, "S8eb57d": {"query": "ペットメモリアル蟹江 海部郡蟹江町", "name": "ペットメモリアル蟹江"}, "Sacd468": {"query": "ペット火葬SAKURA 小牧本社 小牧市", "name": "ペット火葬SAKURA 小牧本社"}, "S51daea": {"query": "ペット火葬SAKURA 春日井 春日井市", "name": "ペット火葬SAKURA 春日井"}, "S25e4e0": {"query": "ペット火葬SAKURA 名古屋千種 名古屋市千種区", "name": "ペット火葬SAKURA 名古屋千種"}, "S9816bb": {"query": "ペット葬祭霊園 宝泉寺（日進） 日進市", "name": "ペット葬祭霊園 宝泉寺（日進）"}, "Se30eb7": {"query": "立信寺ペット霊園 豊川市", "name": "立信寺ペット霊園"}, "S26fc65": {"query": "向陽寺ペット霊園 豊田市", "name": "向陽寺ペット霊園"}, "Sb7908a": {"query": "動愛園 福岡霊園 糸島市", "name": "動愛園 福岡霊園"}, "S171008": {"query": "動愛園 博多斎場 糟屋郡志免町", "name": "動愛園 博多斎場"}, "S45a7a9": {"query": "西日本動物霊園・動愛園 行橋霊園総本山 京都郡みやこ町", "name": "西日本動物霊園・動愛園 行橋霊園総本山"}, "S171073": {"query": "西日本動物霊園・動愛園 八幡瀬板の森 北九州市八幡西区", "name": "西日本動物霊園・動愛園 八幡瀬板の森"}, "S93651e": {"query": "西日本動物霊園・動愛園 小倉南会館 北九州市小倉南区", "name": "西日本動物霊園・動愛園 小倉南会館"}, "S2bc099": {"query": "夢の郷動物霊園（慈恩院） 大牟田市", "name": "夢の郷動物霊園（慈恩院）"}, "Sc42288": {"query": "愛情ペットセレモニー 福岡市東区", "name": "愛情ペットセレモニー"}, "Sa1d72a": {"query": "久留米ペット霊園 秋光の園 久留米市", "name": "久留米ペット霊園 秋光の園"}, "S00a607": {"query": "北九州ペット火葬センター（こころ工房・慈明院） 北九州市門司区", "name": "北九州ペット火葬センター（こころ工房・慈明院）"}, "S69c367": {"query": "北九州西部ペット火葬センター（こころ工房・善覚寺） 直方市", "name": "北九州西部ペット火葬センター（こころ工房・善覚寺）"}, "S583e38": {"query": "春日ペット火葬受付センター（こころ工房） 春日市", "name": "春日ペット火葬受付センター（こころ工房）"}, "Sda40b9": {"query": "筑後ペット火葬センター（永興寺ペット霊園） みやま市", "name": "筑後ペット火葬センター（永興寺ペット霊園）"}, "S45ba12": {"query": "さわらメモリアルパーク 福岡市早良区", "name": "さわらメモリアルパーク"}, "S331e2b": {"query": "ペットの旅立ち 福岡博多店 福岡市博多区", "name": "ペットの旅立ち 福岡博多店"}, "Sb008d6": {"query": "久留米ペット火葬 ハリーズ（Harry's） 久留米市", "name": "久留米ペット火葬 ハリーズ（Harry's）"}, "S56043e": {"query": "ペット霊園絆【きずな】東浦和店 さいたま市緑区", "name": "ペット霊園絆【きずな】東浦和店"}, "S673e0b": {"query": "津田沼たんぽぽ墓苑 習志野市", "name": "津田沼たんぽぽ墓苑"}, "S870697": {"query": "ペットの旅立ち 前橋店 前橋市", "name": "ペットの旅立ち 前橋店"}, "Sfe7703": {"query": "ペットの旅立ち 埼玉店 さいたま市岩槻区", "name": "ペットの旅立ち 埼玉店"}, "Sbd5d7a": {"query": "ペットの旅立ち 流山店 流山市", "name": "ペットの旅立ち 流山店"}, "Sc1c522": {"query": "ペットセレモニー 虹のそら 千葉市中央区", "name": "ペットセレモニー 虹のそら"}, "Sac2bfc": {"query": "上総動物霊園 君津市", "name": "上総動物霊園"}, "S3a26a0": {"query": "つむぎペットセレモニー 木更津市", "name": "つむぎペットセレモニー"}, "S0e86c7": {"query": "ペット霊園 星空の里 市原市", "name": "ペット霊園 星空の里"}, "Se3a855": {"query": "ペットやすらぎの郷 八千代市", "name": "ペットやすらぎの郷"}, "Sfc4df7": {"query": "地蔵院 テンプルペット 八千代市", "name": "地蔵院 テンプルペット"}, "Sabae02": {"query": "潮音寺ペット霊園 富里市", "name": "潮音寺ペット霊園"}, "S3bd009": {"query": "ペット霊園絆【きずな】西浦和店 さいたま市南区", "name": "ペット霊園絆【きずな】西浦和店"}, "S854823": {"query": "ムトウペットサービスリード 比企郡滑川町", "name": "ムトウペットサービスリード"}, "Sa529e8": {"query": "アイペットメモリアルサービス 柏市", "name": "アイペットメモリアルサービス"}, "Sd6b2e4": {"query": "ペット火葬ライフ 埼玉支店 川口市", "name": "ペット火葬ライフ 埼玉支店"}, "Sd2c706": {"query": "ペット火葬ライフ 千葉支店 千葉市中央区", "name": "ペット火葬ライフ 千葉支店"}, "Scb42cd": {"query": "つむぎ舎 さいたま市緑区", "name": "つむぎ舎"}, "Sb000c0": {"query": "大乗山 正念寺 ペット供養・火葬 松山市", "name": "大乗山 正念寺 ペット供養・火葬"}, "S648f91": {"query": "観音台ペット霊園 伊予市", "name": "観音台ペット霊園"}, "S371e0a": {"query": "ペットの旅立ち 愛媛店 松山市", "name": "ペットの旅立ち 愛媛店"}, "S2f560e": {"query": "正蓮寺ペットメモリアル虹の橋 高知市", "name": "正蓮寺ペットメモリアル虹の橋"}, "S58681c": {"query": "愛ペット葬祭 安芸郡東洋町", "name": "愛ペット葬祭"}, "S302bd1": {"query": "中村石材工業 ペット霊園 香美市", "name": "中村石材工業 ペット霊園"}, "S2bbab7": {"query": "ペットセレモニー四万十 四万十市", "name": "ペットセレモニー四万十"}, "S1d1e78": {"query": "ペットセレモニー妙顕寺 小城市", "name": "ペットセレモニー妙顕寺"}, "Sd4d4ab": {"query": "あんしんペットメモリー 佐賀市", "name": "あんしんペットメモリー"}, "Sab1315": {"query": "ペット霊園轟の里 宇土霊園 宇土市", "name": "ペット霊園轟の里 宇土霊園"}, "Sfefd1f": {"query": "ペット霊園轟の里 八代霊園 八代市", "name": "ペット霊園轟の里 八代霊園"}, "Sc4dbc4": {"query": "ペット霊園エンゼル 天草市", "name": "ペット霊園エンゼル"}, "S6bf59f": {"query": "ペット霊園菊池 やすらぎの丘 菊池市", "name": "ペット霊園菊池 やすらぎの丘"}, "Sc8d09d": {"query": "宇城ペット霊園光 宇城市", "name": "宇城ペット霊園光"}, "Sc9d0ac": {"query": "愛ペット火葬埋葬天送苑 熊本市北区", "name": "愛ペット火葬埋葬天送苑"}, "S72f557": {"query": "熊本ペットの訪問火葬 メモリーズ 宇城市", "name": "熊本ペットの訪問火葬 メモリーズ"}, "Sd805fe": {"query": "宮崎市ペット霊園 かのうペットメモリアル 宮崎市", "name": "宮崎市ペット霊園 かのうペットメモリアル"}, "S5b14f8": {"query": "ペットセレモニー 空のとびら 宮崎市", "name": "ペットセレモニー 空のとびら"}, "Se0d394": {"query": "ペット葬祭綾 東諸県郡綾町", "name": "ペット葬祭綾"}, "S35382c": {"query": "アニマルズ・セレモニー 町田 町田市", "name": "アニマルズ・セレモニー 町田"}, "S93f18a": {"query": "ペットの旅立ち 函館店 北斗市", "name": "ペットの旅立ち 函館店"}, "S6a140b": {"query": "札幌御嶽神社附属ペット霊園 やすらぎの丘 札幌市西区", "name": "札幌御嶽神社附属ペット霊園 やすらぎの丘"}, "Sf86489": {"query": "ペットメモリアルパーク ベルコット霊園 苫小牧市", "name": "ペットメモリアルパーク ベルコット霊園"}, "S5ab656": {"query": "ペット市民火葬協会 札幌市南区", "name": "ペット市民火葬協会"}, "S83bad9": {"query": "道しるべペットセレモニー札幌 北広島市", "name": "道しるべペットセレモニー札幌"}, "S2f5252": {"query": "日本愛玩動物葬祭協会 札幌市北区", "name": "日本愛玩動物葬祭協会"}, "S5e8295": {"query": "ペット供養苑とかち 河西郡芽室町", "name": "ペット供養苑とかち"}, "S5de571": {"query": "札幌どうぶつ葬社 札幌市厚別区", "name": "札幌どうぶつ葬社"}, "Sf9ed2c": {"query": "メモリアルパーク虹の橋（西岡霊廟） 札幌市豊平区", "name": "メモリアルパーク虹の橋（西岡霊廟）"}, "Se83113": {"query": "さっぽろペットの里（教願寺） 札幌市北区", "name": "さっぽろペットの里（教願寺）"}, "Sfc6ad8": {"query": "ペットセレモニーにじのはし 浜松市天竜区", "name": "ペットセレモニーにじのはし"}, "Sc288e2": {"query": "LOVE for PETs（ラブフォーペッツ） 浜松市中央区", "name": "LOVE for PETs（ラブフォーペッツ）"}, "S1ff94a": {"query": "ペット葬のアスモ（アスモガーデン） 菊川市", "name": "ペット葬のアスモ（アスモガーデン）"}, "S857664": {"query": "ペットセレモニーノア 伊東市", "name": "ペットセレモニーノア"}, "Sd408ad": {"query": "あおぞらペットセレモニー静岡 静岡市駿河区", "name": "あおぞらペットセレモニー静岡"}, "Sedbdbc": {"query": "磐田どうぶつの郷 磐田市", "name": "磐田どうぶつの郷"}, "S9b24f4": {"query": "信栄寺 ペット供養 浜松市中央区", "name": "信栄寺 ペット供養"}, "Sdb89c1": {"query": "ペットエンジェル浜名湖 浜松市浜名区", "name": "ペットエンジェル浜名湖"}, "Se0cac7": {"query": "ペットメモリアル ドマーニ 牧之原市", "name": "ペットメモリアル ドマーニ"}, "Se008ba": {"query": "ペット訪問火葬 とわのきづな 札幌市南区", "name": "ペット訪問火葬 とわのきづな"}, "Se7e722": {"query": "登別ペットメモリアル 登別市", "name": "登別ペットメモリアル"}, "S4b03bf": {"query": "旭川 安心ペット火葬 旭川市", "name": "旭川 安心ペット火葬"}, "Se9e416": {"query": "オホーツクペットセレモニー 網走市", "name": "オホーツクペットセレモニー"}, "S91d960": {"query": "ペットメモリアル レミエルの丘 北見市", "name": "ペットメモリアル レミエルの丘"}, "Sb6ccaa": {"query": "アニマルサポート 札幌市豊平区", "name": "アニマルサポート"}, "S4ebd63": {"query": "北日本動物霊堂 札幌市南区", "name": "北日本動物霊堂"}, "S4db6ef": {"query": "ハートデリバリー・慧夢システム（エムシステム） 福岡市早良区", "name": "ハートデリバリー・慧夢システム（エムシステム）"}, "S5a8ef6": {"query": "山寺 龍河山 宗徳院 静岡市清水区", "name": "山寺 龍河山 宗徳院"}, "S8cc615": {"query": "D.C.キャッスル（ペット訪問火葬） 浜松市天竜区", "name": "D.C.キャッスル（ペット訪問火葬）"}, "S9cdebd": {"query": "浜松霊苑 ペット火葬・ペット墓 浜松市浜名区", "name": "浜松霊苑 ペット火葬・ペット墓"}, "S08419b": {"query": "グレイブヤード掛川 掛川市", "name": "グレイブヤード掛川"}, "S30bff8": {"query": "ペットセレモニーそら 浜松市中央区", "name": "ペットセレモニーそら"}, "S108005": {"query": "江丹別動物霊園 旭川市", "name": "江丹別動物霊園"}, "S105b7a": {"query": "ペットセレモニー優 埼玉支社 八潮市", "name": "ペットセレモニー優 埼玉支社"}, "S510bc2": {"query": "ペットセレモニー優 千葉支社 松戸市", "name": "ペットセレモニー優 千葉支社"}, "S04c2f1": {"query": "観音寺 ペット永代供養墓「One Family」 加須市", "name": "観音寺 ペット永代供養墓「One Family」"}, "S0a4c0f": {"query": "シオンペット霊園 比企郡川島町", "name": "シオンペット霊園"}, "S6e7378": {"query": "ペット訪問火葬 キラリボン 川越市", "name": "ペット訪問火葬 キラリボン"}, "Sa7c070": {"query": "ペットハース えるも 所沢市", "name": "ペットハース えるも"}, "S34b2d4": {"query": "ながとろ宝の山ペット霊園 秩父郡長瀞町", "name": "ながとろ宝の山ペット霊園"}, "Sb53b3c": {"query": "アーマルペット霊園 秩父市", "name": "アーマルペット霊園"}, "Sceca06": {"query": "見性院 ペット供養 熊谷市", "name": "見性院 ペット供養"}, "S5314b2": {"query": "かすみが浦ペット苑 阿見町", "name": "かすみが浦ペット苑"}, "S605e9e": {"query": "土浦北ペット苑（かすみが浦ペット苑） かすみがうら市", "name": "土浦北ペット苑（かすみが浦ペット苑）"}, "Sfa9232": {"query": "動物苑 牛久 牛久市", "name": "動物苑 牛久"}, "S4a92be": {"query": "ペットメルシー ひたちなか市", "name": "ペットメルシー"}, "Sd3d8b0": {"query": "ペットセレモニー忘れな草 神栖市", "name": "ペットセレモニー忘れな草"}, "Sfc0d87": {"query": "茨城つくばペットセレモニー つくば市", "name": "茨城つくばペットセレモニー"}, "S737c71": {"query": "訪問ペット火葬 空のテラス 宇都宮市", "name": "訪問ペット火葬 空のテラス"}, "Sda24bb": {"query": "ペット葬儀・火葬 しおん 宇都宮市", "name": "ペット葬儀・火葬 しおん"}, "S305af3": {"query": "アイムペットセレモニー 那須烏山市", "name": "アイムペットセレモニー"}, "Sf2cb93": {"query": "ペットセレモニーとちぎ 真岡市", "name": "ペットセレモニーとちぎ"}, "S2d16e6": {"query": "ペット火葬クローバー 栃木市", "name": "ペット火葬クローバー"}, "Sc2821f": {"query": "Mホームサポート ペットメモリアルサービス 栃木市", "name": "Mホームサポート ペットメモリアルサービス"}, "S8baef2": {"query": "ペット霊園 ナミダノサキヘ 那須烏山市", "name": "ペット霊園 ナミダノサキヘ"}, "S8c2d30": {"query": "宗源寺 ペット供養 那須塩原市", "name": "宗源寺 ペット供養"}, "Sa42512": {"query": "栃木どうぶつ訪問葬礼 那須塩原市", "name": "栃木どうぶつ訪問葬礼"}, "Sa7b073": {"query": "来迎寺付属 高崎動物霊園 高崎市", "name": "来迎寺付属 高崎動物霊園"}, "Sa0476d": {"query": "ペットセレモニー群馬 高崎市", "name": "ペットセレモニー群馬"}, "S305856": {"query": "訪問ペット葬儀 あきのそら 玉村町", "name": "訪問ペット葬儀 あきのそら"}, "S3c8153": {"query": "ペットクリメイト 館林市", "name": "ペットクリメイト"}, "S061ce5": {"query": "実相寺 ペット虹の橋 板倉町", "name": "実相寺 ペット虹の橋"}, "S81b5f4": {"query": "信州ペット訪問火葬 アプリシエイション 長野市", "name": "信州ペット訪問火葬 アプリシエイション"}, "Sea1f7a": {"query": "よろずペットサービス 御代田町", "name": "よろずペットサービス"}, "S864ca0": {"query": "コスモスペットサービス 佐久市", "name": "コスモスペットサービス"}, "Sd473ad": {"query": "信州ペット訪問火葬 ジュエル・スカイ 茅野市", "name": "信州ペット訪問火葬 ジュエル・スカイ"}, "S115ec1": {"query": "ペットメモリアルサービス（大町） 大町市", "name": "ペットメモリアルサービス（大町）"}, "S586ab7": {"query": "虹の架け橋ぷう 松本市", "name": "虹の架け橋ぷう"}, "S6a0410": {"query": "ペットエンゼル宮崎 延岡市", "name": "ペットエンゼル宮崎"}, "Sb80b66": {"query": "ペット葬儀社ハグユー 宮崎市", "name": "ペット葬儀社ハグユー"}, "Se533e2": {"query": "訪問型ペット火葬 OttOtte（オットッテ） 西彼杵郡長与町", "name": "訪問型ペット火葬 OttOtte（オットッテ）"}, "Se94369": {"query": "榊ノ森ペット霊園 長崎市", "name": "榊ノ森ペット霊園"}, "S031f02": {"query": "アニマル住吉苑 長崎市", "name": "アニマル住吉苑"}, "S247ce1": {"query": "大村ペット斎場（中央綜合警備保障） 大村市", "name": "大村ペット斎場（中央綜合警備保障）"}, "S82ace8": {"query": "伊万里ペット斎場（中央綜合警備保障） 伊万里市", "name": "伊万里ペット斎場（中央綜合警備保障）"}, "S25bca6": {"query": "西彼中央ペット霊園 西海市", "name": "西彼中央ペット霊園"}, "S56d4c0": {"query": "九十九島ねこの郷 佐世保市", "name": "九十九島ねこの郷"}, "S40afc2": {"query": "雲仙ペットメモリアル（ペットショップときた） 南島原市", "name": "雲仙ペットメモリアル（ペットショップときた）"}, "S50afb3": {"query": "会光殿ペット葬祭部 大分東店 大分市", "name": "会光殿ペット葬祭部 大分東店"}, "Sda6a91": {"query": "会光殿ペット葬祭部 豊後大野店 豊後大野市", "name": "会光殿ペット葬祭部 豊後大野店"}, "S7dc302": {"query": "大分のペット火葬 虹のかけ橋 大分市", "name": "大分のペット火葬 虹のかけ橋"}, "S0f39ee": {"query": "ペットメモリアルCoCoRo 大分市", "name": "ペットメモリアルCoCoRo"}, "S6691ad": {"query": "ペットセレモニー オンリーワン 国東市", "name": "ペットセレモニー オンリーワン"}, "S0dc719": {"query": "九州犬友社 豊後高田市", "name": "九州犬友社"}, "Sd2a8fe": {"query": "豊友ペット葬祭 豊後大野市", "name": "豊友ペット葬祭"}, "Scf063f": {"query": "ペットの旅立ち 大分中央店 大分市", "name": "ペットの旅立ち 大分中央店"}, "S069b9a": {"query": "ペットセレモニー鹿児島 鹿児島市", "name": "ペットセレモニー鹿児島"}, "S56c60a": {"query": "ペット霊園 ジョン＆メリー 指宿市", "name": "ペット霊園 ジョン＆メリー"}, "S38ff88": {"query": "ペットメモリー心音 鹿屋市", "name": "ペットメモリー心音"}, "S75c8d7": {"query": "総合ペット葬祭ウィンクルムの丘 南九州市", "name": "総合ペット葬祭ウィンクルムの丘"}, "S5cd1a6": {"query": "佛壇の古屋鋪 訪問ペット火葬事業部 日置市", "name": "佛壇の古屋鋪 訪問ペット火葬事業部"}, "S90b9d6": {"query": "霧島ペット葬祭 霧島市", "name": "霧島ペット葬祭"}, "S31a3e7": {"query": "愛ペットメモリアルホール国分 霧島市", "name": "愛ペットメモリアルホール国分"}, "S6678be": {"query": "ペット霊園天の川 姶良市", "name": "ペット霊園天の川"}, "Sc8348d": {"query": "メモリアルガーデン志布志 志布志市", "name": "メモリアルガーデン志布志"}, "Sb57fe2": {"query": "ペット葬祭サービス 南部店 南城市", "name": "ペット葬祭サービス 南部店"}, "S588777": {"query": "ペット葬祭サービス 中北部店 恩納村", "name": "ペット葬祭サービス 中北部店"}, "Sd7890a": {"query": "沖縄ペット葬儀 ピクシーワン 小禄豊見城店 豊見城市", "name": "沖縄ペット葬儀 ピクシーワン 小禄豊見城店"}, "S1942f6": {"query": "沖縄ペット葬儀 ピクシーワン 知花店 沖縄市", "name": "沖縄ペット葬儀 ピクシーワン 知花店"}, "S621c4c": {"query": "沖縄ペット火葬ほし 中部店 宜野湾市", "name": "沖縄ペット火葬ほし 中部店"}, "Saae6e5": {"query": "沖縄ペット火葬ほし 北部店 名護市", "name": "沖縄ペット火葬ほし 北部店"}, "S184978": {"query": "ペットの訪問火葬OHANA 浦添市", "name": "ペットの訪問火葬OHANA"}, "Sbbdf3e": {"query": "桜ペットセレモニー 丸亀市", "name": "桜ペットセレモニー"}, "Sdf94b9": {"query": "ペットエンジェル 東かがわ市", "name": "ペットエンジェル"}, "S45e611": {"query": "五色台ペット供養社 高松市", "name": "五色台ペット供養社"}, "S31d2f0": {"query": "ライラック愛媛 今治市", "name": "ライラック愛媛"}, "S93cd85": {"query": "ペットの葬祭・火葬 おもいでのあしおと 仲多度郡まんのう町", "name": "ペットの葬祭・火葬 おもいでのあしおと"}, "Sd94f30": {"query": "ペコたま 青森市", "name": "ペコたま"}, "S083794": {"query": "こずかた動物霊園 盛岡市", "name": "こずかた動物霊園"}, "S7f3b11": {"query": "ペットメイト秋田（長沼善苑） 潟上市", "name": "ペットメイト秋田（長沼善苑）"}, "S0fee30": {"query": "アニマルステーションあいん 秋田市", "name": "アニマルステーションあいん"}, "Sd414c3": {"query": "県南ペット斎場 こころ 美郷町", "name": "県南ペット斎場 こころ"}, "Sd375d0": {"query": "ペットセレモニー伝葬 四日市市", "name": "ペットセレモニー伝葬"}, "S6af8c7": {"query": "奈良ペットメモリアル優華 奈良市", "name": "奈良ペットメモリアル優華"}, "Se4f7f9": {"query": "ペットセレモニー 一心堂 香芝市", "name": "ペットセレモニー 一心堂"}, "S6769e7": {"query": "日本動物霊園 高田霊園 大和高田市", "name": "日本動物霊園 高田霊園"}, "S06b819": {"query": "日本動物霊園 天理霊園 天理市", "name": "日本動物霊園 天理霊園"}, "Sf79f9f": {"query": "愛ペットエンジェルリング和歌山 紀の川市", "name": "愛ペットエンジェルリング和歌山"}, "Sa7146b": {"query": "アニマルハート境港会館 境港市", "name": "アニマルハート境港会館"}, "S6969ec": {"query": "アニマルハート（出雲） 出雲市", "name": "アニマルハート（出雲）"}, "S3ac58c": {"query": "出雲ペット葬儀 萬福寺 出雲市", "name": "出雲ペット葬儀 萬福寺"}, "S17eb16": {"query": "ペットエンゼル岡山 岡山市北区", "name": "ペットエンゼル岡山"}, "S91ec26": {"query": "慈恵苑 岡山市北区", "name": "慈恵苑"}, "Sfc1c1c": {"query": "高倉動物霊園 子夢の森 赤磐市", "name": "高倉動物霊園 子夢の森"}, "S5a9201": {"query": "ペットエンゼル山口 宇部市", "name": "ペットエンゼル山口"}, "S790324": {"query": "ルナペットセレモニー 下関市", "name": "ルナペットセレモニー"}, "Se8926c": {"query": "岐阜どうぶつ霊園 岐阜市", "name": "岐阜どうぶつ霊園"}, "S3d2860": {"query": "ペットセレモニー愛の丘 岐阜市", "name": "ペットセレモニー愛の丘"}, "S14e499": {"query": "ペットセレモニーこころの杜 安八郡安八町", "name": "ペットセレモニーこころの杜"}, "S6f05dd": {"query": "ペットメモリアル飛騨 高山市", "name": "ペットメモリアル飛騨"}, "S62a476": {"query": "ペット霊園アプリエ 中津川市", "name": "ペット霊園アプリエ"}, "S8ca486": {"query": "ペット葬のメモリア 大垣市", "name": "ペット葬のメモリア"}, "Sa65b8d": {"query": "ペットの桜葬 フルール ド シエル（宣隆寺） 鈴鹿市", "name": "ペットの桜葬 フルール ド シエル（宣隆寺）"}, "S81731b": {"query": "ZENペットメモリアル 守山市", "name": "ZENペットメモリアル"}, "S19e890": {"query": "ペットメモリアル紀の川 紀の川市", "name": "ペットメモリアル紀の川"}, "S40327e": {"query": "エターナルペットサービス 和歌山市", "name": "エターナルペットサービス"}, "S27e990": {"query": "ペットの葬仙 益田市", "name": "ペットの葬仙"}, "S60ca18": {"query": "ペットセレモニーSORA 羽島市", "name": "ペットセレモニーSORA"}, "S727b48": {"query": "やすらぎの森（深大寺動物霊園分院） あきる野市", "name": "やすらぎの森（深大寺動物霊園分院）"}, "Sf7d26c": {"query": "PET594CAR（ペットゴクヨーカー） 渋谷区", "name": "PET594CAR（ペットゴクヨーカー）"}, "Se7bcf5": {"query": "アイドル・ペット・セレモニー 横浜市港南区", "name": "アイドル・ペット・セレモニー"}, "S79e579": {"query": "動物愛護会（ウエストジャパン） 京都市南区", "name": "動物愛護会（ウエストジャパン）"}, "Scbc05b": {"query": "養福寺（ペット納骨） 京都市左京区", "name": "養福寺（ペット納骨）"}, "Sd35933": {"query": "広島呉ペット葬儀 呉市", "name": "広島呉ペット葬儀"}, "S283216": {"query": "いずみペット霊園 仙台市泉区", "name": "いずみペット霊園"}, "Sac45e0": {"query": "登米ペット葬祭場 登米市", "name": "登米ペット葬祭場"}, "S23b1e7": {"query": "リトルセレモニー 多賀城店 多賀城市", "name": "リトルセレモニー 多賀城店"}, "S648508": {"query": "ペットメモリアル あんど・わん 甲斐市", "name": "ペットメモリアル あんど・わん"}, "S2e15f8": {"query": "ペットの訪問火葬 ワンライフ山梨 甲斐市", "name": "ペットの訪問火葬 ワンライフ山梨"}, "S258204": {"query": "ペットサービスIZUMI 長井市", "name": "ペットサービスIZUMI"}, "S4c99b2": {"query": "ペット斎場 鶴岡メモリアルガーデン 鶴岡市", "name": "ペット斎場 鶴岡メモリアルガーデン"}, "S02e23a": {"query": "福島訪問ペット火葬サービス 福島市", "name": "福島訪問ペット火葬サービス"}, "Sad5322": {"query": "福島ペット火葬 一縁 福島市", "name": "福島ペット火葬 一縁"}, "S31388f": {"query": "福島訪問ペット火葬 ペットメモリアル郡山 郡山市", "name": "福島訪問ペット火葬 ペットメモリアル郡山"}, "S9e178c": {"query": "ペット訪問火葬 なないろ 郡山市", "name": "ペット訪問火葬 なないろ"}, "Sfa2976": {"query": "みちのくペット霊園 郡山市", "name": "みちのくペット霊園"}, "S32936c": {"query": "メモリアル・ペットパーク 郡山市", "name": "メモリアル・ペットパーク"}, "Sf7c705": {"query": "ペット霊園 慈愛苑 会津若松市", "name": "ペット霊園 慈愛苑"}, "S4dcc23": {"query": "ペット霊園ソウルメイト（長福寺） 長岡市", "name": "ペット霊園ソウルメイト（長福寺）"}, "S5c609f": {"query": "ニイガタペット霊園 長岡市", "name": "ニイガタペット霊園"}, "S8ddaf3": {"query": "ペットスカイワールド柏崎 柏崎市", "name": "ペットスカイワールド柏崎"}, "Seeaaf5": {"query": "犬猫霊園 宝慈園 新潟市西区", "name": "犬猫霊園 宝慈園"}, "S26fbb0": {"query": "ペットメモリアルパーク 愛護院 新潟市西蒲区", "name": "ペットメモリアルパーク 愛護院"}, "Sb8b6ab": {"query": "つばさペットメモリーナ 小千谷市", "name": "つばさペットメモリーナ"}, "S057a27": {"query": "北陸ペット葬儀社 魚津営業所 魚津市", "name": "北陸ペット葬儀社 魚津営業所"}, "Sd2e126": {"query": "北陸ペット葬儀社 高岡営業所（想い出の里） 高岡市", "name": "北陸ペット葬儀社 高岡営業所（想い出の里）"}, "S759244": {"query": "エンジェルペットメモリアル 立山町", "name": "エンジェルペットメモリアル"}, "Sdee667": {"query": "新川ペット葬儀サービス 滑川市", "name": "新川ペット葬儀サービス"}, "Sb790e6": {"query": "となみのペット葬儀社 南砺市", "name": "となみのペット葬儀社"}, "S9421b5": {"query": "ピースリー 辰口本店 能美市", "name": "ピースリー 辰口本店"}, "S9baa53": {"query": "ピースリー 白山店 白山市", "name": "ピースリー 白山店"}, "S9c13da": {"query": "ペットセレモニー想 宝達志水町", "name": "ペットセレモニー想"}, "Sf4adf7": {"query": "ペットセレモニー ノアの杜 こまつ 福井市", "name": "ペットセレモニー ノアの杜 こまつ"}, "S137aa1": {"query": "ペットメモリアル・ラブ 福井市", "name": "ペットメモリアル・ラブ"}, "S90fb32": {"query": "アイラヴペットジャパン 甲斐市", "name": "アイラヴペットジャパン"}, "S7ea0a9": {"query": "富士犬友社 都留市", "name": "富士犬友社"}, "Sd34b94": {"query": "やすらぎペットセレモニー（やすらぎペット霊園） 広島市安佐北区", "name": "やすらぎペットセレモニー（やすらぎペット霊園）"}, "S3b9719": {"query": "広島ペット移動火葬セレモニー MERUMO（めるも） 広島市佐伯区", "name": "広島ペット移動火葬セレモニー MERUMO（めるも）"}, "S967556": {"query": "広島ペット葬儀社 広島市東区", "name": "広島ペット葬儀社"}, "Saec5ff": {"query": "See You（シーユー）ペット訪問火葬 呉市", "name": "See You（シーユー）ペット訪問火葬"}, "S39719f": {"query": "ペット葬祭広 呉市", "name": "ペット葬祭広"}, "Se751e4": {"query": "ペットメモリアル京都 京都市下京区", "name": "ペットメモリアル京都"}, "Sa62f89": {"query": "スターペットセレモニー 京都市山科区", "name": "スターペットセレモニー"}, "S3b95d8": {"query": "ペット葬儀本舗 京都店 京都市伏見区", "name": "ペット葬儀本舗 京都店"}, "Sc8be42": {"query": "愛ペットメモリアルパーク加茂 木津川市", "name": "愛ペットメモリアルパーク加茂"}, "S888be9": {"query": "丹後動物霊園 京丹後市", "name": "丹後動物霊園"}, "Sc6004a": {"query": "関西動物霊園（教伝寺） 京都市南区", "name": "関西動物霊園（教伝寺）"}, "Se84c63": {"query": "ウエスト・パーク・エデン 京都市左京区", "name": "ウエスト・パーク・エデン"}, "Sdaa55d": {"query": "ペット葬儀本舗 神戸店 神戸市", "name": "ペット葬儀本舗 神戸店"}, "S6d83f6": {"query": "藤之寺 オリーブツリーペットセメタリー 神戸市兵庫区", "name": "藤之寺 オリーブツリーペットセメタリー"}, "Seec16a": {"query": "ちゅらはーと ペットメモリアル阪神 尼崎市", "name": "ちゅらはーと ペットメモリアル阪神"}, "S410e31": {"query": "訪問ペット火葬 Bibi 姫路 姫路市", "name": "訪問ペット火葬 Bibi 姫路"}, "Sc036ae": {"query": "ペットセレモニー MUKU たつの市", "name": "ペットセレモニー MUKU"}, "Seca7c4": {"query": "ペットセレモニーホール（フロル横浜） 横浜市都筑区", "name": "ペットセレモニーホール（フロル横浜）"}, "S1af9c4": {"query": "マックペット葬儀 横浜市磯子区", "name": "マックペット葬儀"}, "S843adf": {"query": "田園の森ペットどうぶつ葬儀斎場 横浜市青葉区", "name": "田園の森ペットどうぶつ葬儀斎場"}, "S3503c6": {"query": "ペットのおみおくり天寿 川崎市高津区", "name": "ペットのおみおくり天寿"}, "S58534d": {"query": "よこすかペットセレモニー 横須賀市", "name": "よこすかペットセレモニー"}, "Sb4d380": {"query": "仙光院（人とペットのお寺） 三浦郡葉山町", "name": "仙光院（人とペットのお寺）"}, "S692b36": {"query": "ペット火葬専門 動栄社 鎌倉市", "name": "ペット火葬専門 動栄社"}, "S8ffb6a": {"query": "D&C ドッグアンドキャット（ペットの移動火葬） 品川区", "name": "D&C ドッグアンドキャット（ペットの移動火葬）"}, "Se3645d": {"query": "ペットセレモニー優 荒川区", "name": "ペットセレモニー優"}, "Sdaff12": {"query": "ペットメモリアル東京 足立区", "name": "ペットメモリアル東京"}, "S025b3f": {"query": "フェアウェイペットメモリアルパーク 山形市", "name": "フェアウェイペットメモリアルパーク"}, "S977a7d": {"query": "秋葉ペット霊園（竹内ペット） 新潟市秋葉区", "name": "秋葉ペット霊園（竹内ペット）"}, "S56cfac": {"query": "ペットメモリアルぽえむ 燕市", "name": "ペットメモリアルぽえむ"}, "S1a4699": {"query": "訪問ペットセレモニーEDEN 富山市", "name": "訪問ペットセレモニーEDEN"}, "Sf80721": {"query": "實性寺 ペット供養 足立区", "name": "實性寺 ペット供養"}, "S70f04d": {"query": "ペット葬儀のつなよし 足立区", "name": "ペット葬儀のつなよし"}, "S128372": {"query": "大楽寺 ペット霊園 大田区", "name": "大楽寺 ペット霊園"}, "Se7e0e0": {"query": "パシフィックエンジェル 大田区", "name": "パシフィックエンジェル"}, "Sef62c6": {"query": "ペット訪問セレモニー東京 大田区", "name": "ペット訪問セレモニー東京"}, "S9860df": {"query": "龍泉寺ペット霊園 杉並区", "name": "龍泉寺ペット霊園"}, "S177d7c": {"query": "プティセレモ 世田谷区", "name": "プティセレモ"}, "S98a5a2": {"query": "ペット訪問葬儀ドットコム 港区", "name": "ペット訪問葬儀ドットコム"}, "S5a67df": {"query": "JA東京むさし ペットエンジェル 小金井市", "name": "JA東京むさし ペットエンジェル"}, "Sd151e4": {"query": "動物セレモ 東京支店 東村山市", "name": "動物セレモ 東京支店"}, "Sb6e732": {"query": "ペットの家族葬 Mooi 西東京市", "name": "ペットの家族葬 Mooi"}, "S3db8e5": {"query": "アットホーム訪問ペット火葬 瑞穂町", "name": "アットホーム訪問ペット火葬"}};/*/EMG_REVIEWS*/

// ── 全部の分野の施設カードの口コミ（2026-11-29）──────────────────────────────
// 照合データは公開の /rv/<n>.json（名前・都道府県・市区町村・番地まで。電話番号は入れない）。自分たちのデータなので6時間だけ控える。
// 地図の点数・件数・本文は保存しない。覚えるのは場所のIDだけ（規約で保存してよい）。合わなければ何も出さない（推測しない）。
function facShard_(id) { var n = 0; id = String(id); for (var i = 0; i < id.length; i++) n += id.charCodeAt(i); return n % 32; } // tools/gmap_reviews.py の shard と同じ
var FAC_REC_MEMO_ = {};
function facRec_(id) {
  id = String(id || '');
  if (!/^[A-Za-z0-9_\-]{2,40}$/.test(id) || /^R/.test(id)) return null; // R で始まるのは老犬・老猫ホーム：確かめ済みの場所IDだけで出す（照合データも読まない）
  var n = facShard_(id);
  if (!(n in FAC_REC_MEMO_)) {
    var cache = null, txt = null;
    try { cache = CacheService.getScriptCache(); txt = cache.get('FAC_RV_' + n); } catch (e) {}
    if (!txt) {
      try {
        var res = UrlFetchApp.fetch(CONFIG.FAC_REC_BASE + n + '.json', {muteHttpExceptions:true});
        if (res.getResponseCode() === 200) { txt = res.getContentText(); try { if (cache && txt.length < 95000) cache.put('FAC_RV_' + n, txt, 21600); } catch (e) {} }
      } catch (e) { log_('口コミ：照合データを読めない ' + n + ' ' + e); }
    }
    try { FAC_REC_MEMO_[n] = txt ? JSON.parse(txt) : {}; } catch (e) { FAC_REC_MEMO_[n] = {}; }
  }
  var r = FAC_REC_MEMO_[n][id];
  return r && r.n && r.p && r.c ? r : null;
}
function facSig_(r) { return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, ['v2', r.n, r.rn || '', r.p, r.c, r.a || ''].join('|'), Utilities.Charset.UTF_8)).slice(0, 6); } // データが変わったら探し直す。v2：丁目までの地図の住所も通すようにしたので、前に合わなかった施設も探し直す（2026-11-29）
function facName_(x) { return placeNorm_(x).replace(/株式会社|有限会社|合同会社|一般社団法人|\(株\)|㈱|㈲/g, ''); }
function facAddrNorm_(x) { return rojinAddr_(String(x || '').normalize('NFKC').replace(/^日本[、,\s]*/, '').replace(/\s+/g, '|')).replace(/大字|字/g, ''); } // 空白は区切りとして残す（番地と建物の数字がつながらないように）
// 名前：地図の名前とデータの名前（または地図での名前 rn）の片方がもう片方をふくむ（短すぎる名前どうしは同じときだけ）
// 分野ごとのよくある言葉（「ペット火葬」「訪問」など）。名前の芯（core）を比べるときだけ外す（カタカナにそろえたあとの形）
var FAC_GENERIC = {
  sougi: /訪問|出張|移動|ペット|動物|火葬|葬儀|葬祭|霊園|納骨堂|セレモニー|花葬|斎場|供養|永代|お葬式|葬式/g,
  trainer: /ドッグスクール|ドッグトレーニング|ドッグトレーナー|シツケ方?教室|犬ノシツケ|シツケ|訓練所|訓練|出張|訪問/g,
  hotel: /ペットホテル|ドッグホテル|キャットホテル|ペット|ホテル/g,
  trim: /トリミングサロン|トリミング|ドッグサロン|ペットサロン|グルーミング|サロン|出張|訪問/g,
  sitter: /ペットシッター|シッター|ペット|出張|訪問/g,
  dogrun: /ドッグラン/g
};
// 書き方のゆれ（Mac のログ 2026-11-30：附／付、靈／霊、・と．の有無）
var FAC_VARIANT = {'附':'付', '靈':'霊', '舘':'館', '﨑':'崎', '嶋':'島', '澤':'沢', '邊':'辺', '邉':'辺', '髙':'高', 'ヶ':'ケ', 'ヵ':'カ'};
function facVar_(x) { return String(x).replace(/[附靈舘﨑嶋澤邊邉髙ヶヵ]/g, function(c) { return FAC_VARIANT[c]; }).replace(/[・･．.]/g, ''); }
function facKata_(x) { return String(x).replace(/[ぁ-ゖ]/g, function(c) { return String.fromCharCode(c.charCodeAt(0) + 0x60); }); }
function facNameKeys_(x, k) { // 名前の比べ方：そのまま／かっこの中・店や営業所の終わり・会社の種類・句読点を外し、ひらがなをカタカナにそろえたもの／分野のよくある言葉も外した芯
  var a = facName_(x || '').replace(/[。、．，!！?？]/g, ''), b = facVar_(String(x || '').normalize('NFKC')).replace(/[（(【\[][^）)】\]]*[）)】\]]/g, '').replace(/[|｜/].*$/, '');
  b = facKata_(facName_(b).replace(/[。、．，!！?？]/g, '').replace(/(本店|支店|営業所|店)$/, ''));
  var out = [a, b];
  if (k && FAC_GENERIC[k]) { var c = b.replace(FAC_GENERIC[k], ''); if (c.length >= 3) out.push(c); }
  return out.filter(function(v, i, l) { return v && l.indexOf(v) === i; });
}
function facLcs_(a, b) { // いちばん長い共通の文字の並び（短い名前どうしなので素直に数える）
  var best = 0;
  for (var i = 0; i < a.length; i++) for (var j = 0; j < b.length; j++) { var k = 0; while (a[i + k] && a[i + k] === b[j + k]) k++; if (k > best) best = k; }
  return best;
}
// loose：番地まで合う場所だけに使う。短い名前（3文字）のふくみ、共通の並びが4文字以上かつ短い方の6割以上でも合うとする（「ペットメモリアル デイジー」と「デイジー ペット葬儀」など）
function facNameOk_(r, disp, loose) {
  var ds = facNameKeys_(disp, r.k);
  if (!ds.length) return false;
  return [r.n, r.rn].filter(String).some(function(w) {
    return facNameKeys_(w, r.k).some(function(n) { return ds.some(function(d) {
      if (n === d) return true;
      var m = Math.min(n.length, d.length);
      if (m >= (loose ? 3 : 4) && (d.indexOf(n) >= 0 || n.indexOf(d) >= 0)) return true;
      return !!loose && m >= 4 && facLcs_(n, d) >= Math.max(4, Math.ceil(m * 0.6));
    }); }) || facTokOk_(w, disp, r.k);
  });
}
// 名前を空白・かっこ・「｜」で区切った言葉の組で比べる：こちらの言葉（分野のよくある言葉だけのものは除く）が2つ以上あり、全部が地図の名前にある
// （「北陸ペット葬儀社 魚津営業所」と「ペット火葬 魚津営業所【北陸ペット葬儀社】」）
function facToks_(x, k) {
  return facVar_(String(x || '').normalize('NFKC')).split(/[\s　（）()【】\[\]「」『』|｜/・,、]+/).map(function(t) { return facKata_(facName_(t)); })
    .filter(function(t) { return t.length >= 2 && (!k || !FAC_GENERIC[k] || t.replace(FAC_GENERIC[k], '').length >= 2); });
}
function facTokOk_(w, disp, k) {
  var a = facToks_(w, k), b = facToks_(disp, k);
  if (a.length >= 2 && a.every(function(t) { return b.indexOf(t) >= 0; })) return true;
  // 言葉の順がちがう・空白のある／ないがちがう（「やすらぎの森 ペット霊園むなかた」）：片方の言葉が2つ以上あり、全部がもう片方の名前の中にある
  var join = function(l) { return l.join(''); }, ja = join(facToks_(w, '')), jb = join(facToks_(disp, ''));
  return (a.length >= 2 && a.every(function(t) { return jb.indexOf(t) >= 0; })) || (b.length >= 2 && b.every(function(t) { return ja.indexOf(t) >= 0; }));
}
// 住所：番地まで分かるときは、地図の住所が番地までふくむこと（1327-2 に対する 1327-20・11327-2 は別の住所）。分からないときは都道府県と市区町村
function facAddrOk_(r, addr) {
  var got = facAddrNorm_(addr || '');
  if (!got) return false;
  if (r.a) {
    var want = facAddrNorm_(r.a), at = -1, from = 0;
    if (!want) return false;
    while ((at = got.indexOf(want, from)) >= 0) {
      var before = got.charAt(at - 1), after = got.slice(at + want.length, at + want.length + 2);
      if (!/\d/.test(before) && !/^\d/.test(after)) return true; // 地図の方が号まで細かい（4-23 に対する 4-23-1）のはよい。名前も合うときだけなので別の施設にはならない
      from = at + 1;
    }
    // 空白のある／ないのちがい（「字」のあとの空白など）：数字と数字のあいだの区切りだけ残して、もう一度
    var sq = function(v) { return v.replace(/\|(?!\d)|(?<!\d)\|/g, ''); };
    if (sq(want) !== want || sq(got) !== got) { var g2 = sq(got), w2 = sq(want), i2 = g2.indexOf(w2);
      while (i2 >= 0) { if (!/\d/.test(g2.charAt(i2 - 1)) && !/^\d/.test(g2.slice(i2 + w2.length))) return true; i2 = g2.indexOf(w2, i2 + 1); } }
    // 地図の住所が「◯丁目」で終わり番地がないとき（城東動物霊園：春江町４丁目、2026-11-29）は、都道府県・市区町村・丁目までが合えば 'chome'（弱い一致）。
    // facPick_ は名前も合う候補が1件だけのときだけ選ぶ
    if (/\d+丁目$/.test(String(addr).normalize('NFKC').trim())) {
      var tail = got.split('|').filter(String).pop() || '';
      if (tail && want.indexOf(tail) === 0 && /^-\d/.test(want.slice(tail.length))) return 'chome';
    }
    return false;
  }
  var city = facAddrNorm_(r.c).replace(/[(（].*$/, ''), pref = facAddrNorm_(r.p);
  return got.indexOf(pref) >= 0 && got.indexOf(city) >= 0;
}
// 検索の結果から1件に決める。番地が分からない施設は、合う候補が2件以上なら決めない（同じ名前の別の店をとらない）
function facPick_(r, places) { return facReason_(r, places).pid; }
// 照合の結果と、合わなかった理由（全件の照合 facAuditTick で数える）。ok：番地まで／ok_city：市区町村まで（番地なし）／ok_chome：地図が丁目まで
// none：検索の結果なし／name：名前の合う候補なし／addr：名前は合うが住所がちがう／multi：名前も住所も合う候補が2件以上で決められない
function facReason_(r, places) {
  places = (places || []).filter(function(x) { return x && x.id; });
  if (!places.length) return {pid:null, code:'none'};
  var nm = function(x) { return (x.displayName || {}).text; };
  var named = places.filter(function(x) { return facNameOk_(r, nm(x)); });
  var ok = named.filter(function(x) { return facAddrOk_(r, x.formattedAddress); });
  var strong = ok.filter(function(x) { return facAddrOk_(r, x.formattedAddress) === true; });
  if (r.a && strong.length) return {pid:strong[0].id, code:'ok'}; // 番地まで合う場所を先に
  if (r.a) { // 番地まで合う場所が1つだけで、名前の書き方が少しちがう（支店名・かっこ・ひらがな）ときも通す
    var ls = places.filter(function(x) { return facAddrOk_(r, x.formattedAddress) === true && facNameOk_(r, nm(x), true); });
    if (ls.length === 1) return {pid:ls[0].id, code:'ok_loose'};
  }
  if (!named.length) return {pid:null, code:'name'};
  if (!ok.length) return {pid:null, code:'addr'};
  if (ok.length > 1) { // 名前がまったく同じ候補が1つだけなら、それを選ぶ（「城東動物霊園」と「城東動物霊園 別館」など）
    var keys = facNameKeys_(r.n, r.k).concat(r.rn ? facNameKeys_(r.rn, r.k) : []);
    var exact = ok.filter(function(x) { return facNameKeys_(nm(x), r.k).slice(0, 2).some(function(k) { return keys.indexOf(k) >= 0; }); });
    if (exact.length === 1) return {pid:exact[0].id, code:r.a ? 'ok_chome' : 'ok_city'};
    // 同じ住所に同じ施設が2つ登録されている（地図の重なり）：名前がいちばん近い1つ（共通の並びの割合）がほかより近ければそれ
    if (ok.every(function(x) { return facAddrNorm_(x.formattedAddress) === facAddrNorm_(ok[0].formattedAddress); })) {
      var me = facNameKeys_(r.n, r.k)[1] || facName_(r.n), sc = ok.map(function(x) { var d = facNameKeys_(nm(x), r.k)[1] || facName_(nm(x)); return facLcs_(me, d) / Math.max(me.length, d.length); });
      var top = Math.max.apply(null, sc), at = sc.indexOf(top);
      if (sc.filter(function(v) { return v === top; }).length === 1) return {pid:ok[at].id, code:r.a ? 'ok_chome' : 'ok_city'};
      // 名前も住所も同じものが重なって登録されている（「VIP」と「ＶＩＰ」など）：同じ施設なので最初の1つ
      var nk = function(x) { return facNameKeys_(nm(x), r.k)[1] || facName_(nm(x)); };
      if (!/丁目$/.test(String(ok[0].formattedAddress || '').normalize('NFKC').trim()) && ok.every(function(x) { return nk(x) === nk(ok[0]); })) return {pid:ok[0].id, code:r.a ? 'ok_chome' : 'ok_city'};
    }
    return {pid:null, code:'multi'}; // 番地が分からない・地図が丁目まで：名前も合う候補が1件だけのときだけ
  }
  return {pid:ok[0].id, code:r.a ? 'ok_chome' : 'ok_city'};
}
function facSearch_(id, t, apiKey, props) {
  var ym = Utilities.formatDate(new Date(), TZ, 'yyyyMM'), key = 'REVIEW_SEARCH_COUNT_' + ym, used = Number(props.getProperty(key)) || 0;
  var audit = 0; try { audit = facAuditUsed_(props, ym); } catch (e) {} // 全件の照合（facAuditTick）と合わせて、無料の月5,000回を超えない（4,900で止める）
  if (used >= CONFIG.REVIEW_SEARCH_MONTHLY_LIMIT || used + audit >= 4900) { log_('口コミ：場所をさがす月の上限 ' + id); return null; }
  if (placesDayUsed_(props) >= CONFIG.PLACES_TEXT_DAY - 2) return null; // 1日の割り当て（覚えない。次の日にもう一度）
  props.setProperty(key, String(used + 1)); placesDayAdd_(props, 1);
  var res = UrlFetchApp.fetch('https://places.googleapis.com/v1/places:searchText', {method:'post', contentType:'application/json', muteHttpExceptions:true,
    headers:{'X-Goog-Api-Key':apiKey, 'X-Goog-FieldMask':'places.id,places.displayName,places.formattedAddress'},
    payload:JSON.stringify({textQuery:t.query, languageCode:'ja', regionCode:'JP', pageSize:10})});
  var found = {}; try { found = JSON.parse(res.getContentText()) || {}; } catch (e) {}
  if (res.getResponseCode() !== 200) { log_('口コミ：場所をさがせない ' + id + ' ' + res.getResponseCode()); return null; } // 一時的な失敗は覚えない
  var why = facReason_(t.fac, found.places), pid = why.pid;
  props.setProperty(t.idKey, (pid || '-') + '|' + facSig_(t.fac));
  if (!pid) log_('口コミ：名前と住所の合う場所がない（' + why.code + '） ' + id + ' 候補：' + (found.places || []).slice(0, 3).map(function(x) { return ((x.displayName || {}).text || '') + '（' + (x.formattedAddress || '') + '）'; }).join('／'));
  return pid;
}
function facPlaceId_(id, t, apiKey, props) { // 覚えている場所のID（データが変わっていれば探し直す）。'-' は前に合わなかった
  if (t.fac.g) return t.fac.g; // 全件の照合で決まり、照合データ（/rv/ の g）に入った場所のID。取り寄せたときにも名前と住所を確かめる（facDetails_）
  var au = facAuditGet_(id);
  if (au && au.sig === facSig_(t.fac)) return au.pid || null;
  var v = String(props.getProperty(t.idKey) || ''), p = v.split('|');
  if (v && p[1] === facSig_(t.fac)) return p[0] === '-' ? null : p[0];
  return facSearch_(id, t, apiKey, props);
}

// ---- 全部の施設カードの照合（Nori 2026-11-29「全部のカードで」）----
// 押されるのを待たずに、/rv/ の全施設を地図の検索（Text Search、id・名前・住所だけ＝Pro）にかけ、結果と理由を「口コミの照合」タブに書く。
// 点数・本文は取らない（費用は検索だけ）。月の検索は FAC_SEARCH_TOTAL（押したときの検索 REVIEW_SEARCH_COUNT と合わせて）まで＝無料の範囲。
// 上限に来たら止まり、次の月の1日から続きをする。全部終わったらトリガーを消す。
// 始め方：Apps Script で facAuditStart を1回実行（10分ごとに facAuditTick が動く）。結果：/exec?kind=fac_audit（件数）、&rows=1&from=0（id・結果・場所ID）
var FAC_AUDIT_SHEET = '口コミの照合';
var FAC_RULE = 'r5'; // 照合のルールを変えたら上げる：合わなかった施設（ok 以外）だけ、もう一度さがす
var FAC_AUDIT_ORDER = ['sougi', 'trainer', 'sitter', 'trim', 'hotel', 'hospital', 'dogrun']; // 力を入れる順（AGENTS.md：葬儀 → しつけ → 老犬ホーム → シッター → トリミング）
function facAuditStart() {
  ensureSheet_(SpreadsheetApp.getActive(), FAC_AUDIT_SHEET, ['施設のID', '分野', '結果', '場所のID', '照合データの署名', '日時', 'ルール']);
  ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === 'facAuditTick') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('facAuditTick').timeBased().everyMinutes(10).create();
  log_('口コミの照合：開始');
  facAuditTick();
}
function facAuditAll_() { // 全部の照合データ（32ファイル）を1回で読む
  var reqs = [], i;
  for (i = 0; i < 32; i++) reqs.push({url:CONFIG.FAC_REC_BASE + i + '.json', muteHttpExceptions:true});
  var out = {};
  UrlFetchApp.fetchAll(reqs).forEach(function(res, n) {
    if (res.getResponseCode() !== 200) throw new Error('照合データを読めない ' + n);
    var d = JSON.parse(res.getContentText()); FAC_REC_MEMO_[n] = d;
    Object.keys(d).forEach(function(id) { out[id] = d[id]; });
  });
  return out;
}
function facAuditRows_() { // {id: {code, pid, sig, row}}
  var sh = sheet_(FAC_AUDIT_SHEET), out = {};
  if (!sh || sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, 7).getValues().forEach(function(v, i) { if (v[0]) out[String(v[0])] = {code:String(v[2]), pid:String(v[3] || ''), sig:String(v[4]), rule:String(v[6] || ''), row:i + 2}; });
  return out;
}
function facAuditGet_(id) { // 押したとき：照合のタブで決まった場所のID（6時間覚える）
  var c = null; try { c = CacheService.getScriptCache(); } catch (e) {}
  var n = facShard_(id), key = 'FAC_AU_' + n, txt = c && c.get(key), m;
  if (txt === null || txt === undefined) {
    var all = {}, parts = {};
    try { all = facAuditRows_(); } catch (e) { return null; } // タブを読めないときは今までどおり（押したときに検索）
    Object.keys(all).forEach(function(k) { var s = facShard_(k); (parts[s] = parts[s] || {})[k] = [all[k].pid, all[k].sig]; });
    for (var i = 0; i < 32; i++) { var t = JSON.stringify(parts[i] || {}); if (i === n) txt = t; try { if (c && t.length < 95000) c.put('FAC_AU_' + i, t, 21600); } catch (e) {} }
  }
  try { m = JSON.parse(txt || '{}')[id]; } catch (e) { m = null; }
  return m ? {pid:m[0], sig:m[1]} : null;
}
// 月の検索の回数（照合の分）：うまく返事があった検索だけ数える（429＝混みあいで断られた検索は数えない・お金もかからない）。
// FAC_AUDIT_N_：2026-11-29 に 429 を数えてしまい上限に届いた FAC_AUDIT_COUNT_ の代わり。はじめはタブの今月の行の数から始める
function facAuditUsed_(props, ym) {
  var k = 'FAC_AUDIT_N_' + ym, v = props.getProperty(k);
  if (v === null || v === undefined) {
    var sh = sheet_(FAC_AUDIT_SHEET), n = 0;
    if (sh && sh.getLastRow() > 1) sh.getRange(2, 6, sh.getLastRow() - 1, 1).getValues().forEach(function(x) { if (x[0] && Utilities.formatDate(new Date(x[0]), TZ, 'yyyyMM') === ym) n++; });
    props.setProperty(k, String(n)); v = n;
  }
  return Number(v) || 0;
}
// 断られた理由（429の本文）：割り当ての名前（1日か1分か）を短く。ログで原因が分かるように
function facQuotaWhy_(st, body) {
  var e = {}, txt = String(st), lim = '';
  try { e = (JSON.parse(body || '{}') || {}).error || {}; } catch (x) {}
  (e.details || []).forEach(function(d) { if (d && d.metadata) lim = lim || d.metadata.quota_limit || d.metadata.quota_metric || ''; });
  txt += ' ' + (e.status || '') + ' ' + (lim || String(e.message || '').slice(0, 160));
  return {text:txt.replace(/\s+/g, ' ').trim(), day:/per ?day|PerDay|daily/i.test(lim + ' ' + (e.message || ''))};
}
function facNextPacificMidnight_() { // 日本時間の17時（夏時間は16時）。ずれても1時間なので、日本時間の17時5分にする
  var d = new Date(), jst = new Date(d.getTime() + 9 * 3600000), t = Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth(), jst.getUTCDate(), 17 - 9, 5);
  return t > d.getTime() ? t : t + 86400000;
}
// 地図の検索の1日の回数（照合と押したときの検索。送った回数を数える＝断られた分も割り当てに入るので）。日付は Google と同じ太平洋時間
function placesDayKey_() { return 'PLACES_TEXT_D_' + Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyyMMdd'); }
function placesDayUsed_(props) { return Number(props.getProperty(placesDayKey_())) || 0; }
function placesDayAdd_(props, n) { var k = placesDayKey_(); props.setProperty(k, String((Number(props.getProperty(k)) || 0) + n)); }
var FAC_AUDIT_BATCH = 5, FAC_AUDIT_GAP_MS = 3000; // 1分に100回ほどまで（地図の検索の1分の上限より十分少なく）
function facAuditTick() {
  var lock = LockService.getScriptLock(); if (!lock.tryLock(1000)) return;
  try {
    var t0 = Date.now(), props = PropertiesService.getScriptProperties(), apiKey = props.getProperty('PLACES_API_KEY');
    if (!apiKey) { log_('口コミの照合：PLACES_API_KEY がない'); return; }
    var ym = Utilities.formatDate(new Date(), TZ, 'yyyyMM'), capKey = 'FAC_AUDIT_CAP_' + ym;
    if (props.getProperty(capKey)) return; // 今月の上限に届いた：来月の1日まで何もしない（ログも増やさない）
    var pause = Number(props.getProperty('FAC_AUDIT_PAUSE_UNTIL')) || 0;
    if (Date.now() < pause) return; // 混みあい（429）のあと少し休む
    var used = function() { return facAuditUsed_(props, ym) + (Number(props.getProperty('REVIEW_SEARCH_COUNT_' + ym)) || 0); };
    var dayRoom = function() { return CONFIG.PLACES_TEXT_DAY - CONFIG.FAC_AUDIT_RESERVE - placesDayUsed_(props); };
    if (dayRoom() <= 0) return; // 今日（太平洋時間）の分は使い切った：日本時間17時すぎに続き（ログは増やさない）
    if (CONFIG.FAC_SEARCH_TOTAL - used() <= 0) { props.setProperty(capKey, '1'); log_('口コミの照合：今月の検索の上限（' + CONFIG.FAC_SEARCH_TOTAL + '）。来月の1日から続き'); return; }
    var recs = facAuditAll_(), done = facAuditRows_(), sh = sheet_(FAC_AUDIT_SHEET);
    var todo = Object.keys(recs).filter(function(id) { var d = done[id]; return !(d && d.sig === facSig_(recs[id]) && (/^ok/.test(d.code) || d.rule === FAC_RULE)); });
    todo.sort(function(a, b) { return (FAC_AUDIT_ORDER.indexOf(recs[a].k) - FAC_AUDIT_ORDER.indexOf(recs[b].k)) || (a < b ? -1 : 1); });
    if (!todo.length) {
      ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === 'facAuditTick') ScriptApp.deleteTrigger(t); });
      log_('口コミの照合：全部終わり ' + JSON.stringify(facAuditSummary_().codes)); return;
    }
    var n = 0, busy = 0, nk = 'FAC_AUDIT_N_' + ym;
    while (todo.length && Date.now() - t0 < 270000) {
      var room = CONFIG.FAC_SEARCH_TOTAL - used();
      if (room <= 0) { props.setProperty(capKey, '1'); log_('口コミの照合：今月の検索の上限（' + CONFIG.FAC_SEARCH_TOTAL + '）。来月の1日から続き。のこり ' + todo.length); break; }
      var dr = dayRoom();
      if (dr <= 0) { log_('口コミの照合：今日の分（' + (CONFIG.PLACES_TEXT_DAY - CONFIG.FAC_AUDIT_RESERVE) + '回）を使い切った。日本時間17時すぎに続き。のこり ' + todo.length); break; }
      var batch = todo.slice(0, Math.min(FAC_AUDIT_BATCH, room, dr));
      var res = UrlFetchApp.fetchAll(batch.map(function(id) { var r = recs[id];
        return {url:'https://places.googleapis.com/v1/places:searchText', method:'post', contentType:'application/json', muteHttpExceptions:true,
          headers:{'X-Goog-Api-Key':apiKey, 'X-Goog-FieldMask':'places.id,places.displayName,places.formattedAddress'},
          payload:JSON.stringify({textQuery:r.n + ' ' + (r.a || r.p + r.c), languageCode:'ja', regionCode:'JP', pageSize:10})}; }));
      placesDayAdd_(props, batch.length);
      var now = new Date(), add = [], answered = 0, limited = 0, why = null;
      batch.forEach(function(id, i) {
        var r = recs[id], code = 'err', pid = '', st = res[i].getResponseCode();
        if (st !== 200) { limited++; if (!why) why = facQuotaWhy_(st, res[i].getContentText()); if (st !== 429) log_('口コミの照合：検索の失敗 ' + id + ' ' + st); return; } // 混みあい（429）・失敗：数えない・書かない・あとでもう一度
        answered++;
        {
          var ps = (JSON.parse(res[i].getContentText()) || {}).places, x = facReason_(r, ps); code = x.code; pid = x.pid || '';
          if (!pid) log_('口コミの照合：' + code + ' ' + id + ' ' + r.n + '（' + (r.a || r.p + r.c) + '） 候補：' + (ps || []).slice(0, 3).map(function(c) { return ((c.displayName || {}).text || '') + '（' + (c.formattedAddress || '') + '）'; }).join('／')); // 直すための手がかり（ログだけ。タブには書かない）
        }
        var row = [id, r.k, code, pid, facSig_(r), now, FAC_RULE], d = done[id];
        if (d) sh.getRange(d.row, 1, 1, 7).setValues([row]); else add.push(row);
      });
      props.setProperty(nk, String(facAuditUsed_(props, ym) + answered));
      if (add.length) sh.getRange(sh.getLastRow() + 1, 1, add.length, 7).setValues(add);
      n += answered;
      todo = todo.filter(function(id, i) { return i >= batch.length || res[i].getResponseCode() !== 200; }); // 断られた施設は残す
      if (limited) {
        busy++;
        if (why && why.day) { // 1日の割り当て（Google の日付＝太平洋時間の0時に戻る）：その時刻まで休む。ほかの検索を無駄に断られないように
          props.setProperty('FAC_AUDIT_PAUSE_UNTIL', String(facNextPacificMidnight_()));
          log_('口コミの照合：1日の割り当てに届いた（' + why.text + '）。太平洋時間の0時（日本時間の17時）まで休む'); break;
        }
        if (busy >= 2) { props.setProperty('FAC_AUDIT_PAUSE_UNTIL', String(Date.now() + 15 * 60000)); log_('口コミの照合：混みあい（429）・失敗が続くので15分休む' + (why ? '（' + why.text + '）' : '')); break; }
        Utilities.sleep(20000); continue;
      }
      busy = 0;
      Utilities.sleep(FAC_AUDIT_GAP_MS);
    }
    try { var c = CacheService.getScriptCache(); for (var i = 0; i < 32; i++) c.remove('FAC_AU_' + i); } catch (e) {}
    log_('口コミの照合：' + n + '件 のこり ' + todo.length);
  } finally { lock.releaseLock(); }
}
function facAuditSummary_() {
  var rows = facAuditRows_(), recs = {}, codes = {}, by = {};
  try { recs = facAuditAll_(); } catch (e) {}
  Object.keys(rows).forEach(function(id) {
    var x = rows[id], k = (recs[id] || {}).k || '?', ok = /^ok/.test(x.code) ? 'ok' : x.code;
    codes[x.code] = (codes[x.code] || 0) + 1; by[k] = by[k] || {}; by[k][ok] = (by[k][ok] || 0) + 1;
  });
  return {ok:true, total:Object.keys(recs).length, checked:Object.keys(rows).length, codes:codes, by:by};
}
function facAuditDump_(p) { // id・分野・結果・場所のID（地図の名前・住所は返さない。場所のIDは保存してよい）
  if (String(p.rows || '') !== '1') return facAuditSummary_();
  var rows = facAuditRows_(), ids = Object.keys(rows).sort(), from = Math.max(0, Number(p.from) || 0), out = [];
  ids.slice(from, from + 3000).forEach(function(id) { out.push([id, rows[id].code, rows[id].pid]); });
  return {ok:true, from:from, total:ids.length, next:from + 3000 < ids.length ? from + 3000 : null, rows:out};
}

// 口コミの場所をどう探すか：提携先（SELECTION_FARES）・緊急タブ（EMG_REVIEWS）・候補カードに表示だけする会社（DISPLAY_COMPANIES）
// words があるときは、違う場所を拾わないよう、見つかった場所の名前にそのことばが全部入っているかを確かめる
function reviewTarget_(id) {
  if (publicPaused_(id)) return null;
  var key = SELECTION_FARES && Object.keys(SELECTION_FARES).filter(function(k) { return SELECTION_FARES[k].partner_id === id; })[0];
  if (key && SELECTION_FARES[key].review_query) return {query:SELECTION_FARES[key].review_query, words:null, idKey:'PLACE_ID_' + id + '_' + SELECTION_FARES[key].review_query};
  var rp = ROJIN_REVIEW_PLACES[id]; // 老犬・老猫ホーム：確かめ済みの場所IDだけ（名前だけの検索はしない）。取り寄せたとき地図の住所・電話が合わなければ出さない（reviewPlace_）
  if (rp && rp.place) return {query:rp.name, words:null, place:rp.place, expect:rp, idKey:'PLACE_ID_RJ_' + id + '_' + rp.place};
  var fr = facRec_(id); // 全部の分野の施設カード（Nori 2026-11-29「グーグルの口コミがでるように全てのカードに設置して」）：名前と住所で照らし合わせる
  if (fr) return {query:fr.n + ' ' + (fr.a || fr.p + fr.c), words:null, fac:fr, idKey:'G_' + id};
  var emg = EMG_REVIEWS[id];
  if (emg && emg.query) return {query:emg.query, words:[].concat(emg.name), idKey:'PLACE_ID_' + id + '_' + emg.query, emg:true};
  var dc = openDisplay_(id) || DISPLAY_COMPANIES.filter(function(c) { return c.id === id; })[0]; // 受け付けを始めた会社は、表示だけの会社と同じ場所で口コミを探す
  // 社内用の事業者一覧（dashPlace_）と同じ場所IDを使う
  // 地図の名前は「COCOタク 小平店」のように登録名と少し違うことが多いので、ブランド名＋支店名の中心のことばで照らし合わせる（loose）。
  // 前の厳しい照らし合わせで「見つからない」と覚えた会社も探し直すよう、覚える場所を D2 に変えた（2026-10-31）
  // 地図に同じ会社が2つあるときは、口コミのある方の正式な名前（review_exact）そのもので探す。（ペッタク 2026-11-09）
  // 住所を出していない（出張だけの）登録は名前の検索に出てこないので、場所のIDを決めておく（review_place。場所のIDは保存してよい）
  if (dc && dc.review_place) return {query:dc.review_q || dc.review_name, words:null, place:dc.review_place, idKey:'PLACE_ID_P_' + id + '_' + dc.review_place};
  if (dc && dc.review_exact) return {query:dc.review_exact, query2:dc.review_q, words:String(dc.review_name || dc.review_exact).split(/[\s、,]+/).filter(String), loose:true, exact:dc.review_exact, idKey:'PLACE_ID_D3_' + id + '_' + dc.review_exact};
  if (dc && dc.review_q && dc.review_name) return {query:dc.review_q, query2:dc.review_name + ' ペットタクシー', words:String(dc.review_name).split(/[\s、,]+/).filter(String), loose:true, idKey:'PLACE_ID_D2_' + id + '_' + dc.review_q};
  return null;
}
var PLACE_PREF_RE = /^(北海道|青森|岩手|宮城|秋田|山形|福島|茨城|栃木|群馬|埼玉|千葉|東京|神奈川|新潟|富山|石川|福井|山梨|長野|岐阜|静岡|愛知|三重|滋賀|京都|大阪|兵庫|奈良|和歌山|鳥取|島根|岡山|広島|山口|徳島|香川|愛媛|高知|福岡|佐賀|長崎|熊本|大分|宮崎|鹿児島|沖縄)[都道府県]?/;
function placeNorm_(x) { return String(x).normalize('NFKC').replace(/[\s　（）()「」『』・\-ー－]/g, '').toLowerCase(); }
// loose のときの照らし合わせのことば：brand＝最初のことば（後ろの都道府県名は外す。例 PETTA東京→petta）、
// branch＝残り（前の都道府県名と後ろの「店・支店・営業所」を外し、「・」で分ける。例 東京小平店→小平、大田・田園調布店→大田／田園調布）
function placeKeys_(words) {
  var brand = String(words[0] || '').replace(/(北海道|東京|神奈川|埼玉|千葉|大阪|京都|兵庫|愛知|福岡)[都道府県]?$/, '') || String(words[0] || '');
  var branch = words.slice(1).join(' ').replace(PLACE_PREF_RE, '').replace(/(支店|営業所|店)$/, '');
  return {brand:placeNorm_(brand), branch:branch ? branch.split(/[・\s]+/).map(placeNorm_).filter(function(b) { return b.length >= 2; }) : []};
}
function placeNameOk_(t, place) {
  if (!t.words) return true;
  var name = ((place || {}).displayName || {}).text || '';
  if (t.loose) {
    var k = placeKeys_(t.words), n = placeNorm_(name);
    if (!k.brand || n.indexOf(k.brand) < 0) return false;
    return !k.branch.length || k.branch.some(function(b) { return n.indexOf(b) >= 0; }); // チェーンは支店名も合うときだけ（ほかの店と取り違えない）
  }
  // 名前のことばが全部入っているか（支店がある会社は支店名も。全角・半角の違いは気にしない）
  var norm = function(x) { return String(x).normalize('NFKC').replace(/\s/g, '').toLowerCase(); };
  var nn = norm(name);
  return t.words.length > 0 && t.words.every(function(w) { return nn.indexOf(norm(w)) >= 0; });
}
function placeSearchRequest_(t, apiKey, second) { // IDだけの検索は無料（名前も見るときは場所1件ごとに一度だけ）
  return {url:'https://places.googleapis.com/v1/places:searchText', method:'post', contentType:'application/json', muteHttpExceptions:true,
    headers:{'X-Goog-Api-Key':apiKey,'X-Goog-FieldMask':t.words ? 'places.id,places.displayName' : 'places.id'},
    payload:JSON.stringify({textQuery:second ? t.query2 : t.query,languageCode:'ja',regionCode:'JP'})};
}
// 検索の結果から場所のIDを決めて覚える（規約上、場所のIDだけは保存してよい）。見つからなければ '-' を覚える（提携先は覚えずに次も探す）
function placeFromSearch_(id, t, text, props, keepTrying) {
  var found = {};
  try { found = JSON.parse(text) || {}; } catch (e) {}
  var ok = (found.places || []).filter(function(x) { return placeNameOk_(t, x); });
  // 同じ会社が地図に2つ登録されているときは、口コミのある方の正式な名前（review_exact）を先に選ぶ（ペッタク 2026-11-09）
  // 正式な名前が決まっている会社は、その名前と同じ候補だけを選ぶ（口コミのない方の登録を覚えてしまわないように、ほかの候補にはしない）
  var hit = t.exact ? ok.filter(function(x) { return placeNorm_((x.displayName || {}).text || '') === placeNorm_(t.exact); })[0] : ok[0];
  if (!hit || !hit.id) {
    if (keepTrying) return null; // もうひとつの探し方を試す
    log_('口コミ：場所が見つからない ' + id + ' ' + t.query + (found.error ? ' エラー：' + (found.error.status || '') + ' ' + String(found.error.message || '').slice(0, 200) : '') + ' 候補：' + (found.places || []).slice(0, 5).map(function(x) { return (x.displayName || {}).text || ''; }).join('／'));
    if (t.words && !t.exact) props.setProperty(t.idKey, '-'); // 正式な名前の会社は覚えずに次も探す
    return null;
  }
  props.setProperty(t.idKey, hit.id);
  return hit.id;
}
function placeDetailsRequest_(placeId, apiKey, fields) {
  return {url:'https://places.googleapis.com/v1/places/' + encodeURIComponent(placeId) + '?languageCode=ja', muteHttpExceptions:true,
    headers:{'X-Goog-Api-Key':apiKey,'X-Goog-FieldMask':fields}};
}

// 老犬・老猫ホームの照合：地図の住所（formattedAddress）が、データの住所（都道府県から番地まで。建物・部屋は見ない）をふくむこと。
// 電話はデータにあるときだけ：地図に電話があって数字が違えば出さない・地図に電話がなければ出さない。住所か電話が読めないときも出さない（fail-closed）
function rojinAddr_(x) {
  return String(x || '').normalize('NFKC').replace(/^日本[、,\s]*/, '').replace(/〒?\d{3}-?\d{4}/, '').replace(/[\s　]/g, '')
    .replace(/[\u2010-\u2015\u2212\u30fc\uff0d]/g, '-').replace(/丁目|番地|番/g, '-').replace(/号/g, '').replace(/-+/g, '-').replace(/-$/, '').toLowerCase();
}
function rojinPlaceOk_(expect, v, placeId) {
  if (!expect || !v || v.id !== placeId) return false;
  var want = rojinAddr_(expect.addr), got = rojinAddr_(v.formattedAddress);
  if (!want || !got) return false;
  var at = -1, from = 0; // 番地の続き（1327-2 に対する 1327-20・1327-2-5）や、前に数字が付く（11327-2）ものは別の住所：境目も見る
  while ((at = got.indexOf(want, from)) >= 0) {
    var before = got.charAt(at - 1), after = got.slice(at + want.length, at + want.length + 2);
    if (!/\d/.test(before) && !/^\d/.test(after) && !/^-\d/.test(after)) break;
    from = at + 1;
  }
  if (at < 0) return false;
  var etel = String(expect.tel || '').replace(/\D/g, '');
  if (etel) { var gtel = String(v.nationalPhoneNumber || '').replace(/\D/g, ''); if (!gtel || gtel !== etel) return false; }
  return true;
}

// 口コミの場所の情報を取り寄せる（fields は取り寄せる項目）。月の回数の上限は点数と口コミ本文で共通
function reviewPlace_(partnerId, fields) {
  var props = PropertiesService.getScriptProperties(), apiKey = props.getProperty('PLACES_API_KEY');
  var t = reviewTarget_(partnerId);
  if (!apiKey || !t) { log_('口コミ：' + (!apiKey ? 'キーがない ' : '探すことばがない ') + partnerId); return null; }
  if (t.fac) return facDetails_(partnerId, t, apiKey, props, fields);
  var placeId = t.place || props.getProperty(t.idKey);
  if (placeId === '-') return null; // 前に探して見つからなかった
  if (t.expect && props.getProperty('RJ_BAD_' + partnerId + '_' + t.place)) return null; // 前に住所・電話が合わなかった：もう取り寄せない
  if (!placeId) {
    var q = placeSearchRequest_(t, apiKey), url = q.url; delete q.url;
    placeId = placeFromSearch_(partnerId, t, UrlFetchApp.fetch(url, q).getContentText(), props, !!t.query2);
    if (!placeId && t.query2) {
      var q2 = placeSearchRequest_(t, apiKey, true); delete q2.url;
      placeId = placeFromSearch_(partnerId, t, UrlFetchApp.fetch(url, q2).getContentText(), props);
    }
    if (!placeId) return null;
  }
  var ym = Utilities.formatDate(new Date(), TZ, 'yyyyMM');
  var month = 'REVIEW_COUNT_' + ym, used = Number(props.getProperty(month)) || 0;
  if (used >= CONFIG.REVIEW_MONTHLY_LIMIT) { log_('口コミ：月の上限 ' + partnerId); return null; }
  if (t.emg) {
    var emgMonth = 'REVIEW_EMG_COUNT_' + ym, emgUsed = Number(props.getProperty(emgMonth)) || 0;
    if (emgUsed >= CONFIG.REVIEW_EMG_MONTHLY_LIMIT) { log_('口コミ：緊急タブ・病院の月の上限 ' + partnerId); return null; }
    props.setProperty(emgMonth, String(emgUsed + 1));
  }
  props.setProperty(month, String(used + 1));
  var d = placeDetailsRequest_(placeId, apiKey, t.expect ? fields + ',id,formattedAddress,nationalPhoneNumber' : fields), durl = d.url; delete d.url;
  var res = UrlFetchApp.fetch(durl, d);
  if (res.getResponseCode() !== 200) { log_('口コミ：取り寄せ失敗 ' + partnerId + ' ' + res.getResponseCode()); return null; }
  var got = JSON.parse(res.getContentText());
  if (t.expect && !rojinPlaceOk_(t.expect, got, placeId)) { props.setProperty('RJ_BAD_' + partnerId + '_' + t.place, '1'); log_('口コミ：老犬ホームの住所・電話が合わない ' + partnerId + ' ' + placeId); return null; }
  return got;
}

// 施設カード：場所のIDを決めてから点数・本文を取り寄せる。取り寄せた名前と住所でもう一度確かめ、合わなければ出さずに覚える
function facDetails_(id, t, apiKey, props, fields) {
  var placeId = facPlaceId_(id, t, apiKey, props);
  if (!placeId) return null;
  var ym = Utilities.formatDate(new Date(), TZ, 'yyyyMM'), month = 'REVIEW_COUNT_' + ym, used = Number(props.getProperty(month)) || 0;
  if (used >= CONFIG.REVIEW_MONTHLY_LIMIT) { log_('口コミ：月の上限 ' + id); return null; }
  props.setProperty(month, String(used + 1));
  var d = placeDetailsRequest_(placeId, apiKey, fields + ',id,displayName,formattedAddress'), durl = d.url; delete d.url;
  var res = UrlFetchApp.fetch(durl, d);
  if (res.getResponseCode() !== 200) { log_('口コミ：取り寄せ失敗 ' + id + ' ' + res.getResponseCode()); return null; }
  var got = JSON.parse(res.getContentText());
  var gAddr = facAddrOk_(t.fac, got.formattedAddress), gName = (got.displayName || {}).text;
  if (got.id !== placeId || !gAddr || !(facNameOk_(t.fac, gName) || (gAddr === true && facNameOk_(t.fac, gName, true)))) {
    props.setProperty(t.idKey, '-|' + facSig_(t.fac)); log_('口コミ：取り寄せた場所の名前・住所が合わない ' + id + ' ' + placeId); return null;
  }
  return got;
}

// 候補カードの星と件数をまとめて取り寄せる（Nori 2026-10-31「口コミがあるものはちゃんと出して」）。ids はカンマ区切り、1回に40社まで。
// 画面に出た会社だけ、同時に取り寄せる（UrlFetchApp.fetchAll）。点数は保存せず毎回取り寄せる。月の上限に近いときは、来た順に残りの回数までだけ
function selectionScores_(ids, demoId) {
  var props = PropertiesService.getScriptProperties(), apiKey = props.getProperty('PLACES_API_KEY'), out = {};
  if (!apiKey) return {ok:true, scores:out};
  var list = String(ids || '').split(',').filter(function(id, i, a) { return id && a.indexOf(id) === i && !EMG_REVIEWS[id] && !isAnon_(id, demoId); }).slice(0, 40)
    .map(function(id) { return {id:id, t:reviewTarget_(id)}; }).filter(function(x) { return x.t && !x.t.expect && !x.t.fac; }); // 老犬ホーム（expect）は、まとめての点数には出さない：場所ID・住所・電話の照合と守りの印がつく selectionReviews_ だけ
  list.forEach(function(x) { x.place = x.t.place || props.getProperty(x.t.idKey); });
  var need = list.filter(function(x) { return !x.place; });
  if (need.length) {
    var res = UrlFetchApp.fetchAll(need.map(function(x) { return placeSearchRequest_(x.t, apiKey); }));
    need.forEach(function(x, i) { x.place = placeFromSearch_(x.id, x.t, res[i].getContentText(), props, !!x.t.query2) || null; });
    var again = need.filter(function(x) { return !x.place && x.t.query2; }); // 見つからなければ「名前＋ペットタクシー」でもう一度
    if (again.length) {
      var res2 = UrlFetchApp.fetchAll(again.map(function(x) { return placeSearchRequest_(x.t, apiKey, true); }));
      again.forEach(function(x, i) { x.place = placeFromSearch_(x.id, x.t, res2[i].getContentText(), props) || '-'; });
    }
    need.forEach(function(x) { if (!x.place) x.place = '-'; });
  }
  list = list.filter(function(x) { return x.place && x.place !== '-'; });
  var ym = Utilities.formatDate(new Date(), TZ, 'yyyyMM'), month = 'REVIEW_COUNT_' + ym, used = Number(props.getProperty(month)) || 0;
  if (list.length && used >= CONFIG.REVIEW_MONTHLY_LIMIT) log_('口コミ：今月の上限に達したので星を取り寄せない（' + used + '／' + CONFIG.REVIEW_MONTHLY_LIMIT + '）');
  list = list.slice(0, Math.max(0, CONFIG.REVIEW_MONTHLY_LIMIT - used));
  if (!list.length) return {ok:true, scores:out};
  props.setProperty(month, String(used + list.length));
  var got = UrlFetchApp.fetchAll(list.map(function(x) { return placeDetailsRequest_(x.place, apiKey, 'rating,userRatingCount'); }));
  list.forEach(function(x, i) {
    try {
      if (got[i].getResponseCode() !== 200) { log_('口コミ：取り寄せ失敗 ' + x.id + ' ' + got[i].getResponseCode()); return; }
      var v = JSON.parse(got[i].getContentText());
      if (v.rating > 0) out[x.id] = {rating:v.rating, count:Number(v.userRatingCount) || 0};
      else if (!isDisplayOnly_(x.id)) log_('口コミ：点数なし ' + x.id + ' ' + x.place); // 問い合わせできる会社だけ、星が出ない理由を残す
    } catch (e) { log_('口コミ：エラー ' + x.id + ' ' + e); }
  });
  return {ok:true, scores:out};
}

// 候補カードの「口コミを見る」：口コミ本文（地図サービスが関連度の高い順に返す最大5件）をサイトの中で見せる。
// 規約により、書いた人（名前・アイコン・プロフィールへのリンク）と、口コミそれぞれの元のページへのリンクを一緒に返す。保存はしない
function selectionReviews_(partnerId, demoId) {
  var rt = reviewTarget_(partnerId);
  // 施設カード（名前と住所で照らし合わせる fac）はタクシー会社ではないので、名前を伏せる門（isAnon_：全社準備中のタクシー会社用）を通さない（2026-11-29、星が出なかった）
  if (!rt || (!rt.fac && isAnon_(partnerId, demoId))) return {ok:false,error:'unknown'};
  try {
    // 月の取り寄せの上限に達しているときは、ページに「来月から」と出せるよう limit を返す（2026-11-17、12/1 まで上限のため）
    var ym = Utilities.formatDate(new Date(), TZ, 'yyyyMM');
    if ((Number(PropertiesService.getScriptProperties().getProperty('REVIEW_COUNT_' + ym)) || 0) >= CONFIG.REVIEW_MONTHLY_LIMIT) return {ok:false,error:'limit'};
    var v = reviewPlace_(partnerId, 'rating,userRatingCount,reviews');
    if (!v && rt.fac) return {ok:true, guard:'place-addr-v1', verified:partnerId, rating:0, count:0, reviews:[]}; // 地図に合う場所がない・口コミがない：ページは何も出さない
    if (!v) return {ok:false,error:'reviews_unavailable'};
    return {ok:true, guard:rt.expect ? 'rojin-place-v1' : rt.fac ? 'place-addr-v1' : undefined, verified:(rt.expect || rt.fac) ? partnerId : undefined, rating:v.rating || 0, count:Number(v.userRatingCount) || 0, reviews:(v.reviews || []).slice(0, 5).map(function(x) {
      var a = x.authorAttribution || {};
      return {rating:x.rating || 0, when:x.relativePublishTimeDescription || '', text:((x.text || x.originalText || {}).text || '').slice(0, 2000),
        author:a.displayName || '', authorUrl:a.uri || '', photo:a.photoUri || '', url:x.googleMapsUri || ''};
    })};
  } catch (e) {
    log_('口コミ本文：エラー ' + partnerId + ' ' + e);
    return {ok:false,error:'reviews_unavailable'};
  }
}

// 施設の写真（押したときだけ・最大3枚）。地図サービスの写真を、撮った人の名前とリンクつきで返す（規約で必要）。保存しない。
// 写真の住所（photoUri）はキーを含まない一時的な住所。月の回数は口コミとは別に数える（PHOTO_MONTHLY_LIMIT）
function facilityPhotos_(partnerId, demoId) {
  var t = reviewTarget_(partnerId);
  if (!t || (!t.fac && isAnon_(partnerId, demoId))) return {ok:false,error:'unknown'}; // 施設カードは isAnon_ を通さない（selectionReviews_ と同じ）
  if (t.expect) return {ok:true, photos:[]}; // 老犬・老猫ホームは地図の写真を出さない（住所の照合は口コミの取り寄せのときだけ）
  var props = PropertiesService.getScriptProperties(), apiKey = props.getProperty('PLACES_API_KEY');
  if (!apiKey) return {ok:false,error:'photos_unavailable'};
  var placeId = t.fac ? (facPlaceId_(partnerId, t, apiKey, props) || '-') : t.place || props.getProperty(t.idKey); // 施設カードは名前と住所で照らし合わせた場所だけ
  if (placeId === '-') return {ok:true, photos:[]};
  if (!placeId) {
    var q = placeSearchRequest_(t, apiKey), url = q.url; delete q.url;
    placeId = placeFromSearch_(partnerId, t, UrlFetchApp.fetch(url, q).getContentText(), props, !!t.query2);
    if (!placeId) return {ok:true, photos:[]};
  }
  var month = 'PHOTO_COUNT_' + Utilities.formatDate(new Date(), TZ, 'yyyyMM'), used = Number(props.getProperty(month)) || 0;
  if (used + 4 > CONFIG.PHOTO_MONTHLY_LIMIT) { log_('写真：月の上限 ' + partnerId); return {ok:false,error:'limit'}; }
  var d = placeDetailsRequest_(placeId, apiKey, 'photos'), durl = d.url; delete d.url;
  var res = UrlFetchApp.fetch(durl, d);
  if (res.getResponseCode() !== 200) { props.setProperty(month, String(used + 1)); log_('写真：取り寄せ失敗 ' + partnerId + ' ' + res.getResponseCode()); return {ok:false,error:'photos_unavailable'}; }
  var ph = ((JSON.parse(res.getContentText()) || {}).photos || []).slice(0, 3);
  var media = ph.length ? UrlFetchApp.fetchAll(ph.map(function(x) {
    return {url:'https://places.googleapis.com/v1/' + x.name + '/media?maxWidthPx=800&skipHttpRedirect=true&key=' + encodeURIComponent(apiKey), muteHttpExceptions:true};
  })) : [];
  props.setProperty(month, String(used + 1 + ph.length));
  var out = [];
  ph.forEach(function(x, i) {
    var m = {}; try { m = JSON.parse(media[i].getContentText()) || {}; } catch (e) {}
    if (!m.photoUri) return;
    out.push({url:m.photoUri, w:x.widthPx || 0, h:x.heightPx || 0,
      by:(x.authorAttributions || []).map(function(a) { return {name:a.displayName || '', uri:a.uri || ''}; })});
  });
  return {ok:true, photos:out};
}

// 緊急タブの搬送の会社・病院の星と件数（ids はカンマ区切り。画面に出てきたところだけ、1回に12件まで）。点数は保存せず毎回取り寄せる
function emgScores_(ids) {
  var out = {}, unknown = [];
  ids.split(',').map(function(x) { return x.trim(); }).filter(String).filter(function(id, i, a) { if (!EMG_REVIEWS[id]) { unknown.push(id); return false; } return a.indexOf(id) === i; }).slice(0, 12).forEach(function(id) {
    var v = selectionReview_({id:id});
    if (v) out[id] = v;
  });
  if (unknown.length) log_('口コミ：EMG_REVIEWS にないID ' + unknown.join(',')); // 貼り直し前のコードでは新しい病院は黙って外れる
  return {ok:true, scores:out};
}

// 口コミの星が出ないときの切り分け（運営者がエディタから実行する。何も送らない・保存しない）。
// 例：reviewDebug_('V001') → 探すことば／覚えている場所ID／検索で返った名前と照合の結果／月の回数 を返す
function reviewDebug_(id) {
  var props = PropertiesService.getScriptProperties(), apiKey = props.getProperty('PLACES_API_KEY');
  var t = reviewTarget_(id), ym = Utilities.formatDate(new Date(), TZ, 'yyyyMM');
  var r = {id:id, inEmg:!!EMG_REVIEWS[id], target:t, hasKey:!!apiKey, saved:t ? props.getProperty(t.idKey) : null,
           used:props.getProperty('REVIEW_COUNT_' + ym), emgUsed:props.getProperty('REVIEW_EMG_COUNT_' + ym)};
  if (t && apiKey) {
    var q = placeSearchRequest_(t, apiKey), url = q.url; delete q.url;
    var res = UrlFetchApp.fetch(url, q), found = {};
    try { found = JSON.parse(res.getContentText()) || {}; } catch (e) {}
    r.searchStatus = res.getResponseCode();
    r.candidates = (found.places || []).map(function(x) { return {name:(x.displayName || {}).text || '', ok:placeNameOk_(t, x)}; });
    if (found.error) r.searchError = found.error;
  }
  if (t && apiKey && r.saved && r.saved !== '-') { // 覚えている場所の点数と件数（月の回数に数えずに1回だけ取り寄せる。点数がない場所は星を出さない仕様）
    var d = placeDetailsRequest_(r.saved, apiKey, 'rating,userRatingCount,displayName'), durl = d.url; delete d.url;
    var dres = UrlFetchApp.fetch(durl, d);
    r.detailsStatus = dres.getResponseCode();
    try { r.details = JSON.parse(dres.getContentText()); } catch (e) { r.details = dres.getContentText().slice(0, 300); }
  }
  r.logSheet = !!sheet_(SHEET_LOG); // ログの書き先（「ログ」タブ）があるか
  r.keysWithId = props.getKeys().filter(function(k) { return k.indexOf(id) >= 0; }); // そのIDに関わる覚えている値のキー
  Logger.log(JSON.stringify(r));
  return r;
}
// エディタの関数一覧から実行するための公開の名前（_ で終わる関数は一覧に出ない）。id を省くと V001
function reviewDebug(id) { return reviewDebug_(id || 'V001'); }
function reviewDebugV001() { Logger.log(JSON.stringify(reviewDebug_('V001'))); }

function validateSelection_(p) {
  if (publicPaused_(p.partner_id)) return {ok:false,error:'selection_unavailable'};
  var error = selectionValid_(p);
  if (error) return {ok:false,error:error};
  var expires = Number(p.quote_expires);
  if (!(expires > Date.now() && expires <= Date.now()+15*60000)) return {ok:false,error:'selection_expired'};
  if ((CONFIG.SHOW_ALL_CANDIDATES && !isOpen_(p.partner_id)) || isDisplayOnly_(p.partner_id)) return {ok:false,error:'selection_unavailable'}; // 全社準備中のあいだ・表示だけの会社には依頼できない
  var pt = selectionCandidates_(selectionRide_(p)).filter(function(x) { return x.id === p.partner_id && !isDisplayOnly_(x.id); })[0];
  if (!pt) return {ok:false,error:'selection_unavailable'};
  var price = selectionPrice_(pt,p);
  if (!price || p.quote_token !== quoteSignature_(p,pt.id,expires,price)) return {ok:false,error:'selection_changed'};
  return {ok:true,partner:pt,price:price};
}
